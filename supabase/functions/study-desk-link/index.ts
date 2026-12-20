import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import { DEFAULT_SITE_URL } from '../_shared/line.ts'
import { generateStudyDeskToken, hashStudyDeskToken } from '../_shared/study-desk-policy.ts'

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

type StudyDeskLinkAction = 'status' | 'create' | 'rotate' | 'revoke'

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const tokenSecret = Deno.env.get('STUDY_DESK_TOKEN_SECRET') ?? serviceRoleKey
  if (!supabaseUrl || !serviceRoleKey || !tokenSecret) {
    return json(503, { error: 'server_not_configured' })
  }

  const authHeader = request.headers.get('authorization') ?? ''
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!jwt) return json(401, { error: 'unauthorized' })

  let action: StudyDeskLinkAction = 'status'
  let childId = ''
  try {
    const body = await request.json() as { action?: unknown; childId?: unknown }
    if (body.action === 'status' || body.action === 'create' || body.action === 'rotate' || body.action === 'revoke') {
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
    .select('id, parent_id, is_active, study_desk_reveal_results')
    .eq('id', childId)
    .maybeSingle()

  if (childError) return json(503, { error: 'child_lookup_failed' })
  if (!child || child.parent_id !== user.id) return json(403, { error: 'forbidden' })

  if (action === 'status') {
    const { data: activeToken, error: tokenError } = await admin
      .from('child_study_desk_tokens')
      .select('created_at, last_used_at')
      .eq('child_id', child.id)
      .is('revoked_at', null)
      .maybeSingle()

    if (tokenError) return json(503, { error: 'token_lookup_failed' })
    return json(200, {
      enabled: Boolean(activeToken),
      createdAt: activeToken?.created_at ?? null,
      lastUsedAt: activeToken?.last_used_at ?? null,
      revealResults: Boolean(child.study_desk_reveal_results),
    })
  }

  if (action === 'revoke') {
    const { error: revokeError } = await admin
      .from('child_study_desk_tokens')
      .update({ revoked_at: new Date().toISOString() })
      .eq('child_id', child.id)
      .is('revoked_at', null)

    if (revokeError) return json(503, { error: 'revoke_failed' })
    return json(200, {
      enabled: false,
      createdAt: null,
      lastUsedAt: null,
      revealResults: Boolean(child.study_desk_reveal_results),
    })
  }

  // create or rotate
  if (!child.is_active) {
    return json(409, { error: 'child_archived' })
  }

  const nowIso = new Date().toISOString()
  const { error: revokePrevError } = await admin
    .from('child_study_desk_tokens')
    .update({ revoked_at: nowIso })
    .eq('child_id', child.id)
    .is('revoked_at', null)

  if (revokePrevError) return json(503, { error: 'rotate_failed' })

  const rawToken = generateStudyDeskToken()
  const tokenHash = await hashStudyDeskToken(rawToken, tokenSecret)

  const { data: inserted, error: insertError } = await admin
    .from('child_study_desk_tokens')
    .insert({
      child_id: child.id,
      parent_id: user.id,
      token_hash: tokenHash,
    })
    .select('created_at')
    .single()

  if (insertError || !inserted) {
    console.error('Failed to create study desk token', insertError?.message)
    return json(503, { error: 'create_failed' })
  }

  const siteUrl = (Deno.env.get('PUBLIC_SITE_URL') ?? DEFAULT_SITE_URL).replace(/\/+$/u, '')
  return json(200, {
    enabled: true,
    url: `${siteUrl}/study?t=${encodeURIComponent(rawToken)}`,
    createdAt: inserted.created_at,
    lastUsedAt: null,
    revealResults: Boolean(child.study_desk_reveal_results),
  })
})
