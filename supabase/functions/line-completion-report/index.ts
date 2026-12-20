import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  ALLOWED_LINE_REDIRECT_ORIGINS,
  DEFAULT_SITE_URL,
  getOptionalLineAccessToken,
} from '../_shared/line.ts'
import { sendLineCompletionReportForChild } from '../_shared/line-completion-report.ts'

function corsHeaders(origin: string | null): Record<string, string> {
  const allowOrigin = origin && ALLOWED_LINE_REDIRECT_ORIGINS.includes(origin)
    ? origin
    : DEFAULT_SITE_URL
  return {
    'access-control-allow-origin': allowOrigin,
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'cache-control': 'no-store',
  }
}

function json(status: number, body: Record<string, unknown>, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...corsHeaders(origin),
    },
  })
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin')
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) })
  }
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' }, origin)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const lineAccessToken = getOptionalLineAccessToken()
  if (!supabaseUrl || !serviceRoleKey) return json(503, { error: 'server_not_configured' }, origin)
  if (!lineAccessToken) return json(200, { status: 'skipped', reason: 'line_not_configured' }, origin)

  const authHeader = request.headers.get('authorization') ?? ''
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!jwt) return json(401, { error: 'unauthorized' }, origin)

  let materialId = ''
  try {
    const body = await request.json() as { materialId?: string }
    materialId = typeof body?.materialId === 'string' ? body.materialId.trim() : ''
  } catch {
    return json(400, { error: 'invalid_json' }, origin)
  }
  if (!materialId) return json(400, { error: 'material_id_required' }, origin)

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await admin.auth.getUser(jwt)
  if (userError || !userData?.user) return json(401, { error: 'unauthorized' }, origin)
  const parentId = userData.user.id

  const { data: material, error: materialError } = await admin
    .from('materials')
    .select('id, child_id, children!inner(id, parent_id)')
    .eq('id', materialId)
    .maybeSingle()

  if (materialError) return json(503, { error: 'material_lookup_failed' }, origin)
  if (!material) return json(404, { error: 'material_not_found' }, origin)
  const child = Array.isArray(material.children) ? material.children[0] : material.children
  if (!child || child.parent_id !== parentId) return json(403, { error: 'forbidden' }, origin)

  const result = await sendLineCompletionReportForChild(admin, {
    parentId,
    childId: material.child_id,
    materialId: material.id,
  })

  if (result.status === 'failed') {
    if (result.reason === 'line_push_failed') {
      return json(502, { status: 'failed', reason: 'line_push_failed' }, origin)
    }
    return json(503, { error: result.reason }, origin)
  }
  return json(200, result, origin)
})
