import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  ALLOWED_LINE_REDIRECT_ORIGINS,
  DEFAULT_SITE_URL,
  getLineLoginConfig,
  randomHexToken,
  sha256Hex,
} from '../_shared/line.ts'

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
}

type LineAuthFlow = 'login' | 'bind' | 'landing_onboarding'

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  })
}

function normalizeRedirectOrigin(value: unknown): string {
  const raw = typeof value === 'string' && value.trim() ? value.trim() : DEFAULT_SITE_URL
  const parsed = new URL(raw)
  const origin = parsed.origin
  if (!ALLOWED_LINE_REDIRECT_ORIGINS.includes(origin)) {
    throw new Error('invalid_redirect_origin')
  }
  return origin
}

function normalizeReturnPath(value: unknown): string {
  if (typeof value !== 'string') return '/dashboard'
  const clean = value.trim()
  if (!clean.startsWith('/') || clean.startsWith('//')) return '/dashboard'
  if (clean.length > 512) return '/dashboard'
  return clean
}

function optionalShortString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const clean = value.trim()
  if (!clean) return null
  return clean.slice(0, maxLength)
}

function normalizeFlow(value: unknown): LineAuthFlow {
  if (value === 'bind' || value === 'landing_onboarding' || value === 'login') return value
  return 'login'
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return json(503, { error: 'server_not_configured' })
  }

  let loginConfig: { channelId: string; channelSecret: string }
  try {
    loginConfig = getLineLoginConfig()
  } catch {
    return json(503, { error: 'line_login_not_configured' })
  }

  try {
    const contentLength = Number(request.headers.get('content-length') ?? 0)
    if (contentLength > 64 * 1024) return json(413, { error: 'invalid_request' })

    const rawText = await request.text()
    if (rawText.length > 64 * 1024) return json(413, { error: 'invalid_request' })
    const body = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {}

    const flow = normalizeFlow(body.flow)
    const redirectOrigin = normalizeRedirectOrigin(body.redirectOrigin)
    const returnPath = normalizeReturnPath(body.returnPath)

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    let parentId: string | null = null
    if (flow === 'bind') {
      const authHeader = request.headers.get('authorization') ?? ''
      const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : ''
      if (!bearerToken) return json(401, { error: 'unauthorized' })

      const userClient = createClient(supabaseUrl, anonKey ?? serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${bearerToken}` } },
      })
      const { data: userData, error: userError } = await userClient.auth.getUser(bearerToken)
      if (userError || !userData?.user?.id) return json(401, { error: 'unauthorized' })
      parentId = userData.user.id
    }

    let onboardingDraft: Record<string, unknown> | null = null
    if (flow === 'landing_onboarding') {
      const draftCandidate = body.draft
      if (draftCandidate && typeof draftCandidate === 'object' && !Array.isArray(draftCandidate)) {
        onboardingDraft = draftCandidate as Record<string, unknown>
      } else {
        return json(400, { error: 'invalid_request' })
      }
    }

    const state = randomHexToken(32)
    const nonce = randomHexToken(16)
    const stateHash = await sha256Hex(state)

    const { error: stateError } = await adminClient.rpc('service_create_line_oauth_state', {
      p_state_hash: stateHash,
      p_nonce: nonce,
      p_flow: flow,
      p_redirect_origin: redirectOrigin,
      p_return_path: returnPath,
      p_parent_id: parentId,
      p_onboarding_draft: onboardingDraft,
      p_anonymous_id: optionalShortString(body.anonymousId, 64),
      p_terms_version: optionalShortString(body.termsVersion, 100),
      p_privacy_version: optionalShortString(body.privacyVersion, 100),
      p_ttl_seconds: 600,
    })
    if (stateError) {
      console.error('[line-auth-start] failed to create oauth state')
      return json(503, { error: 'temporarily_unavailable' })
    }

    const callbackUrl = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/line-auth-callback`
    const authorizeParams = new URLSearchParams({
      response_type: 'code',
      client_id: loginConfig.channelId,
      redirect_uri: callbackUrl,
      state,
      scope: 'profile openid email',
      nonce,
      bot_prompt: 'aggressive',
    })

    return json(200, {
      authorizeUrl: `https://access.line.me/oauth2/v2.1/authorize?${authorizeParams.toString()}`,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const isClientError = error instanceof SyntaxError || message.startsWith('invalid_') || error instanceof TypeError
    if (!isClientError) console.error('[line-auth-start] unexpected failure')
    return json(isClientError ? 400 : 503, { error: isClientError ? 'invalid_request' : 'temporarily_unavailable' })
  }
})
