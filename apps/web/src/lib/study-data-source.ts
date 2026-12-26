import type { DraftAnswers, DraftSelfCheck, MaterialDraft, SaveDraftResult } from '../types/student-material'
import {
  fetchMaterialNavigation,
  saveMaterialNavigation,
  type MaterialNavigationPosition,
} from './material-learning-navigation'
import { recordMaterialLearningEvent } from './material-learning-analytics'
import { materialDownloadFilename, openMaterialDownload } from './materials'
import {
  fetchMaterialDraft,
  fetchStudentSubmission,
  saveMaterialDraft,
  submitStudentMaterial,
  type SubmissionResult,
  type SubmitMaterialResponse,
} from './student-material-api'
import {
  fetchDeskDraft,
  fetchDeskNavigation,
  fetchDeskSubmission,
  openDeskStudentPdf,
  recordDeskEvent,
  saveDeskDraft,
  saveDeskNavigation,
  submitDeskMaterial,
} from './study-desk-api'

export interface StudyDataSource {
  getDraft: (materialId: string) => Promise<{ data: MaterialDraft | null; error: Error | null }>
  saveDraft: (
    materialId: string,
    answers: DraftAnswers,
    selfCheck: DraftSelfCheck,
    clientVersion: number,
  ) => Promise<{ data: SaveDraftResult | null; error: Error | null }>
  getSubmission: (materialId: string) => Promise<SubmissionResult | null>
  submit: (
    materialId: string,
    version: number,
    options?: { requireAllAnswered?: boolean; flaggedQuestionIds?: string[] },
  ) => Promise<SubmitMaterialResponse>
  getNavigation: (materialId: string) => Promise<MaterialNavigationPosition | null>
  saveNavigation: (
    materialId: string,
    chapterId: string,
    questionId: string | null,
    clientVersion: number,
  ) => Promise<{
    saved?: boolean
    success?: boolean
    conflict: boolean
    version: number
    chapter_id?: string
    question_id?: string | null
    updated_at?: string
  }>
  recordEvent: (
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
  ) => Promise<void>
  openStudentPdf: (input: {
    materialId: string
    childName: string
    materialWeek: string
    weekNumber?: number | null
  }) => Promise<void>
}

export function createParentStudyDataSource(): StudyDataSource {
  return {
    getDraft: fetchMaterialDraft,
    saveDraft: saveMaterialDraft,
    getSubmission: fetchStudentSubmission,
    submit: submitStudentMaterial,
    getNavigation: fetchMaterialNavigation,
    saveNavigation: saveMaterialNavigation,
    recordEvent: (materialId, eventName, stageId) => recordMaterialLearningEvent(materialId, eventName, stageId),
    openStudentPdf: ({ materialId, childName, materialWeek, weekNumber }) =>
      openMaterialDownload(
        materialId,
        'student',
        materialDownloadFilename(childName, materialWeek, 'student', weekNumber),
      ),
  }
}

export function createDeskStudyDataSource(
  token: string,
  initial?: {
    draft?: MaterialDraft | null
    submission?: SubmissionResult | null
    navigation?: MaterialNavigationPosition | null
  },
): StudyDataSource {
  let cachedDraft = initial?.draft ?? undefined
  let cachedSubmission = initial?.submission
  let cachedNavigation = initial?.navigation

  return {
    getDraft: async (materialId) => {
      if (cachedDraft !== undefined) {
        const d = cachedDraft ?? { answers: {}, self_check: [], version: 0, updated_at: null }
        cachedDraft = undefined
        return { data: d, error: null }
      }
      try {
        const draft = await fetchDeskDraft(token, materialId)
        return { data: draft, error: null }
      } catch (err) {
        return { data: null, error: err instanceof Error ? err : new Error(String(err)) }
      }
    },
    saveDraft: async (materialId, answers, selfCheck, clientVersion) => {
      try {
        const data = await saveDeskDraft(token, materialId, answers, selfCheck, clientVersion)
        return { data, error: null }
      } catch (err) {
        return { data: null, error: err instanceof Error ? err : new Error(String(err)) }
      }
    },
    getSubmission: async (materialId) => {
      if (cachedSubmission !== undefined) {
        const s = cachedSubmission
        cachedSubmission = undefined
        return s
      }
      return fetchDeskSubmission(token, materialId)
    },
    submit: (materialId, version) => submitDeskMaterial(token, materialId, version),
    getNavigation: async (materialId) => {
      if (cachedNavigation !== undefined) {
        const n = cachedNavigation
        cachedNavigation = undefined
        return n
      }
      return fetchDeskNavigation(token, materialId)
    },
    saveNavigation: (materialId, chapterId, questionId, clientVersion) =>
      saveDeskNavigation(token, materialId, chapterId, questionId, clientVersion),
    recordEvent: (materialId, eventName, stageId) => recordDeskEvent(token, materialId, eventName, stageId),
    openStudentPdf: ({ materialId }) => openDeskStudentPdf(token, materialId),
  }
}
