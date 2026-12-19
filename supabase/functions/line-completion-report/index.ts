import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  ALLOWED_LINE_REDIRECT_ORIGINS,
  DEFAULT_SITE_URL,
  buildCompletionReportFlexMessage,
  getOptionalLineAccessToken,
  sendLinePush,
} from '../_shared/line.ts'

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

type SubmissionResultItem = {
  status?: string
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
    .select('id, child_id, generation_summary, canonical_source, children!inner(id, parent_id, display_name)')
    .eq('id', materialId)
    .maybeSingle()

  if (materialError || !material) return json(404, { error: 'material_not_found' }, origin)
  const child = Array.isArray(material.children) ? material.children[0] : material.children
  if (!child || child.parent_id !== parentId) return json(403, { error: 'forbidden' }, origin)

  const { data: binding } = await admin
    .from('parent_line_bindings')
    .select('line_user_id, is_friend, unfollowed_at')
    .eq('parent_id', parentId)
    .maybeSingle()

  if (!binding?.line_user_id || binding.is_friend !== true || binding.unfollowed_at) {
    return json(200, { status: 'skipped', reason: 'line_not_deliverable' }, origin)
  }

  const { data: submission } = await admin
    .from('student_material_submissions')
    .select('submitted_at, grading_results')
    .eq('material_id', materialId)
    .maybeSingle()

  if (!submission) return json(200, { status: 'skipped', reason: 'submission_not_found' }, origin)

  const results: SubmissionResultItem[] = Array.isArray(submission.grading_results)
    ? submission.grading_results as SubmissionResultItem[]
    : []

  const objectiveCorrect = results.filter((r) => r.status === 'correct').length
  const objectiveIncorrect = results.filter((r) => r.status === 'incorrect').length
  const unanswered = results.filter((r) => r.status === 'unanswered').length
  const openReview = results.filter((r) => r.status === 'open_review').length

  const summary = (material.generation_summary && typeof material.generation_summary === 'object')
    ? material.generation_summary as Record<string, unknown>
    : {}
  const canonical = (material.canonical_source && typeof material.canonical_source === 'object')
    ? material.canonical_source as Record<string, unknown>
    : {}

  const materialTitle = typeof summary.title === 'string' && summary.title.trim() ? summary.title.trim() : null
  const learningFocus = typeof summary.learningFocus === 'string' && summary.learningFocus.trim() ? summary.learningFocus.trim() : null
  const parentConversationStarterZh =
    (typeof canonical.parentConversationStarterZh === 'string' && canonical.parentConversationStarterZh.trim())
      ? canonical.parentConversationStarterZh.trim()
      : (typeof summary.parentConversationStarterZh === 'string' && summary.parentConversationStarterZh.trim()
        ? summary.parentConversationStarterZh.trim()
        : null)

  const siteUrl = (Deno.env.get('PUBLIC_SITE_URL') ?? DEFAULT_SITE_URL).trim() || DEFAULT_SITE_URL
  const flexMessage = buildCompletionReportFlexMessage({
    childName: child.display_name,
    materialTitle,
    objectiveCorrect,
    objectiveIncorrect,
    unanswered,
    openReview,
    learningFocus,
    parentConversationStarterZh,
    siteUrl,
  })

  try {
    await sendLinePush({
      accessToken: lineAccessToken,
      to: binding.line_user_id,
      messages: [flexMessage],
    })
    return json(200, { status: 'sent' }, origin)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[AUDIT] line_completion_report_failed', { materialId, error: message })
    return json(200, { status: 'failed', reason: message.slice(0, 200) }, origin)
  }
})
