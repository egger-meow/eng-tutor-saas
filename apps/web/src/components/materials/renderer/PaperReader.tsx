import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { lineOaConfig } from '../../../lib/config'
import { handleInternalLink } from '../../../app/use-route'
import { getSupabaseClient } from '../../../lib/supabase'
import { StudentLessonRenderer } from './StudentLessonRenderer'
import { WordLookupContext } from './WordLookupContext'
import type { WordLookupAuthMode } from '../../../lib/word-lookup'
import { Reveal } from '../../layout/Disclosure'
import { FeedbackChoice, MissingFeedbackHint, type MissingFeedbackField } from '../../feedback/FeedbackForm'
import { Week2UnlockBlueprintCard } from '../../dashboard/Week2UnlockBlueprintCard'
import { MaterialNextStepPanel } from './MaterialNextStepPanel'
import { NextPacketWishCard } from './NextPacketWishCard'
import { ChildToParentQuizCard, readChildToParentQuiz } from './ChildToParentQuizCard'
import { SerialEpisodeBanner, SerialEpisodeChoiceCard } from './SerialEpisodeCard'
import { readSerialEpisode } from '../../../lib/serial-mode'
import { LearningStartPanel } from './LearningStartPanel'
import { LearningSessionNav } from './LearningSessionNav'
import { ChapterQuickNav } from './ChapterQuickNav'
import { useMaterialLearningNavigation } from '../../../hooks/use-material-learning-navigation'
import { buildMaterialSessionPlan, countAnsweredQuestions, getCurrentStep, isStepCompleted, uniqueQuestions } from '../../../lib/material-session-plan'
import { StageStepperBar } from './StageStepperBar'
import { summarizeSubmission } from '../../../lib/submission-summary'
import { SubmissionSummaryStats } from './SubmissionSummaryStats'
import { SubmissionReview } from './SubmissionReview'
import { ItemReviewContext, useSubmissionReview } from './use-submission-review'
import type { ResultFilterMode } from './SubmissionResultsContext'
import type { StudentMaterialProjection } from '../../../types/student-material'
import { saveStudentParentFeedback, requestNextAfterSubmission, type ChildMaterialReflection, type HomeworkSubmissionResult, type SubmissionResult } from '../../../lib/student-material-api'
import { HomeworkReviewPanel } from './HomeworkReviewPanel'
import { createParentStudyDataSource, type StudyDataSource } from '../../../lib/study-data-source'
import { analyzeSubmissionQuality, isOptionalExtensionStage, type SubmissionQualityReport } from '../../../lib/submission-quality'
import { useMaterialDraft } from '../../../hooks/use-material-draft'
import { isLineInAppBrowser } from '../../../lib/social-auth'

export interface PaperReaderProps {
  projection: StudentMaterialProjection
  studyNote?: ReactNode
  studentPdfUrl?: string | null
  onSwitchToPdf?: () => void
  progressOnly?: boolean
  mode?: 'parent' | 'desk'
  deskToken?: string
  dataSource?: StudyDataSource
  revealResults?: boolean
  onBackToDesk?: () => void
}

export function PaperReader({
  projection,
  studyNote,
  onSwitchToPdf,
  progressOnly = false,
  mode = 'parent',
  deskToken,
  dataSource: injectedDataSource,
  revealResults = true,
  onBackToDesk,
}: PaperReaderProps) {
  const defaultDataSource = useMemo(() => createParentStudyDataSource(), [])
  const dataSource = useMemo<StudyDataSource>(() => {
    const source = injectedDataSource ?? defaultDataSource
    if (!progressOnly) return source
    // Parent progress never records student events or moves the child's cursor.
    return {
      getDraft: source.getDraft,
      getSubmission: source.getSubmission,
      getHomeworkDraft: source.getHomeworkDraft,
      getHomeworkSubmission: source.getHomeworkSubmission,
      getReflection: source.getReflection,
      openStudentPdf: source.openStudentPdf,
      getNavigation: async () => null,
      saveNavigation: async () => ({ conflict: false, version: 0 }),
      recordEvent: async () => {},
      saveDraft: async () => { throw new Error('Read-only progress') },
      submit: (id, version, options) => {
        if (options?.requireAllAnswered !== false) throw new Error('Read-only progress')
        return source.submit(id, version, options)
      },
    }
  }, [progressOnly, injectedDataSource, defaultDataSource])
  const isDeskMode = mode === 'desk'
  const wordLookupAuth = useMemo<WordLookupAuthMode>(
    () => (isDeskMode && deskToken ? { mode: 'desk', token: deskToken } : { mode: 'parent' }),
    [isDeskMode, deskToken],
  )

  const {
    answers,
    selfCheck,
    status,
    lastSavedAt,
    hasConflict,
    navigationBlocked,
    isInitialLoading,
    version,
    updateAnswer,
    toggleSelfCheck,
    retrySave,
    resolveConflict,
  } = useMaterialDraft({ materialId: projection.material_id, dataSource })

  const [activeChapter, setActiveChapter] = useState<string>('opening')
  const [submission, setSubmission] = useState<SubmissionResult | null>(null)
  const [homeworkSubmission, setHomeworkSubmission] = useState<HomeworkSubmissionResult | null>(null)
  const [hwDraftAnswers, setHwDraftAnswers] = useState<Record<string, string>>({})
  const hwDraftAnswersRef = useRef<Record<string, string>>({})
  const hwSaveQueue = useRef(Promise.resolve())
  const hwSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [hwDraftSaveStatus, setHwDraftSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [hwBusy, setHwBusy] = useState(false)
  const [hwError, setHwError] = useState('')
  const [submissionLoading, setSubmissionLoading] = useState(true)
  const [submissionFailed, setSubmissionFailed] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const feedbackTrigger = useRef<HTMLButtonElement>(null)
  const completionPanel = useRef<HTMLElement>(null)
  const justSubmitted = useRef(false)
  const submitted = Boolean(submission)
  useEffect(() => {
    if (!submitted || submissionLoading || isInitialLoading) return
    if (window.location.hash === '#stage-3') return
    if (!justSubmitted.current && window.location.hash !== '#results') return
    justSubmitted.current = false
    completionPanel.current?.focus({ preventScroll: true })
    completionPanel.current?.scrollIntoView({ block: 'start' })
  }, [submitted, submissionLoading, isInitialLoading])

  const readerToolbar = useRef<HTMLElement>(null)
  const [feedbackActivated, setFeedbackActivated] = useState(false)
  const [feedbackChoice, setFeedbackChoice] = useState<'ask' | 'form' | 'skip' | 'closed' | 'saved'>('ask')
  const [requestMessage, setRequestMessage] = useState('')
  const [downloadBusy, setDownloadBusy] = useState(false)
  const [downloadMessage, setDownloadMessage] = useState('')
  const [difficulty, setDifficulty] = useState(3)
  const [reportedCompletion, setReportedCompletion] = useState<number | null>(null)
  const [weakArea, setWeakArea] = useState('')
  const [comments, setComments] = useState('')
  const [feedbackLoading, setFeedbackLoading] = useState(false)
  const [feedbackReady, setFeedbackReady] = useState(false)
  const [childReflection, setChildReflection] = useState<ChildMaterialReflection | null>(null)
  const [feedbackDetails, setFeedbackDetails] = useState({ mistakesText: '', childComments: '' })
  const [linePromptDismissed, setLinePromptDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(`paperbond:desk-line-prompt-dismissed:${projection.child_id}`) === '1'
    } catch {
      return false
    }
  })
  const [lineBindInfoOpen, setLineBindInfoOpen] = useState(false)
  const startedMaterial = useRef<string | null>(null)
  const firstAnsweredMaterial = useRef<string | null>(null)
  const completedStagesRef = useRef<Set<string> | null>(null)
  const lastAnswerPosition = useRef<{ materialId: string; chapterId: string; questionId: string } | null>(null)

  const {
    savedPosition,
    hasConflict: navConflict,
    saveError: navSaveError,
    recordPosition,
    dismissResumePrompt,
  } = useMaterialLearningNavigation({
    materialId: projection.material_id,
    enabled: !progressOnly && !submission,
    dataSource,
  })

  useEffect(() => {
    void dataSource.recordEvent(projection.material_id, 'material_opened')
  }, [dataSource, projection.material_id])

  useEffect(() => {
    if (status === 'error') void dataSource.recordEvent(projection.material_id, 'save_failed')
    if (
      !isInitialLoading &&
      !submissionLoading &&
      !submission && !submissionFailed &&
      startedMaterial.current === projection.material_id &&
      status === 'saved' &&
      firstAnsweredMaterial.current !== projection.material_id &&
      Object.values(answers).some(v => typeof v === 'string' && v.trim().length > 0)
    ) {
      firstAnsweredMaterial.current = projection.material_id
      void dataSource.recordEvent(projection.material_id, 'first_question_answered')
    }
  }, [answers, dataSource, isInitialLoading, projection.material_id, status, submission, submissionFailed, submissionLoading])

  async function openFeedback() {
    setFeedbackChoice('form')
    setFeedbackActivated(true)
    if (feedbackReady) return
    setFeedbackLoading(true)
    setFeedbackReady(false)
    setActionError('')
    try {
      const { data, error } = await getSupabaseClient().from('feedback')
        .select('difficulty, completion_rate, weak_area, parent_comments, mistakes_text, child_comments').eq('material_id', projection.material_id).maybeSingle()
      if (error) throw error
      let resolvedCompletion: number | null = data?.completion_rate ?? null
      if (data) {
        setDifficulty(data.difficulty ?? 3)
        setWeakArea(data.weak_area ?? '')
        setComments(data.parent_comments ?? '')
        setFeedbackDetails({ mistakesText: data.mistakes_text ?? '', childComments: data.child_comments ?? '' })
      }
      if (resolvedCompletion === null && submission) {
        const onlineAnswered = submission.results.filter(result => result.status !== 'unanswered').length
        if (onlineAnswered > 0 && submission.results.length > 0) {
          const pct = Math.round((onlineAnswered / submission.results.length) * 100)
          resolvedCompletion = [0, 25, 50, 75, 100].reduce((prev, curr) =>
            Math.abs(curr - pct) < Math.abs(prev - pct) ? curr : prev,
          )
        }
      }
      setReportedCompletion(resolvedCompletion)
      setFeedbackReady(true)
    } catch { setActionError('既有資料無法載入，請重試後再儲存。') }
    finally { setFeedbackLoading(false) }
  }

  useEffect(() => {
    let active = true
    setSubmissionLoading(true)
    setSubmissionFailed(false)
    const hasReview = Boolean(projection.student_lesson.homework?.questions?.length)
    void Promise.all([
      dataSource.getSubmission(projection.material_id),
      hasReview ? dataSource.getHomeworkSubmission?.(projection.material_id) : null,
      hasReview ? dataSource.getHomeworkDraft?.(projection.material_id) : null,
    ]).then(([result, hw, hwDraft]) => {
      if (active) {
        setSubmission(result)
        if (result?.next_requested) {
          setFeedbackChoice('closed')
          setRequestMessage(result.next_request_status === 'failed' || result.next_request_status === 'canceled'
            ? '下一份教材未完成，請聯絡我們協助恢復；已提交的作答仍會保留。'
            : '已收到下一份申請。')
        }
        if (result && dataSource.getReflection) {
          void dataSource.getReflection(projection.material_id).then((refl) => {
            if (active && refl) setChildReflection(refl)
          }).catch(() => undefined)
        }
      }
      if (!active) return
      setHomeworkSubmission(hw ?? null)
      const restored = { ...hwDraft?.answers }
      let pending = false
      if (!progressOnly) try {
        // Only unacknowledged edits from this tab take precedence over the server.
        const key = `paperbond:hw-pending:${projection.material_id}`
        const oldKey = `paperbond:hw-draft:${projection.material_id}`
        const raw = window.sessionStorage.getItem(key) ?? (!hwDraft?.updated_at ? window.localStorage.getItem(oldKey) : null)
        if (hw) window.sessionStorage.removeItem(key)
        else if (raw) {
          const edits = JSON.parse(raw)
          for (const [id, value] of Object.entries(edits)) {
            if (typeof value === 'string' && value !== restored[id]) {
              restored[id] = value
              pending = true
            }
          }
        }
        if (pending && raw) window.sessionStorage.setItem(key, raw)
        window.localStorage.removeItem(oldKey)
      } catch {
        // Storage can be unavailable in private browsing.
      }
      hwDraftAnswersRef.current = restored
      setHwDraftAnswers(restored)
      setHwDraftSaveStatus(pending ? 'error' : hwDraft?.updated_at ? 'saved' : 'idle')
    }).catch(() => { if (active) setSubmissionFailed(true) })
      .finally(() => { if (active) setSubmissionLoading(false) })
    return () => { active = false }
  }, [dataSource, projection.material_id, projection.student_lesson, loadAttempt, progressOnly])

  const showBlueprint = !isDeskMode && projection.week_number === 1 &&
    submission?.can_request_next === false && !submission.next_requested &&
    !submission.next_request_status && !requestMessage
  const lesson = projection.student_lesson
  const resumeQuestions = savedPosition?.chapter_id === 'homework'
    ? lesson.homework?.questions ?? []
    : lesson.practice?.flatMap(stage => stage.questions) ?? []
  const resumeIndex = resumeQuestions.findIndex(question => (question.id || question.questionId) === savedPosition?.question_id)
  const sessionPlan = useMemo(() => buildMaterialSessionPlan(projection.student_lesson), [projection.student_lesson])
  const shouldUseSegmented = isDeskMode && sessionPlan.steps.length >= 2
  const hasStage3 = Boolean(lesson.homework?.questions?.length)
  const [activeStageId, setActiveStageId] = useState<string | null>(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#stage-3' && hasStage3) {
      return 'stage-3'
    }
    if (!shouldUseSegmented) return null
    if (typeof window !== 'undefined' && window.location.hash === '#results') return null
    return sessionPlan.firstStep || null
  })
  const [destination, setDestination] = useState<{ chapter: string; question?: string } | null>(null)
  useLayoutEffect(() => {
    if (!destination) return
    const { chapter, question } = destination
    const card = question && document.getElementById(`q-card-${question}`)
    const target = card || document.getElementById(`chapter-${chapter}`)
    if (!target && activeStageId !== null) {
      // Legacy lessons may have no separate step for this section.
      setActiveStageId(null)
      return
    }
    setDestination(null)
    if (!target) return
    target.tabIndex = -1
    target.scrollIntoView({ behavior: 'instant', block: card ? 'center' : 'start' })
    target.focus({ preventScroll: true })
    setActiveChapter(chapter)
    if (!submission) void recordPosition(chapter, question ?? null)
  }, [activeStageId, destination, recordPosition, submission])
  const stageInitializedRef = useRef(false)
  useEffect(() => {
    if (stageInitializedRef.current || isInitialLoading || submissionLoading) return
    if (typeof window !== 'undefined' && window.location.hash === '#stage-3' && hasStage3) {
      stageInitializedRef.current = true
      setActiveStageId('stage-3')
      return
    }
    if (!shouldUseSegmented) return
    stageInitializedRef.current = true
    if (typeof window !== 'undefined' && window.location.hash === '#results') return
    if (submission) {
      setActiveStageId(null)
      return
    }
    // Keep the main submit action visible when the only unfinished step is tomorrow's review.
    const mainSteps = sessionPlan.steps.filter(step => step.id !== 'stage-3')
    const nextStep = getCurrentStep({ ...sessionPlan, steps: mainSteps }, answers)
    setActiveStageId(nextStep?.id ?? mainSteps.at(-1)?.id ?? null)
  }, [answers, hasStage3, isInitialLoading, sessionPlan, shouldUseSegmented, submission, submissionLoading])

  useEffect(() => {
    function onHashChange() {
      if (window.location.hash === '#stage-3' && hasStage3) {
        setActiveStageId('stage-3')
      } else if (window.location.hash === '#results') {
        setActiveStageId(null)
      }
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [hasStage3])

  const questions = useMemo(() => uniqueQuestions([
    ...(lesson.practice?.flatMap(stage => stage.questions ?? []) ?? []),
    ...(lesson.homework?.questions ?? []),
  ]), [lesson])

  const requiredQuestions = useMemo(() => uniqueQuestions([
    ...(lesson.practice?.flatMap(stage => (isOptionalExtensionStage(stage) ? [] : (stage.questions ?? []))) ?? []),
  ]), [lesson])

  useEffect(() => {
    if (isInitialLoading || submissionLoading || submission || status !== 'saved') return
    const currentCompleted = new Set(
      sessionPlan.steps.filter(step => step.id !== 'stage-3' && isStepCompleted(step, answers)).map(step => step.id),
    )
    if (completedStagesRef.current === null) {
      completedStagesRef.current = currentCompleted
      return
    }
    for (const id of currentCompleted) {
      if (!completedStagesRef.current.has(id)) {
        completedStagesRef.current.add(id)
        void dataSource.recordEvent(projection.material_id, 'stage_completed', id)
      }
    }
  }, [answers, dataSource, isInitialLoading, projection.material_id, sessionPlan.steps, status, submission, submissionLoading])

  const [leaving, setLeaving] = useState(false)
  const [showPause, setShowPause] = useState(false)
  const conflictPanel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let anchor = window.scrollY
    function onScroll() {
      const y = window.scrollY
      if (Math.abs(y - anchor) < 8 && y > 0) return
      setShowPause(y < anchor && (readerToolbar.current?.getBoundingClientRect().bottom ?? 1) < 0)
      anchor = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  function handlePauseAndLeave() {
    if (actionBusy || submissionFailed || status === 'idle') return
    if (status === 'conflict') return conflictPanel.current?.focus()
    if (status === 'error') {
      setShowPause(true)
      return void retrySave()
    }
    if (window.confirm('儲存作答並回到總覽？下次可以繼續作答。')) setLeaving(true)
  }

  useEffect(() => {
    if (!leaving) return
    if (status === 'error' || status === 'conflict') {
      setLeaving(false)
      return
    }
    if (status !== 'saved') return
    let active = true
    const latest = lastAnswerPosition.current
    const position = latest?.materialId === projection.material_id && !submission
      ? recordPosition(latest.chapterId, latest.questionId) : Promise.resolve()
    void position.then(() => {
      if (!active) return
      if (isDeskMode && onBackToDesk) {
        onBackToDesk()
      } else {
        window.location.assign('/dashboard')
      }
    })
    return () => { active = false }
  }, [leaving, status, projection.material_id, recordPosition, submission, isDeskMode, onBackToDesk])

  const confirmSheet = useRef<HTMLDialogElement>(null)
  const [paperSubmit, setPaperSubmit] = useState(false)
  const [missingGuardIds, setMissingGuardIds] = useState<string[]>([])
  const [qualityReport, setQualityReport] = useState<SubmissionQualityReport | null>(null)
  const [resultFilter, setResultFilter] = useState<ResultFilterMode>('all')
  const [holdProgress, setHoldProgress] = useState(0)
  const holdTimerRef = useRef<number | null>(null)
  const mainQuestions = uniqueQuestions(lesson.practice?.flatMap(stage => stage.questions ?? []) ?? [])
  const answeredCount = countAnsweredQuestions(mainQuestions, answers)
  const cannotSubmit = actionBusy || isInitialLoading || submissionLoading || submissionFailed || status !== 'saved' || hasConflict || Boolean(submission)

  const questionNumbers = useMemo(() => {
    const map: Record<string, number> = {}
    questions.forEach((q, idx) => {
      const id = q.id || q.questionId
      if (id) map[id] = idx + 1
    })
    return map
  }, [questions])

  const releasedResults = submission && revealResults && submission.reveal_results !== false ? submission.results : undefined
  const review = useSubmissionReview(projection.material_id, isDeskMode ? deskToken : undefined,
    Boolean(releasedResults && (!isDeskMode || deskToken)))

  function clearHoldTimer() {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current)
      holdTimerRef.current = null
    }
    setHoldProgress(0)
  }

  function startHoldToSubmit() {
    if (cannotSubmit || holdTimerRef.current !== null) return
    const start = Date.now()
    const durationMs = 1000
    setHoldProgress(5)
    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - start
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100))
      setHoldProgress(pct)
      if (elapsed >= durationMs) {
        clearHoldTimer()
        void submitWholeMaterial()
      }
    }, 50)
  }

  function reviewSubmission(paper: boolean) {
    if (cannotSubmit || (progressOnly && !paper)) return
    setActionError('')
    if (paper) {
      setMissingGuardIds([])
      setQualityReport(null)
      setPaperSubmit(true)
      confirmSheet.current?.showModal()
      return
    }
    const report = analyzeSubmissionQuality(requiredQuestions, answers)
    if (report.missingQuestionIds.length > 0) {
      setMissingGuardIds(report.missingQuestionIds)
      return
    }
    setMissingGuardIds([])
    setQualityReport(report)
    setPaperSubmit(false)
    confirmSheet.current?.showModal()
  }

  async function submitWholeMaterial() {
    if (cannotSubmit || (progressOnly && !paperSubmit)) return
    clearHoldTimer()
    confirmSheet.current?.close()
    setActionBusy(true)
    setActionError('')
    try {
      const result = await dataSource.submit(projection.material_id, version, {
        requireAllAnswered: !paperSubmit,
        flaggedQuestionIds: qualityReport?.flaggedQuestionIds ?? [],
      })
      if ('conflict' in result && result.conflict) {
        setActionError('草稿已在其他裝置更新。請重新載入後確認作答，再提交。')
      } else if ('incomplete' in result && result.incomplete) {
        setMissingGuardIds(result.missing_question_ids)
        setActionError('還有題目尚未作答，請補齊後再交卷。')
      } else {
        justSubmitted.current = true
        setSubmission(result as SubmissionResult)
      }
    } catch {
      setActionError('目前無法提交，請稍後重試。')
    } finally { setActionBusy(false) }
  }

  async function saveOptionalFeedback() {
    if (actionBusy || !feedbackReady || reportedCompletion === null) return
    setActionBusy(true)
    setActionError('')
    try {
      await saveStudentParentFeedback(projection.material_id, {
        difficulty, completionRate: reportedCompletion,
        weakArea: weakArea || null, comments, ...feedbackDetails,
      })
      setFeedbackChoice('saved')
      setFeedbackReady(false)
      requestAnimationFrame(() => feedbackTrigger.current?.focus())
    } catch { setActionError('近況補充未儲存，請再試一次。') }
    finally { setActionBusy(false) }
  }

  function persistHomeworkDraft(nextAnswers: Record<string, string>) {
    const save = dataSource.saveHomeworkDraft
    if (!save) return
    setHwDraftSaveStatus('saving')
    // Serialize writes. An older response cannot mark a newer edit as saved.
    hwSaveQueue.current = hwSaveQueue.current.then(async () => {
      if (nextAnswers !== hwDraftAnswersRef.current) return
      try {
        const saved = await save(projection.material_id, nextAnswers)
        if (!saved?.updated_at || Object.keys(nextAnswers).some(key => saved.answers?.[key] !== nextAnswers[key])) {
          throw new Error('Homework draft was not acknowledged')
        }
      } catch {
        if (nextAnswers === hwDraftAnswersRef.current) setHwDraftSaveStatus('error')
        return
      }
      if (nextAnswers !== hwDraftAnswersRef.current) return
      setHwDraftSaveStatus('saved')
      try {
        window.sessionStorage.removeItem(`paperbond:hw-pending:${projection.material_id}`)
      } catch { /* Optional reload recovery. */ }
    })
  }

  async function handleSubmitHomework() {
    if (hwBusy || homeworkSubmission || !dataSource.submitHomework) return
    setHwBusy(true)
    setHwError('')
    if (hwSaveTimerRef.current) {
      clearTimeout(hwSaveTimerRef.current)
      hwSaveTimerRef.current = null
    }
    try {
      await hwSaveQueue.current
      const mergedHwAnswers: Record<string, string> = {
        ...answers,
        ...hwDraftAnswersRef.current,
      }
      const res = await dataSource.submitHomework(projection.material_id, mergedHwAnswers)
      setHomeworkSubmission(res)
      try {
        window.sessionStorage.removeItem(`paperbond:hw-pending:${projection.material_id}`)
      } catch {
        // ignore
      }
    } catch {
      setHwError('隔天複習送出失敗，請稍後再試一次。')
    } finally {
      setHwBusy(false)
    }
  }

  async function requestNext() {
    if (actionBusy) return
    setActionBusy(true)
    setActionError('')
    try {
      const result = await requestNextAfterSubmission(projection.material_id)
      if (result.requested) {
        setFeedbackChoice(current => current === 'ask' ? 'closed' : current)
        setSubmission(current => current ? { ...current, next_requested: true } : current)
        setRequestMessage('已收到下一份申請。')
      }
      else if (result.reason === 'MONTHLY_LIMIT') setRequestMessage(`本服務月已使用 ${result.used ?? 4}/${result.limit ?? 4} 份，下個服務月可再申請。`)
      else setRequestMessage('目前無法申請下一份，請稍後再試。')
    } catch (error) {
      const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : ''
      if (message.includes('ACTIVE_ENTITLEMENT_REQUIRED')) {
        setSubmission(current => current ? { ...current, can_request_next: false } : current)
      }
      setActionError(message.includes('ACTIVE_ENTITLEMENT_REQUIRED')
        ? '第二份起需要有效訂閱，請前往訂閱方案；已提交的作答與回饋會保留。'
        : message.includes('SUBMISSION_NOT_FOUND')
          ? '找不到已提交的作答，請重新整理後再試。'
          : '下一份申請失敗，請稍後重試。')
    }
    finally { setActionBusy(false) }
  }

  async function downloadStudent() {
    if (downloadBusy) return
    setDownloadBusy(true)
    setDownloadMessage('')
    try {
      await dataSource.openStudentPdf({
        materialId: projection.material_id,
        childName: projection.child_name,
        materialWeek: projection.material_week,
        weekNumber: projection.week_number,
      })
    } catch (error) {
      setDownloadMessage(error instanceof Error && error.message === 'PDF_PENDING'
        ? 'PDF 正在準備，請稍後再按下載。'
        : isLineInAppBrowser()
          ? '在 LINE 內建瀏覽器無法下載 PDF，請點右上角「⋯ → 在預設瀏覽器開啟」，或改用電腦下載列印。'
          : '目前無法下載，請稍後再按下載重試。')
    } finally { setDownloadBusy(false) }
  }

  function getChapterForQuestion(questionId: string): string {
    const isPractice = (lesson?.practice ?? []).some((s) =>
      (s.questions ?? []).some((q) => (q.id || q.questionId) === questionId)
    )
    if (isPractice) return 'practice'
    const isHomework = (lesson?.homework?.questions ?? []).some(
      (q) => (q.id || q.questionId) === questionId
    )
    if (isHomework) return 'homework'
    return 'practice'
  }

  function jumpToQuestion(questionId: string) {
    const chapter = getChapterForQuestion(questionId)
    if (submission && resultFilter !== 'all' &&
      submission.results?.find(row => row.question_id === questionId)?.status !== resultFilter) {
      setResultFilter('all')
    }
    if (activeStageId !== null) {
      const step = sessionPlan.steps.find(step => step.questionIds.includes(questionId))
      setActiveStageId(chapter === 'homework' && step?.id !== 'stage-3' ? null : step?.id ?? null)
    }
    setDestination({ chapter, question: questionId })
  }

  function handleChapterClick(id: string) {
    if (activeStageId !== null && !document.getElementById(`chapter-${id}`)) {
      const stage = id === 'vocabulary' || id === 'instruction' ? 'stage-2'
        : id === 'homework' || id === 'selfcheck' ? 'stage-3'
        : 'stage-1'
      setActiveStageId(sessionPlan.steps.some(step => step.id === stage) ? stage : null)
    }
    setDestination({ chapter: id })
  }

  function handleResume(chapterId: string, questionId?: string | null) {
    dismissResumePrompt()
    if (questionId) {
      jumpToQuestion(questionId)
    } else {
      handleChapterClick(chapterId)
    }
  }

  const formattedSavedTime = lastSavedAt
    ? new Intl.DateTimeFormat('zh-TW', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(lastSavedAt))
    : null

  return (
    <div className="paper-reader-container" data-learning-stage={activeStageId ?? undefined} inert={leaving || isInitialLoading || submissionLoading} aria-busy={isInitialLoading || submissionLoading}>
      {!progressOnly && !submission && !submissionFailed && status !== 'idle' && (showPause || leaving || status === 'error' || status === 'conflict') && (
        <div className="reader-pause">
          <span role="status">{status === 'error' ? '儲存失敗' : status === 'conflict' ? '另有新版本' : status === 'saved' ? '✓ 已儲存' : '儲存中…'}</span>
          <button type="button" className="button button-secondary" disabled={actionBusy || leaving} onClick={handlePauseAndLeave}>
            {leaving ? '正在離開…' : status === 'error' ? '重試儲存' : status === 'conflict' ? '處理衝突' : '儲存並離開'}
          </button>
        </div>
      )}
      {navigationBlocked && <div className="paper-navigation-notice" role="alert">作答尚未儲存，已暫停離開。請等待儲存完成；若儲存失敗，請點「重試」。</div>}
      <header className="paper-material-heading coast-cover">
        <p className="overline">{projection.child_name}　/　{projection.week_number ? `Week ${projection.week_number}` : projection.material_week}</p>
        <h1>{projection.title || '本週英文教材'}</h1>
      </header>
      {(isInitialLoading || submissionLoading) && <p role="status">正在載入作答與提交狀態…</p>}
      {submissionFailed && <div role="alert"><p>提交狀態暫時無法載入。確認前先保留閱讀，避免重複提交。</p><button type="button" className="button" onClick={() => setLoadAttempt((n) => n + 1)}>重試提交狀態</button></div>}
      {status === 'idle' && !isInitialLoading && !submission && <div role="alert"><p>草稿尚未載入，請重新整理再作答。</p><button className="button" type="button" onClick={() => window.location.reload()}>重新載入草稿</button></div>}
      {/* Session resume and multi-device navigation prompt */}
      <LearningSessionNav
        savedPosition={savedPosition}
        questionNumber={resumeIndex >= 0 ? resumeIndex + 1 : undefined}
        hasConflict={navConflict}
        saveError={navSaveError}
        onResume={handleResume}
        onDismiss={dismissResumePrompt}
      />

      {!progressOnly && !isDeskMode && (
        <LearningStartPanel
          plan={sessionPlan}
          answers={submission?.answers ?? answers}
          saveStatus={status}
          isReadOnly={Boolean(submission)}
          onJumpToChapter={handleChapterClick}
          onJumpToQuestion={jumpToQuestion}
          onPauseAndLeave={handlePauseAndLeave}
        />
      )}

      {/* In-flow toolbar with save status and chapter navigation */}
      {isDeskMode ? (
        <header ref={readerToolbar} className="desk-compact-toolbar" role="region" aria-label="閱讀工具">
          <div className={`paper-save-status status-${submission ? 'saved' : status}`} role="status" aria-live="polite">
            {submission && <span>✓ 主課已完成</span>}
            {!submission && <>
              {status === 'saving' && <span>⏳ 儲存中…</span>}
              {status === 'saved' && <span>✓ 已儲存</span>}
              {status === 'unsaved' && <span>✎ 編輯中…</span>}
              {status === 'error' && (
                <span>
                  ⚠️ 儲存失敗{' '}
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', textDecoration: 'underline', cursor: 'pointer', color: 'inherit', padding: 0, fontWeight: 600 }}
                    onClick={() => void retrySave()}
                  >
                    重試
                  </button>
                </span>
              )}
              {status === 'conflict' && <span>⚠️ 發現新版本衝突</span>}
            </>}
          </div>
          <details className="desk-more-tools">
            <summary>更多工具</summary>
            <div className="desk-more-tools-menu">
              {onSwitchToPdf && (
                <button type="button" className="button button-secondary button-sm" disabled={!submission && status !== 'saved'} onClick={onSwitchToPdf}>
                  📄 檢視學生教材 PDF
                </button>
              )}
              <button type="button" disabled={downloadBusy} aria-busy={downloadBusy} onClick={() => void downloadStudent()} className="button button-secondary button-sm">
                {downloadBusy ? '準備下載中…' : '⬇ 下載學生教材'}
              </button>
              {sessionPlan.steps.length >= 2 && (
                <button type="button" className="button button-quiet button-sm" onClick={() => setActiveStageId(current => (current === null ? (sessionPlan.firstStep || 'stage-1') : null))}>
                  {activeStageId === null ? '回到分段學習' : '全頁檢視'}
                </button>
              )}
            </div>
          </details>
        </header>
      ) : (
        <header ref={readerToolbar} className="paper-reader-toolbar" role="region" aria-label="教材閱讀工具列">
          <div className="paper-reader-toolbar-left">
            <span className="paper-reader-title-badge">閱讀工具</span>

            {/* Save Status Badge */}
            <div className={`paper-save-status status-${submission ? 'saved' : status}`} role="status" aria-live="polite">
              {submission && <span>✓ 已提交 · {submission.next_requested || requestMessage === '已收到下一份申請。' ? '已申請下一份' : '作答已鎖定'}</span>}
              {!submission && <>
              {status === 'saving' && <span>⏳ 儲存中…</span>}
              {status === 'saved' && (
                <span>{progressOnly ? `主課已填 ${answeredCount}/${mainQuestions.length} 題` : '✓ 草稿已保存'} {formattedSavedTime ? `(${formattedSavedTime})` : ''}</span>
              )}
              {status === 'unsaved' && <span>✎ 編輯中…</span>}
              {status === 'error' && (
                <span>
                  ⚠️ 儲存失敗{' '}
                  <button
                    type="button"
                    style={{
                      background: 'none',
                      border: 'none',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                      color: 'inherit',
                      padding: 0,
                      fontWeight: 600,
                    }}
                    onClick={() => void retrySave()}
                  >
                    重試
                  </button>
                </span>
              )}
              {status === 'conflict' && <span>⚠️ 發現新版本衝突</span>}
              </>}
            </div>
          </div>

          <div className="paper-reader-toolbar-right">
            {onSwitchToPdf && (
              <button
                type="button"
                className="button button-secondary"
                disabled={!submission && status !== 'saved'}
                style={{ fontSize: '0.8125rem', padding: '0.3rem 0.75rem' }}
                onClick={onSwitchToPdf}
              >
                📄 檢視學生教材 PDF
              </button>
            )}

            <button
              type="button"
              disabled={downloadBusy}
              aria-busy={downloadBusy}
              onClick={() => void downloadStudent()}
              className="button button-secondary"
              style={{ fontSize: '0.8125rem', padding: '0.3rem 0.75rem' }}
            >
              {downloadBusy ? '準備下載中…' : '⬇ 下載學生教材'}
            </button>
          </div>

          {/* Chapter Jump Navigation */}
          <nav className="paper-chapter-nav" aria-label="章節跳轉">
            {lesson.opening && (
              <button
                type="button"
                className={`paper-chapter-btn ${activeChapter === 'opening' ? 'active' : ''}`}
                onClick={() => handleChapterClick('opening')}
              >
                導讀
              </button>
            )}
            {lesson.reading && (
              <button
                type="button"
                className={`paper-chapter-btn ${activeChapter === 'reading' ? 'active' : ''}`}
                onClick={() => handleChapterClick('reading')}
              >
                閱讀
              </button>
            )}
            {lesson.vocabulary && lesson.vocabulary.length > 0 && (
              <button
                type="button"
                className={`paper-chapter-btn ${activeChapter === 'vocabulary' ? 'active' : ''}`}
                onClick={() => handleChapterClick('vocabulary')}
              >
                單字
              </button>
            )}
            {lesson.instruction && lesson.instruction.length > 0 && (
              <button
                type="button"
                className={`paper-chapter-btn ${activeChapter === 'instruction' ? 'active' : ''}`}
                onClick={() => handleChapterClick('instruction')}
              >
                文法焦點
              </button>
            )}
            {lesson.practice && lesson.practice.length > 0 && (
              <button
                type="button"
                className={`paper-chapter-btn ${activeChapter === 'practice' ? 'active' : ''}`}
                onClick={() => handleChapterClick('practice')}
              >
                課堂練習
              </button>
            )}
            {lesson.selfCheckZh && lesson.selfCheckZh.length > 0 && (
              <button
                type="button"
                className={`paper-chapter-btn ${activeChapter === 'selfcheck' ? 'active' : ''}`}
                onClick={() => handleChapterClick('selfcheck')}
              >
                自我檢核
              </button>
            )}
            {!!lesson.homework?.questions?.length && (
              <button
                type="button"
                className={`paper-chapter-btn ${activeChapter === 'homework' ? 'active' : ''}`}
                onClick={() => handleChapterClick('homework')}
              >
                課後作業
              </button>
            )}
          </nav>
        </header>
      )}
      <WordLookupContext.Provider value={wordLookupAuth}>
      <ChapterQuickNav
        lesson={lesson}
        toolbarRef={readerToolbar}
        completionRef={completionPanel}
        onJump={handleChapterClick}
        onQuestion={jumpToQuestion}
        answers={submissionFailed || status === 'idle' ? undefined : answers}
        submitted={Boolean(submission)}
      />
      {downloadMessage && <p className="notice" role="status">{downloadMessage}</p>}

      {/* Conflict Resolution Banner */}
      {hasConflict && !submission && (
        <div ref={conflictPanel} tabIndex={-1} className="paper-conflict-banner" role="alert">
          <div>
            <strong>⚠️ 偵測到版本衝突</strong>
            <p style={{ margin: '0.25rem 0 0 0' }}>
              這份教材的草稿在其他視窗或裝置上有更新的版本。請選擇如何處理：
            </p>
          </div>
          <div className="paper-conflict-actions">
            <button
              type="button"
              className="button button-primary"
              style={{ fontSize: '0.8125rem', padding: '0.375rem 0.75rem' }}
              onClick={() => void resolveConflict('keep-mine')}
            >
              保留我目前的作答 (覆寫)
            </button>
            <button
              type="button"
              className="button button-secondary"
              style={{ fontSize: '0.8125rem', padding: '0.375rem 0.75rem' }}
              onClick={() => void resolveConflict('load-server')}
            >
              載入最新伺服器版本
            </button>
          </div>
        </div>
      )}



      {studyNote}
      <SerialEpisodeBanner episode={readSerialEpisode(lesson)} />

      <StageStepperBar
        plan={sessionPlan}
        activeStageId={activeStageId}
        answers={submission?.answers ?? answers}
        submitted={Boolean(submission)}
        homeworkSubmitted={Boolean(homeworkSubmission)}
        onSelectStage={(stageId) => setActiveStageId(stageId)}
        onToggleFullPage={() => setActiveStageId(current => (current === null ? (sessionPlan.firstStep || 'stage-1') : null))}
      />

      <ItemReviewContext.Provider value={releasedResults && review.result ? {
        results: releasedResults, card: review.result, child: review.child,
      } : null}>
      <StudentLessonRenderer lesson={lesson ?? {}} answers={submission?.answers ?? answers}
        results={releasedResults}
        flaggedQuestionIds={!isDeskMode ? (submission?.flagged_question_ids ?? []) : []}
        resultFilter={resultFilter}
        activeStageId={activeStageId}
        homeworkReadOnly={progressOnly || Boolean(homeworkSubmission) || hwBusy || actionBusy || submissionFailed}
        homeworkAnswers={homeworkSubmission?.answers ?? { ...answers, ...hwDraftAnswers }}
        homeworkResults={homeworkSubmission && revealResults && homeworkSubmission.reveal_results !== false ? homeworkSubmission.results : undefined}
        onHomeworkAnswerChange={(key, value, immediate) => {
          if (progressOnly) return
          if (submission) {
            const next = { ...hwDraftAnswersRef.current, [key]: value }
            hwDraftAnswersRef.current = next
            setHwDraftAnswers(next)
            try {
              const pendingKey = `paperbond:hw-pending:${projection.material_id}`
              const pending = JSON.parse(window.sessionStorage.getItem(pendingKey) ?? '{}')
              window.sessionStorage.setItem(pendingKey, JSON.stringify({ ...pending, [key]: value }))
            } catch { /* Server saving still works without browser storage. */ }
            if (hwSaveTimerRef.current) {
              clearTimeout(hwSaveTimerRef.current)
              hwSaveTimerRef.current = null
            }
            if (immediate) {
              void persistHomeworkDraft(next)
            } else {
              setHwDraftSaveStatus('saving')
              hwSaveTimerRef.current = setTimeout(() => {
                void persistHomeworkDraft(next)
              }, 600)
            }
          } else {
            updateAnswer(key, value, immediate)
          }
        }}
        selfCheck={submission?.self_check ?? selfCheck}
        readOnly={progressOnly || Boolean(submission) || actionBusy || submissionFailed || status === 'idle'}
        onAnswerChange={(key, value, immediate) => {
          if (progressOnly) return
          const question = [...(lesson.practice ?? []).flatMap(stage => stage.questions ?? []), ...(lesson.homework?.questions ?? [])]
            .find(question => {
              const id = question.id || question.questionId
              return Boolean(id && (id === key || sessionPlan.steps.some(step => step.questionAnswerKeys?.[id]?.includes(key))))
            })
          const questionId = question && (question.id || question.questionId)
          if (questionId) lastAnswerPosition.current = {
            materialId: projection.material_id, chapterId: getChapterForQuestion(questionId), questionId,
          }
          if (questionId && value.trim() && startedMaterial.current !== projection.material_id) {
            startedMaterial.current = projection.material_id
            void dataSource.recordEvent(projection.material_id, 'answer_started')
          }
          updateAnswer(key, value, immediate)
        }} onToggleSelfCheck={progressOnly ? () => {} : toggleSelfCheck} />
      </ItemReviewContext.Provider>
      {!progressOnly && activeStageId === 'stage-1' && !submission && (() => {
        const stage1Step = sessionPlan.steps.find(step => step.id === 'stage-1')
        const hasStage2 = sessionPlan.steps.some(step => step.id === 'stage-2')
        if (!stage1Step || !hasStage2 || !isStepCompleted(stage1Step, answers)) return null
        return (
          <section className="stage-complete-banner" aria-label="第一段學習完成">
            <strong>今天已經完成第一段了 ✓</strong>
            <p>你已經讀完文章並試過前幾題，可以接著練習文法，或今天先到這裡。</p>
            <div className="stage-complete-actions">
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  setActiveStageId('stage-2')
                  requestAnimationFrame(() => document.querySelector<HTMLElement>('.stage-stepper-pill.is-active')?.focus())
                }}
              >
                繼續學習 →
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={handlePauseAndLeave}
              >
                今天先到這裡
              </button>
            </div>
          </section>
        )
      })()}
      </WordLookupContext.Provider>
      {!progressOnly && (activeStageId === 'stage-3' || activeStageId === null) && Boolean(lesson.homework?.questions?.length) && (
        <HomeworkReviewPanel
          homework={lesson.homework}
          answers={homeworkSubmission?.answers ?? { ...answers, ...hwDraftAnswers }}
          homeworkSubmission={homeworkSubmission}
          revealResults={revealResults}
          busy={hwBusy || submissionFailed || actionBusy}
          draftSaveStatus={hwDraftSaveStatus}
          error={hwError}
          onRetryDraftSave={() => void persistHomeworkDraft(hwDraftAnswersRef.current)}
          onSubmitHomework={() => void handleSubmitHomework()}
        />
      )}

      {activeStageId === 'stage-3' && (
        <div style={{ textAlign: 'center', margin: 'var(--space-4) 0' }}>
          <button
            type="button"
            className="text-link button-link"
            onClick={() => {
              setActiveStageId(null)
              window.location.hash = '#results'
              requestAnimationFrame(() => completionPanel.current?.focus())
            }}
          >
            {!submission ? progressOnly ? '回到主課進度' : '回到主課交卷' : revealResults ? '查看主課作答與解析' : '查看主課交卷紀錄'} →
          </button>
        </div>
      )}

      {activeStageId !== 'stage-3' && !(isDeskMode && !submission && activeStageId === 'stage-1'
        && sessionPlan.steps.some(step => step.id === 'stage-2')) && (
      <section ref={completionPanel} id="results" tabIndex={-1} className="paper-sheet paper-completion" aria-label={isDeskMode ? '主課交卷' : '完成本週教材'}>
        <h2 className="paper-section-title">{isDeskMode ? (submission ? '主課成果' : '主課交卷') : progressOnly && !submission ? '紙本學習' : '完成本週教材'}</h2>
        {!submission && (
          <>
            <p>{progressOnly ? '只有孩子已在紙本完成時，才需要記錄。確認後會鎖定線上作答。' : isDeskMode ? '主課必做題寫完就能交卷。爸媽若已綁定 LINE 並加入好友，交卷後會收到通知。' : '請完成主課必做題再交卷；提交後即可核對正解與參考寫法。'}</p>

            {missingGuardIds.length > 0 && (
              <div className="paper-missing-guard" role="alert">
                <strong>還有 {missingGuardIds.length} 題尚未完成，請補齊後再交卷：</strong>
                <div className="paper-missing-guard-pills">
                  {missingGuardIds.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className="submission-wrong-pill"
                      onClick={() => jumpToQuestion(id)}
                    >
                      {questionNumbers[id] ? `Q${questionNumbers[id]}` : id}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <dialog className="reader-sheet submit-sheet" aria-label="提交前確認" ref={confirmSheet}>
              <div>
                <p className="overline">提交前確認</p>
                <h3>
                  {paperSubmit
                    ? '記錄紙本完成？'
                    : (qualityReport && (qualityReport.flaggedQuestionIds.length > 0 || qualityReport.mcqStreakWarning))
                      ? '有幾題答案看起來不太像完整作答，確定要這樣交卷嗎？'
                      : '準備好交卷了嗎？'}
                </h3>
                <p>主課共 {mainQuestions.length} 題{mainQuestions.length > requiredQuestions.length && '（含延伸練習）'}{hasStage3 && '，隔天複習另計'}。</p>
                <div className="submit-counts">
                  <strong>已作答：{answeredCount} 題</strong>
                  <span>未作答：{Math.max(0, mainQuestions.length - answeredCount)} 題</span>
                </div>
                {paperSubmit && <p>確認後將鎖定線上作答並開放解答。紙本答案不會自動匯入。</p>}
                {!paperSubmit && qualityReport && (qualityReport.flaggedQuestionIds.length > 0 || qualityReport.mcqStreakWarning) && (
                  <p className="paper-quality-warning-text">
                    {qualityReport.flaggedQuestionIds.length > 0
                      ? `偵測到 ${qualityReport.flaggedQuestionIds.length} 題作答內容偏簡短或重複（例如連續相同字母或複製題目）。如果只是還沒寫完，建議先回去修改。`
                      : '連續多題選擇了相同選項，建議再檢查一次喔！'}
                  </p>
                )}
                <p>提交後將鎖定作答，無法再修改這次的內容。</p>
                <footer>
                  <button
                    className="button button-secondary"
                    type="button"
                    onClick={() => {
                      clearHoldTimer()
                      confirmSheet.current?.close()
                    }}
                  >
                    {qualityReport && (qualityReport.flaggedQuestionIds.length > 0 || qualityReport.mcqStreakWarning) ? '回去改' : '回去檢查'}
                  </button>
                  {isDeskMode ? (
                    <button
                      className="button button-hold-submit"
                      type="button"
                      disabled={cannotSubmit}
                      onPointerDown={startHoldToSubmit}
                      onPointerUp={clearHoldTimer}
                      onPointerLeave={clearHoldTimer}
                      onPointerCancel={clearHoldTimer}
                      onKeyDown={(e) => {
                        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                          e.preventDefault()
                          startHoldToSubmit()
                        }
                      }}
                      onKeyUp={(e) => {
                        if (e.key === ' ' || e.key === 'Enter') {
                          clearHoldTimer()
                        }
                      }}
                    >
                      <span className="button-hold-fill" style={{ width: `${holdProgress}%` }} aria-hidden="true" />
                      <span className="button-hold-label">
                        {holdProgress > 0
                          ? `按住交卷中… ${holdProgress}%`
                          : (qualityReport && (qualityReport.flaggedQuestionIds.length > 0 || qualityReport.mcqStreakWarning))
                            ? '按住 1 秒：我確定是認真寫的，交卷'
                            : '按住 1 秒確認交卷'}
                      </span>
                    </button>
                  ) : (
                    <button className="button" type="button" disabled={cannotSubmit} onClick={() => void submitWholeMaterial()}>
                      {qualityReport && (qualityReport.flaggedQuestionIds.length > 0 || qualityReport.mcqStreakWarning)
                        ? '我確定是認真寫的，交卷'
                        : '確認提交'}
                    </button>
                  )}
                </footer>
              </div>
            </dialog>
            <div className="completion-options-container" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
              {!progressOnly && <div className="completion-web-option">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => reviewSubmission(false)}
                  disabled={cannotSubmit}
                >
                  {actionBusy ? '提交中…' : isDeskMode ? '送出主課作答' : '提交整份教材'}
                </button>
                {(status === 'unsaved' || status === 'saving') && <p role="status">儲存後即可提交。</p>}
              </div>}

              {!isDeskMode && (
                <p className="paper-fast-track-subtle">
                  <button
                    type="button"
                    className="text-link"
                    disabled={cannotSubmit}
                    onClick={() => reviewSubmission(true)}
                  >
                    記錄紙本完成
                  </button>
                </p>
              )}
            </div>
          </>
        )}
        {submission && (
          <>
            <p role="status">已於 {new Date(submission.submitted_at).toLocaleString('zh-TW')} 提交。本次作答已鎖定。</p>
            {(!revealResults || submission.reveal_results === false) && isDeskMode ? (
              <div className="desk-hidden-results-banner" role="status">
                <strong>主課已交卷！🎉</strong>
                <p>對錯與參考答案等爸媽回來一起看。爸媽可在家長書桌查看成果。</p>
              </div>
            ) : (
              <>
                <SubmissionSummaryStats
                  summary={summarizeSubmission(lesson, submission.results ?? [])}
                  results={submission.results ?? []}
                  questionNumbers={questionNumbers}
                  flaggedCount={!isDeskMode ? (submission.flagged_question_ids?.length ?? 0) : 0}
                  activeFilter={resultFilter}
                  onFilterChange={setResultFilter}
                  onJumpToQuestion={jumpToQuestion}
                />
                <p>未作答不算答錯。先看題目下方的教材講評，再展開參考寫法。</p>
                {(!isDeskMode || deskToken) && (
                  <SubmissionReview submission={submission} questions={mainQuestions} review={review} questionNumbers={questionNumbers} onJump={jumpToQuestion} />
                )}
              </>
            )}

            {showBlueprint && submission && (
              <Week2UnlockBlueprintCard
                questions={mainQuestions} analysis={review.result?.analyses?.[0]} reviewId={review.result?.questionId ?? undefined}
                childId={projection.child_id}
                childName={projection.child_name}
                materialId={projection.material_id}
                submission={submission}
                homeworkSubmission={homeworkSubmission}
                reflection={childReflection}
              />
            )}

            <ChildToParentQuizCard quiz={readChildToParentQuiz(lesson)} />

            {isDeskMode && !linePromptDismissed && (
              <section className="desk-line-bind-prompt" aria-label="綁定 LINE 接收新教材">
                <p style={{ margin: '0 0 0.5rem', fontWeight: 600 }}>
                  用自己的 LINE 收新教材（已綁定可略過）
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    aria-expanded={lineBindInfoOpen}
                    onClick={() => setLineBindInfoOpen(open => !open)}
                  >
                    {lineBindInfoOpen ? '收起綁定步驟' : '查看綁定步驟'}
                  </button>
                  <button
                    type="button"
                    className="button button-quiet button-sm"
                    onClick={() => {
                      setLinePromptDismissed(true)
                      try {
                        window.localStorage.setItem(`paperbond:desk-line-prompt-dismissed:${projection.child_id}`, '1')
                      } catch {
                        // ignore
                      }
                    }}
                  >
                    不再提醒
                  </button>
                </div>
                {lineBindInfoOpen && (
                  <p className="muted" style={{ margin: '0.5rem 0 0', fontSize: '0.875rem' }}>
                    請爸媽在家長書桌產生孩子的 6 碼綁定碼。用你自己的 LINE <a href={lineOaConfig.addFriendUrl} target="_blank" rel="noopener noreferrer">加入紙屬英文好友</a>，選「我是小孩，要綁定帳號」，在 15 分鐘內把綁定碼傳到聊天室。
                  </p>
                )}
              </section>
            )}

            {!progressOnly && <NextPacketWishCard
              key={projection.material_id}
              initialReflection={childReflection}
              disabled={actionBusy}
              onSave={async (input) => {
                if (!dataSource.saveReflection) return
                const saved = await dataSource.saveReflection(projection.material_id, input)
                setChildReflection(saved)
              }}
            />}

            {!isDeskMode && (
              <>
                <SerialEpisodeChoiceCard
                  materialId={projection.material_id}
                  childId={projection.child_id}
                  episode={readSerialEpisode(lesson)}
                />

                <MaterialNextStepPanel
                  hasBlueprint={showBlueprint}
                  feedbackButtonRef={feedbackTrigger}
                  materialId={projection.material_id}
                  childId={projection.child_id}
                  nextRequested={Boolean(submission.next_requested)}
                  canRequestNext={submission.can_request_next}
                  nextRequestStatus={submission.next_request_status}
                  requestMessage={requestMessage}
                  actionBusy={actionBusy}
                  onRequestNext={() => void requestNext()}
                  feedbackChoice={feedbackChoice}
                  onOpenFeedback={() => void openFeedback()}
                  onSkipFeedback={() => {
                    const skip = feedbackChoice === 'ask'
                    setFeedbackChoice(skip ? 'skip' : 'closed')
                    if (!skip) requestAnimationFrame(() => feedbackTrigger.current?.focus())
                  }}
                />
              </>
            )}
            <Reveal open={feedbackChoice === 'form'} id={`reader-feedback-${projection.material_id}`}>
            {feedbackActivated && <div className="feedback-form" aria-busy={feedbackLoading}>
              {feedbackLoading && <p role="status">正在載入近況補充…</p>}
              {!feedbackReady && !feedbackLoading && <button type="button" className="button" onClick={() => void openFeedback()}>重試載入</button>}
              {(() => {
                const readerCompletionId = `reader-completion-${projection.material_id}`
                const readerMissingHintId = `reader-feedback-missing-${projection.material_id}`
                const onlineAnsweredCount = submission.results.filter(result => result.status !== 'unanswered').length
                const isPaperOnlySubmission = onlineAnsweredCount === 0
                const missingFields: MissingFeedbackField[] = feedbackReady && reportedCompletion === null
                  ? [{ key: 'completion', label: '紙本完成度', targetId: readerCompletionId }]
                  : []
                return (
                  <fieldset disabled={!feedbackReady || actionBusy} className="paper-feedback-fields">
                    {isPaperOnlySubmission ? (
                      <>
                        <FeedbackChoice id={readerCompletionId} legend="這週紙本完成多少？" name={`reader-completion-${projection.material_id}`} value={reportedCompletion} options={[[0, '還沒開始'], [25, '剛開始'], [50, '做了一部分'], [75, '大部分完成'], [100, '全部完成']]} onChange={setReportedCompletion} />
                      </>
                    ) : (
                      <p className="muted">系統已自動記錄線上作答進度（{onlineAnsweredCount}/{submission.results.length} 題），這裡只需補充系統看不出來的近況（例如段考範圍、補習進度或特殊需求）。</p>
                    )}
                    <label>想補充的孩子近況（選填）
                      <textarea maxLength={2000} placeholder="例如：下週段考範圍是 U5–U6、這幾天對某個主題特別有興趣…" value={comments} onChange={(event) => setComments(event.target.value)} />
                    </label>
                    <div className="feedback-submit-row">
                      <button
                        className="button button-secondary"
                        type="button"
                        aria-describedby={missingFields.length > 0 ? readerMissingHintId : undefined}
                        disabled={actionBusy || !feedbackReady || reportedCompletion === null}
                        onClick={() => void saveOptionalFeedback()}
                      >
                        儲存補充
                      </button>
                      <MissingFeedbackHint hintId={readerMissingHintId} missingFields={missingFields} />
                    </div>
                  </fieldset>
                )
              })()}
              <button className="button button-quiet" type="button" disabled={actionBusy} onClick={() => { setFeedbackChoice('closed'); requestAnimationFrame(() => feedbackTrigger.current?.focus()) }}>收起</button>
            </div>}
            </Reveal>
          </>
        )}
        {actionError && <p className="notice notice-error" role="alert">{actionError}</p>}
      </section>
      )}

      {/* Footer Navigation */}
      <div style={{ textAlign: 'center', marginTop: 'var(--space-6)' }}>
        {isDeskMode && onBackToDesk ? (
          <button type="button" className="text-link button-link scoped-material-nav-link" onClick={onBackToDesk}>
            ← 回到我的書桌
          </button>
        ) : (
          <a className="text-link button-link scoped-material-nav-link" href="/dashboard" onClick={handleInternalLink}>
            ← 查看所有教材與學習紀錄
          </a>
        )}
      </div>
    </div>
  )
}
