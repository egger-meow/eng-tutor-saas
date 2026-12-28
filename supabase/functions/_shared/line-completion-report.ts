import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  DEFAULT_SITE_URL,
  buildCompletionReportFlexMessage,
  buildHomeworkCompletedHookFlexMessage,
  getOptionalLineAccessToken,
  sendLinePush,
} from './line.ts'

type SubmissionResultItem = {
  question_id?: string
  status?: string
  complete?: boolean
}

export type CompletionReportSendResult =
  | { status: 'sent' }
  | { status: 'skipped'; reason: string }
  | { status: 'failed'; reason: string }

function extractFirstMissedConcept(
  results: SubmissionResultItem[],
  canonical: Record<string, unknown>,
): string | null {
  const answers = Array.isArray(canonical.answers) ? canonical.answers : []
  const answerMap = new Map<string, Record<string, unknown>>()
  for (const item of answers) {
    if (item && typeof item === 'object' && typeof (item as { questionId?: unknown }).questionId === 'string') {
      answerMap.set((item as { questionId: string }).questionId, item as Record<string, unknown>)
    }
  }
  for (const res of results) {
    if (res.status !== 'incorrect' || !res.question_id) continue
    const ans = answerMap.get(res.question_id)
    if (!ans) continue
    const misconception = typeof ans.likelyMisconceptionZh === 'string' ? ans.likelyMisconceptionZh.trim() : ''
    if (misconception) return misconception
    const explanation = typeof ans.explanationZh === 'string' ? ans.explanationZh.trim() : ''
    if (explanation) return explanation
  }
  return null
}

async function isFirstMaterialForChild(
  admin: SupabaseClient,
  childId: string,
  materialId: string,
): Promise<boolean> {
  try {
    const { data: snap } = await admin
      .from('child_weekly_learning_snapshots')
      .select('sequence_number')
      .eq('material_id', materialId)
      .eq('child_id', childId)
      .maybeSingle()
    if (typeof snap?.sequence_number === 'number') {
      return snap.sequence_number === 1
    }
    const { data: first } = await admin
      .from('materials')
      .select('id')
      .eq('child_id', childId)
      .order('material_week', { ascending: true })
      .order('revision', { ascending: true })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle()
    return first?.id === materialId
  } catch {
    return false
  }
}

// Allow the live worker a short head start. Scheduled jobs never need a second push.
async function parentReview(admin: SupabaseClient, childId: string, materialId: string): Promise<string | null> {
  try {
    for (let i = 0; i <= 6; i++) {
      const { data, error } = await admin.rpc('read_submission_review', {
        p_material_id: materialId, p_child_id: childId, p_line: true,
      }).abortSignal(AbortSignal.timeout(1500))
      if (error) return null
      if (typeof data?.text === 'string') return data.text
      if (!data?.live || !data.pending || i === 6) break
      await new Promise(resolve => setTimeout(resolve, 2000))
    }
  } catch { /* The existing completion message remains usable. */ }
  return null
}

export async function sendLineCompletionReportForChild(
  admin: SupabaseClient,
  {
    parentId,
    childId,
    materialId,
    submittedViaOverride,
    flaggedCountOverride,
  }: {
    parentId: string
    childId: string
    materialId: string
    submittedViaOverride?: 'parent' | 'study_desk'
    flaggedCountOverride?: number
  },
): Promise<CompletionReportSendResult> {
  const lineAccessToken = getOptionalLineAccessToken()
  if (!lineAccessToken) return { status: 'skipped', reason: 'line_not_configured' }

  const { data: material, error: materialError } = await admin
    .from('materials')
    .select('id, child_id, generation_summary, canonical_source, children!inner(id, parent_id, display_name)')
    .eq('id', materialId)
    .eq('child_id', childId)
    .maybeSingle()

  if (materialError) return { status: 'failed', reason: 'material_lookup_failed' }
  if (!material) return { status: 'skipped', reason: 'material_not_found' }
  const child = Array.isArray(material.children) ? material.children[0] : material.children
  if (!child || child.parent_id !== parentId) return { status: 'skipped', reason: 'forbidden' }

  const { data: binding, error: bindingError } = await admin
    .from('parent_line_bindings')
    .select('line_user_id, is_friend, unfollowed_at, nudge_opt_out')
    .eq('parent_id', parentId)
    .maybeSingle()

  if (bindingError) return { status: 'failed', reason: 'binding_lookup_failed' }
  if (!binding?.line_user_id || binding.is_friend !== true || binding.unfollowed_at) {
    return { status: 'skipped', reason: 'line_not_deliverable' }
  }

  const { data: submission, error: submissionError } = await admin
    .from('student_material_submissions')
    .select('submitted_at, results, submitted_via, flagged_question_ids')
    .eq('material_id', material.id)
    .eq('child_id', material.child_id)
    .maybeSingle()

  if (submissionError) return { status: 'failed', reason: 'submission_lookup_failed' }
  if (!submission) return { status: 'skipped', reason: 'submission_not_found' }

  // LINE retains push retry keys for 24h; avoid re-sending for old submissions.
  const submitted = Date.parse(submission.submitted_at)
  if (!Number.isFinite(submitted) || Date.now() - submitted >= 24 * 60 * 60 * 1000) {
    return { status: 'skipped', reason: 'submission_expired' }
  }
  if (!Array.isArray(submission.results)) {
    return { status: 'failed', reason: 'submission_results_invalid' }
  }

  const results: SubmissionResultItem[] = submission.results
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

  const submittedVia = submittedViaOverride
    ?? (submission.submitted_via === 'study_desk' ? 'study_desk' : 'parent')
  const flaggedCount = typeof flaggedCountOverride === 'number'
    ? flaggedCountOverride
    : (Array.isArray(submission.flagged_question_ids) ? submission.flagged_question_ids.length : 0)

  let difficultyFeel: 'easy' | 'just_right' | 'hard' | null = null
  let nextTopicWish: 'keep_interest' | 'try_new' | 'exam_sprint' | 'custom' | null = null
  let customTopicNote: string | null = null
  try {
    const { data: refl } = await admin
      .from('child_material_reflections')
      .select('difficulty_feel, next_topic_wish, custom_topic_note')
      .eq('material_id', material.id)
      .maybeSingle()
    if (refl?.difficulty_feel === 'easy' || refl?.difficulty_feel === 'just_right' || refl?.difficulty_feel === 'hard') {
      difficultyFeel = refl.difficulty_feel
    }
    if (
      refl?.next_topic_wish === 'keep_interest' ||
      refl?.next_topic_wish === 'try_new' ||
      refl?.next_topic_wish === 'exam_sprint' ||
      refl?.next_topic_wish === 'custom'
    ) {
      nextTopicWish = refl.next_topic_wish
    }
    if (typeof refl?.custom_topic_note === 'string' && refl.custom_topic_note.trim()) {
      customTopicNote = refl.custom_topic_note.trim()
    }
  } catch {
    // Non-blocking enrichment
  }

  let isFreeWeek1UnlockMode = false
  if (!binding.nudge_opt_out && await isFirstMaterialForChild(admin, childId, material.id)) {
    try {
      const { data: hasPaid } = await admin.rpc('service_has_followup_entitlement', { p_child_id: childId })
      isFreeWeek1UnlockMode = hasPaid === false
    } catch {
      // Leave false if entitlement lookup fails
    }
  }

  const missedConceptHint = isFreeWeek1UnlockMode
    ? extractFirstMissedConcept(results, canonical)
    : null

  const siteUrl = (Deno.env.get('PUBLIC_SITE_URL') ?? DEFAULT_SITE_URL).trim() || DEFAULT_SITE_URL
  const flexMessage = buildCompletionReportFlexMessage({
    materialId: material.id,
    childId,
    childName: child.display_name,
    materialTitle,
    objectiveCorrect,
    objectiveIncorrect,
    unanswered,
    openReview,
    learningFocus,
    parentConversationStarterZh: await parentReview(admin, childId, materialId) ?? parentConversationStarterZh,
    submittedVia,
    flaggedCount,
    difficultyFeel,
    isFreeWeek1UnlockMode,
    nextTopicWish,
    customTopicNote,
    missedConceptHint,
    siteUrl,
  })

  try {
    await sendLinePush({
      accessToken: lineAccessToken,
      to: binding.line_user_id,
      retryKey: material.id,
      messages: [flexMessage],
    })
    return { status: 'sent' }
  } catch {
    console.error('[AUDIT] line_completion_report_failed', { materialId })
    return { status: 'failed', reason: 'line_push_failed' }
  }
}

export async function sendLineHomeworkCompletedHook(
  admin: SupabaseClient,
  {
    parentId,
    childId,
    materialId,
  }: {
    parentId: string
    childId: string
    materialId: string
  },
): Promise<CompletionReportSendResult> {
  const lineAccessToken = getOptionalLineAccessToken()
  if (!lineAccessToken) return { status: 'skipped', reason: 'line_not_configured' }

  const { data: existingLog, error: logError } = await admin
    .from('learning_nudge_log')
    .select('id')
    .eq('material_id', materialId)
    .eq('nudge_type', 'day1_parent_hw_completed')
    .maybeSingle()
  if (logError) return { status: 'failed', reason: 'log_lookup_failed' }
  if (existingLog) return { status: 'skipped', reason: 'already_sent' }

  const { data: material, error: materialError } = await admin
    .from('materials')
    .select('id, child_id, generation_summary, children!inner(id, parent_id, display_name, is_internal_test)')
    .eq('id', materialId)
    .eq('child_id', childId)
    .maybeSingle()

  if (materialError) return { status: 'failed', reason: 'material_lookup_failed' }
  if (!material) return { status: 'skipped', reason: 'material_not_found' }
  const child = Array.isArray(material.children) ? material.children[0] : material.children
  if (!child || child.parent_id !== parentId) return { status: 'skipped', reason: 'forbidden' }
  if (child.is_internal_test) return { status: 'skipped', reason: 'internal_test' }

  const { data: binding, error: bindingError } = await admin
    .from('parent_line_bindings')
    .select('line_user_id, is_friend, unfollowed_at, nudge_opt_out')
    .eq('parent_id', parentId)
    .maybeSingle()

  if (bindingError) return { status: 'failed', reason: 'binding_lookup_failed' }
  if (!binding?.line_user_id || binding.is_friend !== true || binding.unfollowed_at || binding.nudge_opt_out) {
    return { status: 'skipped', reason: 'line_not_deliverable' }
  }

  const { data: hwSub, error: hwError } = await admin.rpc('study_desk_get_homework_submission', {
    p_material_id: materialId,
    p_child_id: childId,
  })

  if (hwError) return { status: 'failed', reason: 'homework_lookup_failed' }
  if (!hwSub || !Array.isArray(hwSub.results)) return { status: 'skipped', reason: 'homework_not_found' }

  const hwResults = hwSub.results as SubmissionResultItem[]
  if (!hwResults.length || hwResults.some(item => item.complete === false || item.status === 'unanswered')) {
    return { status: 'skipped', reason: 'partial_homework' }
  }
  const hwCorrect = hwResults.filter((r) => r.status === 'correct').length
  const hwIncorrect = hwResults.filter((r) => r.status === 'incorrect').length
  const hwTotal = hwCorrect + hwIncorrect

  let isFreeWeek1UnlockMode = false
  if (await isFirstMaterialForChild(admin, childId, material.id)) {
    try {
      const { data: hasPaid } = await admin.rpc('service_has_followup_entitlement', { p_child_id: childId })
      isFreeWeek1UnlockMode = hasPaid === false
    } catch {
      isFreeWeek1UnlockMode = false
    }
  }

  const summary = (material.generation_summary && typeof material.generation_summary === 'object')
    ? material.generation_summary as Record<string, unknown>
    : {}
  const materialTitle = typeof summary.title === 'string' && summary.title.trim() ? summary.title.trim() : null
  const siteUrl = (Deno.env.get('PUBLIC_SITE_URL') ?? DEFAULT_SITE_URL).trim() || DEFAULT_SITE_URL

  const flexMessage = buildHomeworkCompletedHookFlexMessage({
    childId,
    materialId,
    childName: child.display_name,
    materialTitle,
    hwCorrect,
    hwTotal,
    isFreeWeek1UnlockMode,
    siteUrl,
  })

  try {
    await sendLinePush({
      accessToken: lineAccessToken,
      to: binding.line_user_id,
      messages: [flexMessage],
    })
    const { error: recordError } = await admin.rpc('worker_record_learning_nudge', {
      p_child_id: childId,
      p_material_id: materialId,
      p_nudge_type: 'day1_parent_hw_completed',
      p_status: 'sent',
      p_metadata: { is_free_week1: isFreeWeek1UnlockMode },
    })
    if (recordError) return { status: 'failed', reason: 'nudge_log_failed' }
    return { status: 'sent' }
  } catch {
    console.error('[AUDIT] line_homework_completed_hook_failed', { materialId })
    return { status: 'failed', reason: 'line_push_failed' }
  }
}
