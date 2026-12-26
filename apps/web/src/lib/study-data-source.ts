import type { DraftAnswers, DraftSelfCheck, MaterialDraft, SaveDraftResult } from '../types/student-material'
import {
  fetchMaterialNavigation,
  saveMaterialNavigation,
  type MaterialNavigationPosition,
} from './material-learning-navigation'
import { recordMaterialLearningEvent } from './material-learning-analytics'
import { materialDownloadFilename, openMaterialDownload } from './materials'
import {
  fetchChildMaterialReflection,
  fetchMaterialDraft,
  fetchStudentHomeworkDraft,
  fetchStudentHomeworkSubmission,
  fetchStudentSubmission,
  saveChildMaterialReflection,
  saveMaterialDraft,
  saveStudentHomeworkDraft,
  submitStudentHomework,
  submitStudentMaterial,
  type ChildMaterialReflection,
  type HomeworkSubmissionResult,
  type SubmissionResult,
  type SubmitMaterialResponse,
} from './student-material-api'
import {
  fetchDeskDraft,
  fetchDeskHomeworkDraft,
  fetchDeskHomeworkSubmission,
  fetchDeskNavigation,
  fetchDeskSubmission,
  openDeskStudentPdf,
  recordDeskEvent,
  saveDeskDraft,
  saveDeskHomeworkDraft,
  saveDeskNavigation,
  saveDeskReflection,
  submitDeskHomework,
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
  getHomeworkDraft?: (materialId: string) => Promise<{ answers: DraftAnswers; updated_at: string | null } | null>
  saveHomeworkDraft?: (materialId: string, answers: DraftAnswers) => Promise<{ answers: DraftAnswers; updated_at: string | null }>
  getHomeworkSubmission?: (materialId: string) => Promise<HomeworkSubmissionResult | null>
  submitHomework?: (materialId: string, answers: DraftAnswers) => Promise<HomeworkSubmissionResult>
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
  getReflection?: (materialId: string) => Promise<ChildMaterialReflection | null>
  saveReflection?: (
    materialId: string,
    input: {
      difficultyFeel?: 'easy' | 'just_right' | 'hard' | null
      nextTopicWish?: 'keep_interest' | 'try_new' | 'exam_sprint' | 'custom' | null
      customTopicNote?: string | null
    },
  ) => Promise<ChildMaterialReflection>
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
    getHomeworkDraft: fetchStudentHomeworkDraft,
    saveHomeworkDraft: saveStudentHomeworkDraft,
    getHomeworkSubmission: fetchStudentHomeworkSubmission,
    submitHomework: submitStudentHomework,
    submit: submitStudentMaterial,
    getNavigation: fetchMaterialNavigation,
    saveNavigation: saveMaterialNavigation,
    recordEvent: (materialId, eventName, stageId) => recordMaterialLearningEvent(materialId, eventName, stageId),
    getReflection: fetchChildMaterialReflection,
    saveReflection: saveChildMaterialReflection,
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
    homeworkDraft?: { answers: DraftAnswers; updated_at: string | null } | null
    submission?: SubmissionResult | null
    homeworkSubmission?: HomeworkSubmissionResult | null
    navigation?: MaterialNavigationPosition | null
    reflection?: ChildMaterialReflection | null
  },
): StudyDataSource {
  let cachedDraft = initial?.draft ?? undefined
  let cachedHwDraft = initial?.homeworkDraft
  let cachedSubmission = initial?.submission
  let cachedHwSubmission = initial?.homeworkSubmission
  let cachedNavigation = initial?.navigation
  let cachedReflection = initial?.reflection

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
    getHomeworkDraft: async (materialId) => {
      if (cachedHwDraft !== undefined) {
        const hd = cachedHwDraft
        cachedHwDraft = undefined
        return hd
      }
      return fetchDeskHomeworkDraft(token, materialId)
    },
    saveHomeworkDraft: (materialId, answers) => saveDeskHomeworkDraft(token, materialId, answers),
    getHomeworkSubmission: async (materialId) => {
      if (cachedHwSubmission !== undefined) {
        const h = cachedHwSubmission
        cachedHwSubmission = undefined
        return h
      }
      return fetchDeskHomeworkSubmission(token, materialId)
    },
    submitHomework: (materialId, answers) => submitDeskHomework(token, materialId, answers),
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
    getReflection: async () => {
      if (cachedReflection !== undefined) {
        const r = cachedReflection
        cachedReflection = undefined
        return r
      }
      return null
    },
    saveReflection: (materialId, input) => saveDeskReflection(token, materialId, input),
    openStudentPdf: ({ materialId }) => openDeskStudentPdf(token, materialId),
  }
}
