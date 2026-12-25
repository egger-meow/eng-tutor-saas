import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  CHILD_BIND_CODE_TTL_SECONDS,
  LINE_OA_ADD_FRIEND_URL,
  buildChildBindLineShareUrl,
  buildChildBindShareText,
  generateChildBindCode,
  hashChildBindCode,
} from '../_shared/child-line-binding.ts'
import {
  getOptionalLineAccessToken,
  unlinkRichMenuFromUser,
} from '../_shared/line.ts'

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
}

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

type ChildLineBindingAction = 'status' | 'create-code' | 'unbind'

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return json(503, { error: 'server_not_configured' })
  }

  const authHeader = request.headers.get('authorization') ?? ''
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!jwt) return json(401, { error: 'unauthorized' })

  let action: ChildLineBindingAction = 'status'
  let childId = ''
  try {
    const body = await request.json() as { action?: unknown; childId?: unknown }
    if (body.action === 'status' || body.action === 'create-code' || body.action === 'unbind') {
      action = body.action
    } else {
      return json(400, { error: 'invalid_action' })
    }
    childId = typeof body.childId === 'string' ? body.childId.trim() : ''
  } catch {
    return json(400, { error: 'invalid_json' })
  }

  if (!childId) return json(400, { error: 'child_id_required' })

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: { user }, error: userError } = await admin.auth.getUser(jwt)
  if (userError || !user) return json(401, { error: 'unauthorized' })

  const { data: child, error: childError } = await admin
    .from('children')
    .select('id, parent_id, display_name, is_active, study_desk_reveal_results')
    .eq('id', childId)
    .maybeSingle()

  if (childError) return json(503, { error: 'child_lookup_failed' })
  if (!child || child.parent_id !== user.id) return json(403, { error: 'forbidden' })

  const { data: legacyToken } = await admin
    .from('child_study_desk_tokens')
    .select('id')
    .eq('child_id', child.id)
    .is('revoked_at', null)
    .maybeSingle()

  if (action === 'status') {
    const { data: binding, error: bindingError } = await admin
      .from('child_line_bindings')
      .select('line_display_name, is_friend, unfollowed_at, linked_at')
      .eq('child_id', child.id)
      .eq('parent_id', user.id)
      .maybeSingle()

    if (bindingError) return json(503, { error: 'binding_lookup_failed' })
    return json(200, {
      bound: Boolean(binding),
      lineDisplayName: binding?.line_display_name ?? null,
      isFriend: binding ? Boolean(binding.is_friend) : false,
      unfollowedAt: binding?.unfollowed_at ?? null,
      linkedAt: binding?.linked_at ?? null,
      revealResults: Boolean(child.study_desk_reveal_results),
      legacyStudyDeskEnabled: Boolean(legacyToken),
    })
  }

  if (action === 'unbind') {
    const { data: prevLineUserId, error: unbindError } = await admin.rpc('service_unbind_child_line', {
      p_parent_id: user.id,
      p_child_id: child.id,
    })

    if (unbindError) return json(503, { error: 'unbind_failed' })

    const accessToken = getOptionalLineAccessToken()
    if (accessToken && typeof prevLineUserId === 'string' && prevLineUserId.trim()) {
      await unlinkRichMenuFromUser(accessToken, prevLineUserId.trim())
    }

    return json(200, {
      bound: false,
      lineDisplayName: null,
      isFriend: false,
      unfollowedAt: null,
      linkedAt: null,
      revealResults: Boolean(child.study_desk_reveal_results),
      legacyStudyDeskEnabled: Boolean(legacyToken),
    })
  }

  // action === 'create-code'
  if (!child.is_active) {
    return json(409, { error: 'child_archived' })
  }

  let code = ''
  let expiresAt: string | null = null
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidate = generateChildBindCode()
    const codeHash = await hashChildBindCode(candidate)
    const { data, error: createError } = await admin.rpc('service_create_child_bind_code', {
      p_parent_id: user.id,
      p_child_id: child.id,
      p_code_hash: codeHash,
      p_ttl_seconds: CHILD_BIND_CODE_TTL_SECONDS,
    })
    if (!createError && typeof data === 'string' && data) {
      code = candidate
      expiresAt = data
      break
    }
    if (createError?.code !== '23505') {
      return json(503, { error: 'create_code_failed' })
    }
  }

  if (!code || !expiresAt) {
    return json(503, { error: 'create_code_failed' })
  }

  return json(200, {
    code,
    expiresAt,
    shareText: buildChildBindShareText(child.display_name, code, LINE_OA_ADD_FRIEND_URL),
    lineShareUrl: buildChildBindLineShareUrl(child.display_name, code, LINE_OA_ADD_FRIEND_URL),
    addFriendUrl: LINE_OA_ADD_FRIEND_URL,
  })
})
