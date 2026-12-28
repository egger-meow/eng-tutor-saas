import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  sendLineCompletionReportForChild,
  sendLineHomeworkCompletedHook,
} from '../_shared/line-completion-report.ts'
import { hashChildLineAccessToken } from '../_shared/child-line-binding.ts'
import {
  analyzeSubmissionQuality,
  extractPolicyQuestionsFromLesson,
  filterSubmissionForStudyDesk,
  hashStudyDeskToken,
  type StudyDeskSubmission,
} from '../_shared/study-desk-policy.ts'

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type, x-study-desk-token',
  'access-control-allow-methods': 'POST, OPTIONS',
}

const STUDENT_PDF_TTL_SECONDS = 10 * 60
const ALLOWED_DESK_EVENTS = new Set([
  'material_opened',
  'answer_started',
  'save_failed',
  'student_downloaded',
  'desk_opened',
  'first_question_answered',
  'stage_completed',
])

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

function readDeskToken(request: Request): string {
  const headerToken = request.headers.get('x-study-desk-token')?.trim()
  if (headerToken) return headerToken
  const auth = request.headers.get('authorization') ?? ''
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim()
  }
  return ''
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const tokenSecret = Deno.env.get('STUDY_DESK_TOKEN_SECRET') ?? serviceRoleKey
  if (!supabaseUrl || !serviceRoleKey || !tokenSecret) {
    return json(503, { error: 'server_not_configured' })
  }

  const rawToken = readDeskToken(request)
  if (!rawToken || rawToken.length < 32 || rawToken.length > 256) {
    return json(401, { error: 'STUDY_DESK_LINK_INVALID' })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json() as Record<string, unknown>
  } catch {
    return json(400, { error: 'invalid_json' })
  }

  const action = typeof body.action === 'string' ? body.action.trim() : ''
  if (!action) return json(400, { error: 'action_required' })

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  let actorRole: 'child_desk' | 'child_share' | 'child_shared_device' = 'child_desk'
  const childLineHash = await hashChildLineAccessToken(rawToken)
  let { data: resolved, error: resolveError } = await admin
    .rpc('child_line_resolve_access_token', { p_token_hash: childLineHash })
    .maybeSingle()

  if (!resolved && !resolveError) {
    const tokenHash = await hashStudyDeskToken(rawToken, tokenSecret)
    const legacyRes = await admin
      .rpc('study_desk_resolve_token', { p_token_hash: tokenHash })
      .maybeSingle()
    resolved = legacyRes.data
    resolveError = legacyRes.error
    if (resolved) {
      actorRole = resolved.token_purpose === 'shared_device' ? 'child_shared_device' : 'child_share'
    }
  }

  if (resolveError) {
    console.error('study_desk token resolution failed', resolveError.message)
    return json(503, { error: 'study_desk_unavailable' })
  }

  if (!resolved) {
    return json(401, { error: 'STUDY_DESK_LINK_INVALID' })
  }

  const childId = resolved.child_id as string
  const parentId = resolved.parent_id as string
  const revealResults = Boolean(resolved.study_desk_reveal_results)

  if (action === 'overview') {
    const { data: materials, error: listError } = await admin
      .rpc('study_desk_list_materials', { p_child_id: childId })

    if (listError) {
      console.error('study_desk_list_materials failed', listError.message)
      return json(503, { error: 'study_desk_unavailable' })
    }

    return json(200, {
      child: {
        displayName: resolved.display_name,
        grade: Number(resolved.grade),
        revealResults,
      },
      materials: Array.isArray(materials) ? materials : [],
    })
  }

  const materialId = typeof body.materialId === 'string' ? body.materialId.trim() : ''
  if (!materialId) return json(400, { error: 'material_id_required' })

  if (action === 'review') {
    if (!revealResults) return json(200, {})
    const { data, error } = await admin.rpc('read_submission_review', {
      p_material_id: materialId, p_child_id: childId,
    })
    if (error) return json(503, { error: 'review_unavailable' })
    return json(200, data?.text ? {
      text: data.text, analyses: data.analyses, focus: data.focus, source: data.source, questionId: data.questionId,
    } : { pending: data?.pending === true })
  }

  if (action === 'material') {
    const [projRes, draftRes, subRes, hwRes, hwDraftRes, navRes, reflRes] = await Promise.all([
      admin.rpc('study_desk_get_projection', { p_child_id: childId, p_material_id: materialId }).maybeSingle(),
      admin.rpc('study_desk_get_draft', { p_child_id: childId, p_material_id: materialId }).maybeSingle(),
      admin.rpc('study_desk_get_submission', { p_child_id: childId, p_material_id: materialId }),
      admin.rpc('study_desk_get_homework_submission', { p_child_id: childId, p_material_id: materialId }),
      admin.rpc('study_desk_get_homework_draft', { p_child_id: childId, p_material_id: materialId }),
      admin.rpc('study_desk_get_navigation', { p_child_id: childId, p_material_id: materialId }),
      admin.rpc('study_desk_get_child_reflection', { p_child_id: childId, p_material_id: materialId }),
    ])

    if (projRes.error || draftRes.error || subRes.error || hwRes.error || hwDraftRes.error || navRes.error) {
      console.error('study_desk material fetch error', {
        proj: projRes.error?.message,
        draft: draftRes.error?.message,
        sub: subRes.error?.message,
        homework: hwRes.error?.message,
        hwDraft: hwDraftRes.error?.message,
        nav: navRes.error?.message,
      })
      return json(503, { error: 'study_desk_unavailable' })
    }

    if (!projRes.data) {
      return json(404, { error: 'material_not_found' })
    }

    const projection = {
      material_id: projRes.data.material_id,
      child_id: projRes.data.child_id,
      child_name: projRes.data.child_name,
      material_week: projRes.data.material_week,
      week_number: Number(projRes.data.week_number),
      revision: Number(projRes.data.revision),
      title: projRes.data.title,
      student_lesson: projRes.data.student_lesson,
      has_student_pdf: Boolean(projRes.data.student_pdf_path),
      release_at: projRes.data.release_at,
    }

    const rawSubmission = (subRes.data ?? null) as StudyDeskSubmission | null
    const rawHwSubmission = (hwRes.data ?? null) as StudyDeskSubmission | null

    return json(200, {
      child: {
        displayName: resolved.display_name,
        grade: Number(resolved.grade),
        revealResults,
      },
      projection,
      draft: draftRes.data
        ? {
            answers: draftRes.data.answers ?? {},
            self_check: draftRes.data.self_check ?? [],
            version: Number(draftRes.data.version ?? 0),
            updated_at: draftRes.data.updated_at,
          }
        : null,
      homeworkDraft: hwDraftRes.data ?? null,
      submission: filterSubmissionForStudyDesk(rawSubmission, revealResults),
      homeworkSubmission: filterSubmissionForStudyDesk(rawHwSubmission, revealResults),
      navigation: navRes.data ?? null,
      reflection: reflRes.data ?? null,
    })
  }

  if (action === 'save-draft') {
    const answers = (body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers))
      ? body.answers as Record<string, unknown>
      : {}
    const selfCheck = Array.isArray(body.selfCheck) ? body.selfCheck : []
    const clientVersion = typeof body.clientVersion === 'number' ? Math.floor(body.clientVersion) : 0

    const { data: saved, error: saveError } = await admin.rpc('study_desk_save_draft', {
      p_child_id: childId,
      p_material_id: materialId,
      p_answers: answers,
      p_self_check: selfCheck,
      p_client_version: clientVersion,
    })

    if (saveError) {
      const msg = saveError.message || ''
      if (msg.includes('MATERIAL_ALREADY_SUBMITTED')) {
        return json(409, { error: 'MATERIAL_ALREADY_SUBMITTED' })
      }
      if (msg.includes('MATERIAL_NOT_FOUND_OR_FORBIDDEN')) {
        return json(404, { error: 'material_not_found' })
      }
      return json(503, { error: 'save_draft_failed' })
    }

    return json(200, { result: saved })
  }

  if (action === 'save-homework-draft') {
    const answers = (body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers))
      ? body.answers as Record<string, unknown>
      : {}

    const { data: saved, error: saveError } = await admin.rpc('study_desk_save_homework_draft', {
      p_child_id: childId,
      p_material_id: materialId,
      p_answers: answers,
    })

    if (saveError) {
      const msg = saveError.message || ''
      if (msg.includes('HOMEWORK_ALREADY_SUBMITTED')) {
        return json(409, { error: 'HOMEWORK_ALREADY_SUBMITTED' })
      }
      if (msg.includes('MATERIAL_NOT_FOUND_OR_FORBIDDEN')) {
        return json(404, { error: 'material_not_found' })
      }
      return json(503, { error: 'save_homework_draft_failed' })
    }

    return json(200, { homeworkDraft: saved })
  }

  if (action === 'submit') {
    const clientVersion = typeof body.clientVersion === 'number' ? Math.floor(body.clientVersion) : 0

    // Check existing submission first so idempotent re-calls do not duplicate LINE push
    const existingRes = await admin.rpc('study_desk_get_submission', {
      p_child_id: childId,
      p_material_id: materialId,
    })
    if (existingRes.error) return json(503, { error: 'submission_lookup_failed' })
    if (existingRes.data) {
      return json(200, {
        submission: filterSubmissionForStudyDesk(existingRes.data as StudyDeskSubmission, revealResults),
      })
    }

    // Load projection & draft server-side to compute quality flags accurately
    const [projRes, draftRes] = await Promise.all([
      admin.rpc('study_desk_get_projection', { p_child_id: childId, p_material_id: materialId }).maybeSingle(),
      admin.rpc('study_desk_get_draft', { p_child_id: childId, p_material_id: materialId }).maybeSingle(),
    ])
    if (projRes.error || draftRes.error) return json(503, { error: 'submit_lookup_failed' })
    if (!projRes.data) return json(404, { error: 'material_not_found' })

    const questions = extractPolicyQuestionsFromLesson(projRes.data.student_lesson as Record<string, unknown>)
    const draftAnswers = (draftRes.data?.answers ?? {}) as Record<string, string>
    const quality = analyzeSubmissionQuality(questions, draftAnswers)

    if (quality.missingQuestionIds.length > 0) {
      return json(400, {
        error: 'INCOMPLETE_ANSWERS',
        missingQuestionIds: quality.missingQuestionIds,
        missingUnitIds: quality.missingUnitIds,
      })
    }

    const { data: submitResult, error: submitError } = await admin.rpc('study_desk_submit_material', {
      p_child_id: childId,
      p_material_id: materialId,
      p_client_version: clientVersion,
      p_require_all_answered: true,
      p_flagged_question_ids: quality.flaggedQuestionIds,
    })

    if (submitError) {
      if (submitError.message?.includes('MATERIAL_NOT_FOUND_OR_FORBIDDEN')) {
        return json(404, { error: 'material_not_found' })
      }
      return json(503, { error: 'submit_failed' })
    }

    const resultObj = submitResult as Record<string, unknown> | null
    if (resultObj?.conflict) {
      return json(409, { conflict: true, version: resultObj.version })
    }
    if (resultObj?.incomplete) {
      return json(400, {
        error: 'INCOMPLETE_ANSWERS',
        missingQuestionIds: resultObj.missing_question_ids ?? [],
      })
    }

    // The database decides this under the material lock, including concurrent retries.
    if (resultObj?.new_submission === true) {
      EdgeRuntime.waitUntil(sendLineCompletionReportForChild(admin, {
        parentId,
        childId,
        materialId,
        submittedViaOverride: 'study_desk',
        flaggedCountOverride: quality.flaggedQuestionIds.length,
      }).then(result => {
        if (result.status === 'failed') console.error('Study desk LINE report failed', result.reason)
      }).catch(() => console.error('Study desk LINE report failed')))
    }

    return json(200, {
      submission: filterSubmissionForStudyDesk(submitResult as StudyDeskSubmission, revealResults),
    })
  }

  if (action === 'submit-homework') {
    const answers = (body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers))
      ? body.answers as Record<string, unknown>
      : {}
    const { data: hwResult, error: hwError } = await admin.rpc('study_desk_submit_homework', {
      p_child_id: childId,
      p_material_id: materialId,
      p_answers: answers,
      p_actor_role: actorRole,
    })
    if (hwError) {
      if (hwError.message?.includes('EMPTY_HOMEWORK')) return json(400, { error: 'empty_homework' })
      if (hwError.message?.includes('MATERIAL_NOT_FOUND_OR_FORBIDDEN')) {
        return json(404, { error: 'material_not_found' })
      }
      return json(503, { error: 'submit_homework_failed' })
    }
    const hwObj = hwResult as Record<string, unknown> | null
    if (hwObj?.new_submission === true) {
      EdgeRuntime.waitUntil(sendLineHomeworkCompletedHook(admin, {
        parentId,
        childId,
        materialId,
      }).then((result) => {
        if (result.status === 'failed') console.error('Study desk homework hook failed', result.reason)
      }).catch(() => console.error('Study desk homework hook failed')))
    }
    return json(200, {
      homeworkSubmission: filterSubmissionForStudyDesk(hwResult as StudyDeskSubmission, revealResults),
    })
  }

  if (action === 'save-position') {
    const chapterId = typeof body.chapterId === 'string' ? body.chapterId.trim() : ''
    const questionId = typeof body.questionId === 'string' ? body.questionId.trim() : null
    const clientVersion = typeof body.clientVersion === 'number' ? Math.floor(body.clientVersion) : 0

    const { data: navSaved, error: navError } = await admin.rpc('study_desk_save_navigation', {
      p_child_id: childId,
      p_material_id: materialId,
      p_chapter_id: chapterId,
      p_question_id: questionId,
      p_client_version: clientVersion,
    })
    if (navError) return json(400, { error: 'save_position_failed' })
    return json(200, { result: navSaved })
  }

  if (action === 'save-reflection') {
    const difficultyFeel = typeof body.difficultyFeel === 'string' ? body.difficultyFeel.trim() : null
    const nextTopicWish = typeof body.nextTopicWish === 'string' ? body.nextTopicWish.trim() : null
    const customTopicNote = typeof body.customTopicNote === 'string' ? body.customTopicNote.trim() : null

    const { data: reflData, error: reflError } = await admin.rpc('study_desk_save_child_reflection', {
      p_child_id: childId,
      p_material_id: materialId,
      p_difficulty_feel: difficultyFeel,
      p_next_topic_wish: nextTopicWish,
      p_custom_topic_note: customTopicNote,
    })
    if (reflError) return json(400, { error: 'save_reflection_failed' })
    return json(200, { reflection: reflData })
  }

  if (action === 'record-event') {
    const eventName = typeof body.eventName === 'string' ? body.eventName.trim() : ''
    const stageId = typeof body.stageId === 'string' ? body.stageId.trim() : null
    if (!ALLOWED_DESK_EVENTS.has(eventName)) {
      return json(403, { error: 'forbidden_event' })
    }
    const { error: eventError } = await admin.rpc('study_desk_record_event', {
      p_child_id: childId,
      p_material_id: materialId,
      p_event_name: eventName,
      p_actor_role: actorRole,
      ...(stageId ? { p_stage_id: stageId } : {}),
    })
    if (eventError) return json(400, { error: 'record_event_failed' })
    return json(200, { ok: true })
  }

  if (action === 'student-pdf') {
    const { data: proj, error: projError } = await admin
      .rpc('study_desk_get_projection', { p_child_id: childId, p_material_id: materialId })
      .maybeSingle()

    if (projError) return json(503, { error: 'student_pdf_unavailable' })
    if (!proj || !proj.student_pdf_path) return json(404, { error: 'student_pdf_not_found' })

    const signed = await admin.storage
      .from('weekly-materials')
      .createSignedUrl(proj.student_pdf_path as string, STUDENT_PDF_TTL_SECONDS, { download: false })

    if (signed.error || !signed.data?.signedUrl) {
      return json(503, { error: 'student_pdf_sign_failed' })
    }
    return json(200, { url: signed.data.signedUrl })
  }

  return json(400, { error: 'unknown_action' })
})
