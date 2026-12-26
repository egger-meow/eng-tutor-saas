import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  DEFAULT_SITE_URL,
  buildCompletionReportFlexMessage,
  getOptionalLineAccessToken,
  sendLinePush,
} from './line.ts'

type SubmissionResultItem = {
  status?: string
}

export type CompletionReportSendResult =
  | { status: 'sent' }
  | { status: 'skipped'; reason: string }
  | { status: 'failed'; reason: string }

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
    .select('line_user_id, is_friend, unfollowed_at')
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
  try {
    const { data: refl } = await admin
      .from('child_material_reflections')
      .select('difficulty_feel')
      .eq('material_id', material.id)
      .maybeSingle()
    if (refl?.difficulty_feel === 'easy' || refl?.difficulty_feel === 'just_right' || refl?.difficulty_feel === 'hard') {
      difficultyFeel = refl.difficulty_feel
    }
  } catch {
    // Non-blocking enrichment
  }

  const siteUrl = (Deno.env.get('PUBLIC_SITE_URL') ?? DEFAULT_SITE_URL).trim() || DEFAULT_SITE_URL
  const flexMessage = buildCompletionReportFlexMessage({
    materialId: material.id,
    childName: child.display_name,
    materialTitle,
    objectiveCorrect,
    objectiveIncorrect,
    unanswered,
    openReview,
    learningFocus,
    parentConversationStarterZh,
    submittedVia,
    flaggedCount,
    difficultyFeel,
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
