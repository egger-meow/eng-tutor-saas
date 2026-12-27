import { getSupabaseClient } from './supabase'
import type {
  StudentMaterialProjection,
  MaterialDraft,
  SaveDraftResult,
  DraftAnswers,
  DraftSelfCheck,
} from '../types/student-material'

export type SubmissionResultItem = {
  question_id: string
  status: 'correct' | 'incorrect' | 'unanswered' | 'open_review'
  correct_answer: string | null
  explanation_zh?: string | null
  likely_misconception_zh?: string | null
}

export type SubmissionResult = {
  submitted_at: string
  next_requested?: boolean
  can_request_next?: boolean
  next_request_status?: 'pending' | 'claimed' | 'completed' | 'failed' | 'canceled' | null
  answers: DraftAnswers
  self_check: DraftSelfCheck
  results: SubmissionResultItem[]
  flagged_question_ids?: string[]
  submitted_via?: 'parent' | 'study_desk'
  reveal_results?: boolean
}

export type HomeworkSubmissionResult = {
  submitted_at: string
  answers: DraftAnswers
  results: SubmissionResultItem[]
  submitted_via?: 'parent' | 'study_desk'
  reveal_results?: boolean
}

export async function fetchStudentSubmission(materialId: string): Promise<SubmissionResult | null> {
  const { data, error } = await getSupabaseClient().rpc('get_student_material_submission', { p_material_id: materialId })
  if (error) throw error
  return data as SubmissionResult | null
}

export async function fetchStudentHomeworkSubmission(materialId: string): Promise<HomeworkSubmissionResult | null> {
  const { data, error } = await getSupabaseClient().rpc('get_student_homework_submission', { p_material_id: materialId })
  if (error) return null
  return data as HomeworkSubmissionResult | null
}

export async function submitStudentHomework(materialId: string, answers: DraftAnswers): Promise<HomeworkSubmissionResult> {
  const { data, error } = await getSupabaseClient().rpc('submit_student_homework', {
    p_material_id: materialId,
    p_answers: answers,
  })
  if (error) throw error
  return data as HomeworkSubmissionResult
}

export async function notifyLineCompletionReport(materialId: string): Promise<void> {
  try {
    const client = getSupabaseClient()
    await client.functions.invoke('line-completion-report', {
      body: { materialId },
    })
  } catch {
    // Non-blocking notification; submission record is already saved.
  }
}

export type SubmitMaterialResponse =
  | SubmissionResult
  | { conflict: true; version: number }
  | { incomplete: true; missing_question_ids: string[] }

export async function submitStudentMaterial(
  materialId: string,
  version: number,
  options?: { requireAllAnswered?: boolean; flaggedQuestionIds?: string[] },
): Promise<SubmitMaterialResponse> {
  const { data, error } = await getSupabaseClient().rpc('submit_student_material', {
    p_material_id: materialId,
    p_client_version: version,
    p_require_all_answered: options?.requireAllAnswered ?? false,
    p_flagged_question_ids: options?.flaggedQuestionIds ?? [],
  })
  if (error) throw error
  const result = data as SubmitMaterialResponse
  if (!('conflict' in result) && !('incomplete' in result)) {
    void notifyLineCompletionReport(materialId)
  }
  return result
}

export async function saveStudentParentFeedback(materialId: string, input: {
  difficulty: number; completionRate: number; weakArea: string | null; comments: string;
  mistakesText?: string; childComments?: string
}): Promise<void> {
  const { error } = await getSupabaseClient().rpc('save_student_parent_feedback', {
    p_material_id: materialId, p_difficulty: input.difficulty, p_completion_rate: input.completionRate,
    p_weak_area: input.weakArea, p_mistakes_text: input.mistakesText ?? '', p_child_comments: input.childComments ?? '', p_parent_comments: input.comments,
  })
  if (error) throw error
}

export type ChildMaterialReflection = {
  material_id: string
  difficulty_feel: 'easy' | 'just_right' | 'hard' | null
  next_topic_wish: 'keep_interest' | 'try_new' | 'exam_sprint' | 'custom' | null
  custom_topic_note: string | null
  source: 'child_desk' | 'parent_device'
  updated_at: string
}

export async function fetchChildMaterialReflection(materialId: string): Promise<ChildMaterialReflection | null> {
  const { data, error } = await getSupabaseClient()
    .from('child_material_reflections')
    .select('material_id, difficulty_feel, next_topic_wish, custom_topic_note, source, updated_at')
    .eq('material_id', materialId)
    .maybeSingle()
  if (error) return null
  return (data as ChildMaterialReflection | null) ?? null
}

export async function saveChildMaterialReflection(
  materialId: string,
  input: {
    difficultyFeel?: 'easy' | 'just_right' | 'hard' | null
    nextTopicWish?: 'keep_interest' | 'try_new' | 'exam_sprint' | 'custom' | null
    customTopicNote?: string | null
  },
): Promise<ChildMaterialReflection> {
  const { data, error } = await getSupabaseClient().rpc('save_child_material_reflection', {
    p_material_id: materialId,
    p_difficulty_feel: input.difficultyFeel ?? null,
    p_next_topic_wish: input.nextTopicWish ?? null,
    p_custom_topic_note: input.customTopicNote ?? null,
  })
  if (error) throw error
  return data as ChildMaterialReflection
}

export async function requestNextAfterSubmission(materialId: string): Promise<{
  requested: boolean; alreadyRequested?: boolean; reason?: string; used?: number; limit?: number
}> {
  const { data, error } = await getSupabaseClient().rpc('request_next_after_student_submission', { p_material_id: materialId })
  if (error) throw error
  return data as { requested: boolean; alreadyRequested?: boolean; reason?: string; used?: number; limit?: number }
}

export async function fetchStudentHomeworkDraft(
  materialId: string,
): Promise<{ answers: DraftAnswers; updated_at: string | null } | null> {
  const { data, error } = await getSupabaseClient().rpc('get_student_homework_draft', {
    p_material_id: materialId,
  })
  if (error) throw error
  return (data as { answers: DraftAnswers; updated_at: string | null } | null) ?? null
}

export async function saveStudentHomeworkDraft(
  materialId: string,
  answers: DraftAnswers,
): Promise<{ answers: DraftAnswers; updated_at: string | null }> {
  const { data, error } = await getSupabaseClient().rpc('save_student_homework_draft', {
    p_material_id: materialId,
    p_answers: answers,
  })
  if (error) throw error
  return data as { answers: DraftAnswers; updated_at: string | null }
}

export async function autoRequestWeek2AfterSubscription(
  childId: string,
): Promise<{ auto_requested: boolean; reason?: string; job_id?: string }> {
  const { data, error } = await getSupabaseClient().rpc('auto_request_week2_after_subscription', {
    p_child_id: childId,
  })
  if (error) throw error
  return (data as { auto_requested: boolean; reason?: string; job_id?: string }) ?? { auto_requested: false }
}

export async function canOpenParentAnswer(materialId: string): Promise<boolean> {
  const { data, error } = await getSupabaseClient().rpc('can_open_parent_answer', { p_material_id: materialId })
  if (error) throw error
  if (typeof data !== 'boolean') throw new Error('Invalid answer access response')
  return data
}

export async function fetchStudentMaterialProjection(
  materialId: string,
): Promise<{ data: StudentMaterialProjection | null; error: Error | null }> {
  try {
    const { data, error } = await getSupabaseClient()
      .rpc('get_student_material_projection', { p_material_id: materialId })
      .maybeSingle()

    if (error) {
      return { data: null, error: new Error(error.message) }
    }
    if (!data) {
      return { data: null, error: null }
    }

    return { data: data as StudentMaterialProjection, error: null }
  } catch (err) {
    return { data: null, error: err instanceof Error ? err : new Error(String(err)) }
  }
}

export async function fetchMaterialDraft(
  materialId: string,
): Promise<{ data: MaterialDraft | null; error: Error | null }> {
  try {
    const { data, error } = await getSupabaseClient()
      .rpc('get_material_draft', { p_material_id: materialId })
      .maybeSingle()

    if (error) {
      return { data: null, error: new Error(error.message) }
    }
    if (!data) {
      return {
        data: {
          answers: {},
          self_check: [],
          version: 0,
          updated_at: null,
        },
        error: null,
      }
    }

    const row = data as {
      answers: unknown
      self_check: unknown
      version: number
      updated_at: string | null
    }

    return {
      data: {
        answers: (row.answers && typeof row.answers === 'object' ? row.answers : {}) as DraftAnswers,
        self_check: (Array.isArray(row.self_check) ? row.self_check : []) as DraftSelfCheck,
        version: row.version ?? 0,
        updated_at: row.updated_at,
      },
      error: null,
    }
  } catch (err) {
    return { data: null, error: err instanceof Error ? err : new Error(String(err)) }
  }
}

export async function saveMaterialDraft(
  materialId: string,
  answers: DraftAnswers,
  selfCheck: DraftSelfCheck,
  clientVersion: number,
): Promise<{ data: SaveDraftResult | null; error: Error | null }> {
  try {
    const { data, error } = await getSupabaseClient()
      .rpc('save_material_draft', {
        p_material_id: materialId,
        p_answers: answers,
        p_self_check: selfCheck,
        p_client_version: clientVersion,
      })

    if (error) {
      return { data: null, error: new Error(error.message) }
    }

    const row = data as {
      success: boolean
      version: number
      updated_at: string
      conflict: boolean
      answers: unknown
      self_check: unknown
    }

    return {
      data: {
        saved: row.success,
        version: row.version,
        updated_at: row.updated_at,
        conflict: row.conflict,
        server_answers: (row.answers && typeof row.answers === 'object'
          ? row.answers
          : null) as DraftAnswers | null,
        server_self_check: (Array.isArray(row.self_check)
          ? row.self_check
          : null) as DraftSelfCheck | null,
      },
      error: null,
    }
  } catch (err) {
    return { data: null, error: err instanceof Error ? err : new Error(String(err)) }
  }
}

export async function createStudentPdfSignedUrl(pdfPath: string): Promise<string | null> {
  try {
    const storageClient = getSupabaseClient().storage
    if (!storageClient?.from || !pdfPath) return null
    const { data, error } = await storageClient
      .from('weekly-materials')
      .createSignedUrl(pdfPath, 1800)
    if (error || !data?.signedUrl) return null
    return data.signedUrl
  } catch {
    return null
  }
}
