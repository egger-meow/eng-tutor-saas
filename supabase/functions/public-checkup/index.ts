import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import { randomHexToken, sha256Hex } from '../_shared/line.ts'
import {
  CHECKUP_ITEM_COUNT,
  assembleCheckupItems,
  gradeCheckupSubmission,
  isValidCheckupGradeStage,
  sanitizeCheckupItem,
  type CheckupSubmissionResponse,
  type RawCheckupItem,
  type RawCheckupPassage,
} from '../_shared/public-checkup.ts'

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
}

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

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > 32 * 1024) throw new Error('payload_too_large')
  const raw = await request.text()
  if (raw.length > 32 * 1024) throw new Error('payload_too_large')
  if (!raw.trim()) return {}
  const parsed = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('invalid_request')
  }
  return parsed as Record<string, unknown>
}

function optionalShortString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const clean = value.trim()
  if (!clean) return null
  return clean.slice(0, maxLength)
}

function normalizeResponses(raw: unknown): CheckupSubmissionResponse[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > CHECKUP_ITEM_COUNT) {
    throw new Error('invalid_responses')
  }
  return raw.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('invalid_responses')
    }
    const obj = entry as Record<string, unknown>
    const itemId = typeof obj.itemId === 'string' ? obj.itemId.trim() : ''
    if (!itemId || itemId.length > 100) throw new Error('invalid_responses')
    const skipped = obj.skipped === true
    const choiceId = typeof obj.choiceId === 'string' && obj.choiceId.trim()
      ? obj.choiceId.trim().slice(0, 10)
      : null
    return { itemId, choiceId, skipped }
  })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return json(503, { error: 'server_not_configured' })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  try {
    const body = await readJsonBody(request)
    const action = typeof body.action === 'string' ? body.action.trim() : ''

    if (action === 'start') {
      if (!isValidCheckupGradeStage(body.gradeStage)) {
        return json(400, { error: 'invalid_grade_stage' })
      }
      const gradeStage = body.gradeStage
      const anonymousId = optionalShortString(body.anonymousId, 64)

      const [{ data: itemRows, error: itemsError }, { data: passageRows, error: passagesError }] =
        await Promise.all([
          adminClient
            .from('assessment_items')
            .select('id, domain, skill, difficulty, grade_band, response_type, passage_id, prompt, choices, correct_choice, status')
            .eq('status', 'active')
            .eq('response_type', 'single_choice'),
          adminClient
            .from('assessment_passages')
            .select('id, title, content, word_count, grade_band, status')
            .eq('status', 'active'),
        ])

      if (itemsError || passagesError) {
        console.error('[public-checkup] failed to load assessment bank')
        return json(503, { error: 'question_bank_unavailable' })
      }

      const assembled = assembleCheckupItems(
        (itemRows ?? []) as RawCheckupItem[],
        (passageRows ?? []) as RawCheckupPassage[],
        gradeStage,
      )

      const sessionToken = randomHexToken(32)
      const sessionTokenHash = await sha256Hex(sessionToken)
      const itemIds = assembled.items.map((item) => item.id)

      const { error: insertError } = await adminClient
        .from('public_checkup_sessions')
        .insert({
          session_token_hash: sessionTokenHash,
          anonymous_id: anonymousId,
          grade_stage: gradeStage,
          item_ids: itemIds,
          passage_id: assembled.passage?.id ?? null,
          status: 'in_progress',
        })

      if (insertError) {
        console.error('[public-checkup] failed to create checkup session')
        return json(503, { error: 'session_create_failed' })
      }

      return json(200, {
        sessionToken,
        gradeStage,
        totalItems: assembled.items.length,
        items: assembled.items.map((item) => sanitizeCheckupItem(item, assembled.passage)),
      })
    }

    if (action === 'submit') {
      const sessionToken = optionalShortString(body.sessionToken, 128)
      if (!sessionToken) return json(400, { error: 'invalid_session_token' })
      const responses = normalizeResponses(body.responses)
      const sessionTokenHash = await sha256Hex(sessionToken)

      const { data: sessionRow, error: sessionError } = await adminClient
        .from('public_checkup_sessions')
        .select('id, grade_stage, item_ids, status, result_summary, expires_at')
        .eq('session_token_hash', sessionTokenHash)
        .maybeSingle()

      if (sessionError) return json(503, { error: 'session_lookup_failed' })
      if (!sessionRow) return json(404, { error: 'session_not_found' })
      if (new Date(sessionRow.expires_at).getTime() < Date.now()) {
        return json(410, { error: 'session_expired' })
      }

      if (sessionRow.status === 'completed' && sessionRow.result_summary) {
        return json(200, { result: sessionRow.result_summary })
      }

      const itemIds = Array.isArray(sessionRow.item_ids)
        ? (sessionRow.item_ids as string[])
        : []
      const { data: itemRows, error: itemsError } = await adminClient
        .from('assessment_items')
        .select('id, domain, skill, difficulty, grade_band, response_type, passage_id, prompt, choices, correct_choice, status')
        .in('id', itemIds)

      if (itemsError || !itemRows || itemRows.length === 0) {
        return json(503, { error: 'question_bank_unavailable' })
      }

      const itemById = new Map<string, RawCheckupItem>()
      for (const row of itemRows as RawCheckupItem[]) {
        itemById.set(row.id, row)
      }
      const orderedItems = itemIds
        .map((id) => itemById.get(id))
        .filter((item): item is RawCheckupItem => Boolean(item))

      const result = gradeCheckupSubmission(
        orderedItems,
        responses,
        sessionRow.grade_stage,
      )

      const { error: updateError } = await adminClient
        .from('public_checkup_sessions')
        .update({
          responses,
          result_summary: result,
          status: 'completed',
          completed_at: new Date().toISOString(),
        })
        .eq('id', sessionRow.id)

      if (updateError) {
        console.error('[public-checkup] failed to save checkup result')
        return json(503, { error: 'result_save_failed' })
      }

      return json(200, { result })
    }

    if (action === 'result') {
      const sessionToken = optionalShortString(body.sessionToken, 128)
      if (!sessionToken) return json(400, { error: 'invalid_session_token' })
      const sessionTokenHash = await sha256Hex(sessionToken)

      const { data: sessionRow, error: sessionError } = await adminClient
        .from('public_checkup_sessions')
        .select('status, result_summary, expires_at')
        .eq('session_token_hash', sessionTokenHash)
        .maybeSingle()

      if (sessionError) return json(503, { error: 'session_lookup_failed' })
      if (!sessionRow) return json(404, { error: 'session_not_found' })
      if (new Date(sessionRow.expires_at).getTime() < Date.now()) {
        return json(410, { error: 'session_expired' })
      }
      if (sessionRow.status !== 'completed' || !sessionRow.result_summary) {
        return json(409, { error: 'session_not_completed' })
      }

      return json(200, { result: sessionRow.result_summary })
    }

    return json(400, { error: 'invalid_action' })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message === 'payload_too_large') return json(413, { error: 'payload_too_large' })
    const isClientError =
      error instanceof SyntaxError ||
      message === 'invalid_request' ||
      message === 'invalid_responses'
    if (!isClientError) console.error('[public-checkup] unexpected error', message)
    return json(isClientError ? 400 : 503, {
      error: isClientError ? 'invalid_request' : 'temporarily_unavailable',
    })
  }
})
