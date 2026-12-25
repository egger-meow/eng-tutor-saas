import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  ALLOWED_LINE_REDIRECT_ORIGINS,
  DEFAULT_SITE_URL,
  PARENT_RICH_MENU_ALIAS,
  buildSyntheticLineEmail,
  buildWelcomeFlexMessage,
  getLineLoginConfig,
  getOptionalLineAccessToken,
  linkRichMenuByAlias,
  sendLinePush,
  sha256Hex,
} from '../_shared/line.ts'
import {
  dispatchWeek1WakeDoorbells,
  resolveWeek1GitHubConfig,
} from '../_shared/week1-fast-dispatch.ts'
import { routeGoldenWeek1ForOnboardingToken } from '../_shared/golden-week1-router.ts'

type ConsumedOAuthState = {
  nonce: string
  flow: 'login' | 'bind' | 'landing_onboarding'
  redirect_origin: string
  return_path: string
  parent_id: string | null
  onboarding_draft: Record<string, unknown> | null
  anonymous_id: string | null
  terms_version: string | null
  privacy_version: string | null
}

type LineTokenResponse = {
  access_token?: string
  id_token?: string
  error?: string
  error_description?: string
}

type LineIdTokenPayload = {
  sub?: string
  name?: string
  picture?: string
  email?: string
  nonce?: string
  error?: string
  error_description?: string
}

function redirect(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      location,
      'cache-control': 'no-store',
    },
  })
}

function safeOrigin(origin: string | null | undefined): string {
  if (origin && ALLOWED_LINE_REDIRECT_ORIGINS.includes(origin)) return origin
  return DEFAULT_SITE_URL
}

function safeReturnPath(path: string | null | undefined): string {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return '/dashboard'
  return path
}

function appendQueryParam(origin: string, path: string, key: string, value: string): string {
  const url = new URL(`${origin}${safeReturnPath(path)}`)
  url.searchParams.set(key, value)
  return url.toString()
}

function errorRedirect(origin: string, code: string): Response {
  return redirect(`${safeOrigin(origin)}/?auth_error=${encodeURIComponent(code)}`)
}

async function fetchLineFriendshipStatus(accessToken: string): Promise<boolean> {
  try {
    const response = await fetch('https://api.line.me/friendship/v1/status', {
      headers: { authorization: `Bearer ${accessToken}` },
    })
    if (!response.ok) return false
    const data = (await response.json()) as { friendFlag?: boolean }
    return data.friendFlag === true
  } catch {
    return false
  }
}

Deno.serve(async (request) => {
  if (request.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return errorRedirect(DEFAULT_SITE_URL, 'server_not_configured')
  }

  let loginConfig: { channelId: string; channelSecret: string }
  try {
    loginConfig = getLineLoginConfig()
  } catch {
    return errorRedirect(DEFAULT_SITE_URL, 'line_login_not_configured')
  }

  const url = new URL(request.url)
  const oauthError = url.searchParams.get('error')
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')

  if (oauthError) {
    return errorRedirect(DEFAULT_SITE_URL, oauthError === 'access_denied' ? 'line_cancelled' : 'line_oauth_error')
  }
  if (!code || !state) {
    return errorRedirect(DEFAULT_SITE_URL, 'line_missing_params')
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const stateHash = await sha256Hex(state)
  const { data: stateRows, error: consumeError } = await adminClient.rpc('service_consume_line_oauth_state', {
    p_state_hash: stateHash,
  })
  const consumed = Array.isArray(stateRows) ? (stateRows[0] as ConsumedOAuthState | undefined) : undefined
  if (consumeError || !consumed) {
    return errorRedirect(DEFAULT_SITE_URL, 'line_invalid_state')
  }

  const redirectOrigin = safeOrigin(consumed.redirect_origin)
  const returnPath = safeReturnPath(consumed.return_path)
  const callbackUrl = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/line-auth-callback`

  try {
    // 1. Exchange authorization code for access_token & id_token
    const tokenBody = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: callbackUrl,
      client_id: loginConfig.channelId,
      client_secret: loginConfig.channelSecret,
    })
    const tokenResponse = await fetch('https://api.line.me/oauth2/v2.1/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: tokenBody.toString(),
    })
    if (!tokenResponse.ok) {
      console.error('[line-auth-callback] token exchange failed', tokenResponse.status)
      return errorRedirect(redirectOrigin, 'line_token_exchange_failed')
    }
    const tokenData = (await tokenResponse.json()) as LineTokenResponse
    if (!tokenData.id_token || !tokenData.access_token) {
      return errorRedirect(redirectOrigin, 'line_missing_token')
    }

    // 2. Verify OIDC id_token with LINE server (checks signature, exp, aud, nonce)
    const verifyBody = new URLSearchParams({
      id_token: tokenData.id_token,
      client_id: loginConfig.channelId,
      nonce: consumed.nonce,
    })
    const verifyResponse = await fetch('https://api.line.me/oauth2/v2.1/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: verifyBody.toString(),
    })
    if (!verifyResponse.ok) {
      console.error('[line-auth-callback] id_token verify failed', verifyResponse.status)
      return errorRedirect(redirectOrigin, 'line_id_token_invalid')
    }
    const identity = (await verifyResponse.json()) as LineIdTokenPayload
    const lineUserId = identity.sub?.trim()
    if (!lineUserId) {
      return errorRedirect(redirectOrigin, 'line_missing_sub')
    }

    const lineDisplayName = identity.name?.trim() || null
    const linePictureUrl = identity.picture?.trim() || null
    const lineEmail = identity.email?.trim().toLowerCase() || null

    // Prevent a bound child LINE account from logging in or binding as a parent
    const { data: existingChildBinding } = await adminClient
      .from('child_line_bindings')
      .select('child_id')
      .eq('line_user_id', lineUserId)
      .maybeSingle()

    if (existingChildBinding?.child_id) {
      if (consumed.flow === 'bind') {
        return redirect(appendQueryParam(redirectOrigin, returnPath, 'line_bind', 'child_conflict'))
      }
      return errorRedirect(redirectOrigin, 'line_child_account_conflict')
    }

    // 3. Best-effort check whether user added Official Account (@931kxayl) as friend
    const isFriend = await fetchLineFriendshipStatus(tokenData.access_token)

    // 4. Bind flow (already logged-in parent connecting LINE)
    if (consumed.flow === 'bind') {
      const parentId = consumed.parent_id
      if (!parentId) return errorRedirect(redirectOrigin, 'line_bind_missing_parent')

      const { data: existingByLine } = await adminClient
        .from('parent_line_bindings')
        .select('parent_id')
        .eq('line_user_id', lineUserId)
        .maybeSingle()

      if (existingByLine && existingByLine.parent_id !== parentId) {
        return redirect(appendQueryParam(redirectOrigin, returnPath, 'line_bind', 'conflict'))
      }

      const { data: existingForParent } = await adminClient
        .from('parent_line_bindings')
        .select('line_user_id')
        .eq('parent_id', parentId)
        .maybeSingle()

      if (existingForParent && existingForParent.line_user_id !== lineUserId) {
        return redirect(appendQueryParam(redirectOrigin, returnPath, 'line_bind', 'conflict_parent'))
      }

      const { error: bindError } = await adminClient.from('parent_line_bindings').upsert(
        {
          parent_id: parentId,
          line_user_id: lineUserId,
          line_display_name: lineDisplayName,
          line_picture_url: linePictureUrl,
          line_email: lineEmail,
          is_friend: isFriend,
          unfollowed_at: isFriend ? null : new Date().toISOString(),
        },
        { onConflict: 'parent_id' },
      )
      if (bindError) {
        console.error('[line-auth-callback] bind upsert failed')
        return redirect(appendQueryParam(redirectOrigin, returnPath, 'line_bind', 'error'))
      }

      const accessToken = getOptionalLineAccessToken()
      if (isFriend && accessToken) {
        await linkRichMenuByAlias(accessToken, lineUserId, PARENT_RICH_MENU_ALIAS)
        try {
          await sendLinePush({
            accessToken,
            to: lineUserId,
            messages: [buildWelcomeFlexMessage(redirectOrigin)],
          })
        } catch {
          console.warn('[line-auth-callback] optional welcome push failed during bind')
        }
      }

      return redirect(
        appendQueryParam(redirectOrigin, returnPath, 'line_bind', isFriend ? 'ok' : 'ok_not_friend'),
      )
    }

    // 5. Login / Landing Onboarding flow
    let userId: string | null = null
    let userEmail: string | null = null
    let isBrandNewUser = false
    let onboardingToken: string | null = null

    // 5a. Existing LINE binding lookup
    const { data: existingBinding } = await adminClient
      .from('parent_line_bindings')
      .select('parent_id')
      .eq('line_user_id', lineUserId)
      .maybeSingle()

    if (existingBinding?.parent_id) {
      const { data: userResult } = await adminClient.auth.admin.getUserById(existingBinding.parent_id)
      if (userResult?.user?.id && userResult.user.email) {
        userId = userResult.user.id
        userEmail = userResult.user.email
      }
    }

    // 5b. Auto-merge by verified LINE email (only for empty accounts without children/subscriptions)
    if (!userId && lineEmail) {
      const { data: matchedUsers } = await adminClient.rpc('service_find_auth_user_by_email', {
        p_email: lineEmail,
      })
      const matched = Array.isArray(matchedUsers)
        ? (matchedUsers[0] as { id?: string; email?: string } | undefined)
        : undefined
      if (matched?.id && matched.email) {
        const { count: existingChildCount } = await adminClient
          .from('children')
          .select('id', { count: 'exact', head: true })
          .eq('parent_id', matched.id)

        if ((existingChildCount ?? 0) > 0) {
          return errorRedirect(redirectOrigin, 'line_email_existing_account')
        }

        const { data: existingBindingForMatched } = await adminClient
          .from('parent_line_bindings')
          .select('line_user_id')
          .eq('parent_id', matched.id)
          .maybeSingle()

        if (existingBindingForMatched && existingBindingForMatched.line_user_id !== lineUserId) {
          return errorRedirect(redirectOrigin, 'line_already_bound_other')
        }

        userId = matched.id
        userEmail = matched.email
      }
    }

    // 5c. Create brand-new user if not matched
    if (!userId) {
      const newEmail = lineEmail ?? (await buildSyntheticLineEmail(lineUserId))

      // Critical ordering: prepare_landing_onboarding MUST run BEFORE createUser so
      // account_existed_at_prepare is false and activate_landing_onboarding provisions
      // the first child + Week 1 job immediately.
      if (consumed.flow === 'landing_onboarding' && consumed.onboarding_draft) {
        const { data: preparedToken, error: prepareError } = await adminClient.rpc('prepare_landing_onboarding', {
          p_email: newEmail,
          p_draft: consumed.onboarding_draft,
          p_terms_version: consumed.terms_version ?? 'v1',
          p_privacy_version: consumed.privacy_version ?? 'v1',
          p_anonymous_id: consumed.anonymous_id ?? 'line-oauth',
          p_session_id: null,
        })
        if (!prepareError && typeof preparedToken === 'string' && preparedToken.trim()) {
          onboardingToken = preparedToken
        } else {
          console.error('[line-auth-callback] prepare_landing_onboarding failed before createUser')
        }
      }

      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email: newEmail,
        email_confirm: true,
        user_metadata: {
          display_name: lineDisplayName ?? undefined,
          avatar_url: linePictureUrl ?? undefined,
          auth_provider: 'line',
          line_user_id: lineUserId,
        },
      })
      if (createError || !created?.user?.id || !created.user.email) {
        console.error('[line-auth-callback] createUser failed')
        return errorRedirect(redirectOrigin, 'line_user_create_failed')
      }
      userId = created.user.id
      userEmail = created.user.email
      isBrandNewUser = true
    }

    // 6. Upsert LINE binding for this parent (never overwrite a different existing line_user_id)
    const { data: currentBindingForUser } = await adminClient
      .from('parent_line_bindings')
      .select('line_user_id')
      .eq('parent_id', userId)
      .maybeSingle()

    if (currentBindingForUser && currentBindingForUser.line_user_id !== lineUserId) {
      return errorRedirect(redirectOrigin, 'line_already_bound_other')
    }

    const { error: upsertError } = await adminClient.from('parent_line_bindings').upsert(
      {
        parent_id: userId,
        line_user_id: lineUserId,
        line_display_name: lineDisplayName,
        line_picture_url: linePictureUrl,
        line_email: lineEmail,
        is_friend: isFriend,
        ...(isFriend ? { unfollowed_at: null } : {}),
      },
      { onConflict: 'parent_id' },
    )
    if (upsertError) {
      console.error('[line-auth-callback] binding upsert failed')
    } else if (isFriend) {
      const accessToken = getOptionalLineAccessToken()
      if (accessToken) {
        await linkRichMenuByAlias(accessToken, lineUserId, PARENT_RICH_MENU_ALIAS)
      }
    }

    // 7. Activate landing onboarding for brand-new user (or choose next path for existing users)
    let nextPath = returnPath
    if (consumed.flow === 'landing_onboarding') {
      if (isBrandNewUser && onboardingToken) {
        try {
          await routeGoldenWeek1ForOnboardingToken(
            adminClient,
            { token: onboardingToken, draft: consumed.onboarding_draft ?? {} },
            {
              geminiApiKey: Deno.env.get('GEMINI_API_KEY'),
              geminiBaseUrl: Deno.env.get('GEMINI_API_BASE_URL'),
              model: Deno.env.get('GOLDEN_ROUTER_MODEL'),
            },
          )
        } catch {
          console.warn('[line-auth-callback] golden routing skipped; deterministic fallback active')
        }
        const { error: activateError } = await adminClient.rpc('activate_landing_onboarding', {
          p_token: onboardingToken,
        })
        if (activateError) {
          console.error('[line-auth-callback] activate_landing_onboarding failed')
          nextPath = '/children/new'
        } else {
          nextPath = '/dashboard'
          const githubConfig = resolveWeek1GitHubConfig((name) => Deno.env.get(name))
          if (githubConfig) {
            try {
              await dispatchWeek1WakeDoorbells(adminClient, githubConfig)
            } catch {
              console.warn('[line-auth-callback] immediate week1 wake doorbell failed; outbox retained')
            }
          }
        }
      } else {
        // Existing user: route to /children/new if 0 active children, else /dashboard
        const { count } = await adminClient
          .from('children')
          .select('id', { count: 'exact', head: true })
          .eq('parent_id', userId)
          .is('archived_at', null)
        nextPath = (count ?? 0) === 0 ? '/children/new' : '/dashboard'
      }
    }

    // 8. Mint Supabase magiclink session token & redirect to SPA /auth/callback
    const { data: linkData, error: linkError } = await adminClient.auth.admin.generateLink({
      type: 'magiclink',
      email: userEmail!,
    })
    const hashedToken = linkData?.properties?.hashed_token
    if (linkError || !hashedToken) {
      console.error('[line-auth-callback] generateLink failed')
      return errorRedirect(redirectOrigin, 'line_session_failed')
    }

    const fragment = new URLSearchParams({
      line_token_hash: hashedToken,
      next: nextPath,
    })
    return redirect(`${redirectOrigin}/auth/callback#${fragment.toString()}`)
  } catch (error) {
    console.error('[line-auth-callback] unexpected error', error instanceof Error ? error.message : String(error))
    return errorRedirect(redirectOrigin, 'line_unexpected_error')
  }
})
