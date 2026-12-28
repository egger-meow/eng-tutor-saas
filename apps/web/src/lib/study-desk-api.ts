import { getSupabaseClient } from './supabase'
import type {
  DraftAnswers,
  DraftSelfCheck,
  MaterialDraft,
  SaveDraftResult,
  StudentMaterialProjection,
} from '../types/student-material'
import type { MaterialNavigationPosition } from './material-learning-navigation'
import type {
  ChildMaterialReflection,
  HomeworkSubmissionResult,
  SubmissionResult,
  SubmitMaterialResponse,
} from './student-material-api'

export const STUDY_DESK_TOKEN_KEY = 'paperbond:study-desk-token'
export const STUDY_DESK_SHARED_TOKEN_KEY = 'paperbond:study-desk-shared-token'
export const STUDY_DESK_SHARED_MODE_KEY = 'paperbond:study-desk-shared-mode'

export type StudyDeskMaterialSummary = {
  material_id: string
  week_number: number
  title: string
  material_week: string
  created_at: string
  release_at: string
  has_student_pdf: boolean
  draft_answered_count: number
  total_question_count: number
  draft_updated_at: string | null
  submitted_at: string | null
  submitted_via: 'parent' | 'study_desk' | null
  flagged_count: number
  homework_submitted_at?: string | null
  homework_question_count?: number
  homework_answered_count?: number
}

export type StudyDeskOverviewResponse = {
  child: {
    displayName: string
    grade: number
    revealResults: boolean
  }
  materials: StudyDeskMaterialSummary[]
}

export type StudyDeskMaterialResponse = {
  child: {
    displayName: string
    grade: number
    revealResults: boolean
  }
  projection: StudentMaterialProjection & { has_student_pdf?: boolean }
  draft: MaterialDraft | null
  homeworkDraft?: { answers: DraftAnswers; updated_at: string | null } | null
  submission: SubmissionResult | null
  homeworkSubmission?: HomeworkSubmissionResult | null
  navigation: MaterialNavigationPosition | null
  reflection?: ChildMaterialReflection | null
}

export type StudyDeskLinkStatus = {
  enabled: boolean
  createdAt: string | null
  lastUsedAt: string | null
  expiresAt?: string | null
  revealResults: boolean
  url?: string
  rawToken?: string
}

export class StudyDeskLinkInvalidError extends Error {
  constructor(message = 'STUDY_DESK_LINK_INVALID') {
    super(message)
    this.name = 'StudyDeskLinkInvalidError'
  }
}

export function isSharedDeviceDeskMode(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.sessionStorage.getItem(STUDY_DESK_SHARED_MODE_KEY) === '1'
  } catch {
    return false
  }
}

export function exitSharedDeviceDeskMode(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(STUDY_DESK_SHARED_TOKEN_KEY)
    window.sessionStorage.removeItem(STUDY_DESK_SHARED_MODE_KEY)
  } catch {
    // ignore
  }
}

export function captureStudyDeskToken(): string | null {
  if (typeof window === 'undefined') return null
  const url = new URL(window.location.href)
  const queryToken = url.searchParams.get('t')?.trim()
  const isShared = url.searchParams.get('mode') === 'shared_device'
  if (queryToken) {
    if (isShared) {
      try {
        window.sessionStorage.setItem(STUDY_DESK_SHARED_MODE_KEY, '1')
        window.sessionStorage.setItem(STUDY_DESK_SHARED_TOKEN_KEY, queryToken)
      } catch {
        // Fall through
      }
      url.searchParams.delete('mode')
    } else {
      try {
        window.localStorage.setItem(STUDY_DESK_TOKEN_KEY, queryToken)
      } catch {
        // Fall through; token still usable in-memory for this page load
      }
    }
    url.searchParams.delete('t')
    const cleaned = `${url.pathname}${url.search}${url.hash}`
    window.history.replaceState({}, '', cleaned)
    return queryToken
  }
  try {
    if (window.sessionStorage.getItem(STUDY_DESK_SHARED_MODE_KEY) === '1') {
      const shared = window.sessionStorage.getItem(STUDY_DESK_SHARED_TOKEN_KEY)
      if (shared) return shared
    }
    return window.localStorage.getItem(STUDY_DESK_TOKEN_KEY)
  } catch {
    return null
  }
}

export function clearStudyDeskToken(): void {
  if (typeof window === 'undefined') return
  exitSharedDeviceDeskMode()
  try {
    window.localStorage.removeItem(STUDY_DESK_TOKEN_KEY)
  } catch {
    // ignore
  }
}

function getStudyDeskEndpoint(): { url: string; anonKey: string } {
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || ''
  const anonKey = ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined)?.trim() || ''
  return {
    url: `${supabaseUrl.replace(/\/+$/u, '')}/functions/v1/study-desk`,
    anonKey,
  }
}

async function callStudyDesk<T>(token: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const { url, anonKey } = getStudyDeskEndpoint()
  const response = await fetch(url, {
    signal,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: anonKey,
      'x-study-desk-token': token,
    },
    body: JSON.stringify(body),
  })

  const payload = await response.json().catch(() => ({})) as Record<string, unknown>
  if (response.status === 401 || payload.error === 'STUDY_DESK_LINK_INVALID') {
    throw new StudyDeskLinkInvalidError()
  }
  if (!response.ok) {
    const errCode = typeof payload.error === 'string' ? payload.error : `study_desk_http_${response.status}`
    throw new Error(errCode)
  }
  return payload as T
}

export type ReviewAnalysis = { questionId: string; focus: string; quote: string; text: string; practice?: string }
export type ReviewCard = { analyses?: ReviewAnalysis[]; text?: string; pending?: boolean; source?: string; focus?: string; questionId?: string }
export async function fetchSubmissionReview(materialId: string, token: string | undefined, signal: AbortSignal): Promise<ReviewCard> {
  if (token) return callStudyDesk(token, { action: 'review', materialId }, signal)
  const { data, error } = await getSupabaseClient().rpc('read_submission_review', { p_material_id: materialId }).abortSignal(signal)
  if (error) throw error
  return data ?? {}
}

export async function fetchDeskOverview(token: string): Promise<StudyDeskOverviewResponse> {
  return callStudyDesk<StudyDeskOverviewResponse>(token, { action: 'overview' })
}

export async function fetchDeskMaterial(token: string, materialId: string): Promise<StudyDeskMaterialResponse> {
  return callStudyDesk<StudyDeskMaterialResponse>(token, { action: 'material', materialId })
}

export async function fetchDeskDraft(token: string, materialId: string): Promise<MaterialDraft> {
  const data = await fetchDeskMaterial(token, materialId)
  return data.draft ?? { answers: {}, self_check: [], version: 0, updated_at: null }
}

export async function saveDeskDraft(
  token: string,
  materialId: string,
  answers: DraftAnswers,
  selfCheck: DraftSelfCheck,
  clientVersion: number,
): Promise<SaveDraftResult> {
  const res = await callStudyDesk<{
    result: {
      success: boolean
      version: number
      updated_at: string
      conflict: boolean
      answers?: DraftAnswers
      self_check?: DraftSelfCheck
    }
  }>(token, {
    action: 'save-draft',
    materialId,
    answers,
    selfCheck,
    clientVersion,
  })
  return {
    saved: res.result.success,
    version: res.result.version,
    updated_at: res.result.updated_at,
    conflict: res.result.conflict,
    server_answers: res.result.answers ?? null,
    server_self_check: res.result.self_check ?? null,
  }
}

export async function submitDeskMaterial(
  token: string,
  materialId: string,
  clientVersion: number,
): Promise<SubmitMaterialResponse> {
  const { url, anonKey } = getStudyDeskEndpoint()
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: anonKey,
      'x-study-desk-token': token,
    },
    body: JSON.stringify({
      action: 'submit',
      materialId,
      clientVersion,
    }),
  })
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>
  if (response.status === 401 || payload.error === 'STUDY_DESK_LINK_INVALID') {
    throw new StudyDeskLinkInvalidError()
  }
  if (response.status === 409 && payload.conflict) {
    return { conflict: true, version: Number(payload.version ?? 0) }
  }
  if (response.status === 400 && payload.error === 'INCOMPLETE_ANSWERS') {
    return {
      incomplete: true,
      missing_question_ids: Array.isArray(payload.missingQuestionIds)
        ? (payload.missingQuestionIds as string[])
        : [],
    }
  }
  if (!response.ok) {
    throw new Error(typeof payload.error === 'string' ? payload.error : 'submit_failed')
  }
  return payload.submission as SubmissionResult
}

export async function fetchDeskSubmission(token: string, materialId: string): Promise<SubmissionResult | null> {
  const data = await fetchDeskMaterial(token, materialId)
  return data.submission
}

export async function fetchDeskHomeworkSubmission(token: string, materialId: string): Promise<HomeworkSubmissionResult | null> {
  const data = await fetchDeskMaterial(token, materialId)
  return data.homeworkSubmission ?? null
}

export async function fetchDeskHomeworkDraft(
  token: string,
  materialId: string,
): Promise<{ answers: DraftAnswers; updated_at: string | null } | null> {
  const data = await fetchDeskMaterial(token, materialId)
  return data.homeworkDraft ?? null
}

export async function saveDeskHomeworkDraft(
  token: string,
  materialId: string,
  answers: DraftAnswers,
): Promise<{ answers: DraftAnswers; updated_at: string | null }> {
  const res = await callStudyDesk<{ homeworkDraft: { answers: DraftAnswers; updated_at: string | null } }>(token, {
    action: 'save-homework-draft',
    materialId,
    answers,
  })
  return res.homeworkDraft
}

export async function submitDeskHomework(
  token: string,
  materialId: string,
  answers: DraftAnswers,
): Promise<HomeworkSubmissionResult> {
  const res = await callStudyDesk<{ homeworkSubmission: HomeworkSubmissionResult }>(token, {
    action: 'submit-homework',
    materialId,
    answers,
  })
  return res.homeworkSubmission
}

export async function fetchDeskNavigation(token: string, materialId: string): Promise<MaterialNavigationPosition | null> {
  const data = await fetchDeskMaterial(token, materialId)
  return data.navigation
}

export async function saveDeskNavigation(
  token: string,
  materialId: string,
  chapterId: string,
  questionId: string | null,
  clientVersion: number,
) {
  const res = await callStudyDesk<{
    result: {
      success: boolean
      conflict: boolean
      version: number
      chapter_id?: string
      question_id?: string | null
    }
  }>(token, {
    action: 'save-position',
    materialId,
    chapterId,
    questionId,
    clientVersion,
  })
  return res.result
}

export async function saveDeskReflection(
  token: string,
  materialId: string,
  input: {
    difficultyFeel?: 'easy' | 'just_right' | 'hard' | null
    nextTopicWish?: 'keep_interest' | 'try_new' | 'exam_sprint' | 'custom' | null
    customTopicNote?: string | null
  },
): Promise<ChildMaterialReflection> {
  const res = await callStudyDesk<{ reflection: ChildMaterialReflection }>(token, {
    action: 'save-reflection',
    materialId,
    difficultyFeel: input.difficultyFeel ?? null,
    nextTopicWish: input.nextTopicWish ?? null,
    customTopicNote: input.customTopicNote ?? null,
  })
  return res.reflection
}

export async function recordDeskEvent(
  token: string,
  materialId: string,
  eventName:
    | 'material_opened'
    | 'answer_started'
    | 'save_failed'
    | 'student_downloaded'
    | 'desk_opened'
    | 'first_question_answered'
    | 'stage_completed'
    | 'next_day_returned',
  stageId?: string,
): Promise<void> {
  try {
    await callStudyDesk(token, {
      action: 'record-event',
      materialId,
      eventName,
      ...(stageId ? { stageId } : {}),
    })
  } catch {
    // Non-blocking analytics
  }
}

export async function openDeskStudentPdf(token: string, materialId: string): Promise<void> {
  const res = await callStudyDesk<{ url: string }>(token, {
    action: 'student-pdf',
    materialId,
  })
  void recordDeskEvent(token, materialId, 'student_downloaded')
  window.open(res.url, '_blank', 'noopener,noreferrer')
}

// ============================================================================
// Parent-authenticated Study Desk management API
// ============================================================================

export async function getStudyDeskLinkStatus(childId: string): Promise<StudyDeskLinkStatus> {
  const { data, error } = await getSupabaseClient().functions.invoke('study-desk-link', {
    body: { action: 'status', childId },
  })
  if (error) throw error
  return data as StudyDeskLinkStatus
}

export async function createOrRotateStudyDeskLink(
  childId: string,
  mode: 'create' | 'create_shared_device' | 'rotate',
): Promise<StudyDeskLinkStatus> {
  const { data, error } = await getSupabaseClient().functions.invoke('study-desk-link', {
    body: { action: mode, childId },
  })
  if (error) throw error
  return data as StudyDeskLinkStatus
}

export async function revokeStudyDeskLink(childId: string): Promise<StudyDeskLinkStatus> {
  const { data, error } = await getSupabaseClient().functions.invoke('study-desk-link', {
    body: { action: 'revoke', childId },
  })
  if (error) throw error
  return data as StudyDeskLinkStatus
}

export async function setChildStudyDeskReveal(childId: string, reveal: boolean): Promise<{ child_id: string; study_desk_reveal_results: boolean }> {
  const { data, error } = await getSupabaseClient().rpc('set_child_study_desk_reveal', {
    p_child_id: childId,
    p_reveal: reveal,
  })
  if (error) throw error
  return data as { child_id: string; study_desk_reveal_results: boolean }
}
