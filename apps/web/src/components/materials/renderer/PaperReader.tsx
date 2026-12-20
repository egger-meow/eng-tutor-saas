import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { handleInternalLink } from '../../../app/use-route'
import { getSupabaseClient } from '../../../lib/supabase'
import { StudentLessonRenderer } from './StudentLessonRenderer'
import { Reveal } from '../../layout/Disclosure'
import { FeedbackChoice, MissingFeedbackHint, type MissingFeedbackField } from '../../feedback/FeedbackForm'
import { MaterialNextStepPanel } from './MaterialNextStepPanel'
import { NextPacketWishCard } from './NextPacketWishCard'
import { ChildToParentQuizCard, readChildToParentQuiz } from './ChildToParentQuizCard'
import { SerialEpisodeBanner, SerialEpisodeChoiceCard } from './SerialEpisodeCard'
import { readSerialEpisode } from '../../../lib/serial-mode'
import { LearningStartPanel } from './LearningStartPanel'
import { LearningSessionNav } from './LearningSessionNav'
import { ChapterQuickNav } from './ChapterQuickNav'
import { useMaterialLearningNavigation } from '../../../hooks/use-material-learning-navigation'
import { buildMaterialSessionPlan, countAnsweredQuestions } from '../../../lib/material-session-plan'
import { summarizeSubmission } from '../../../lib/submission-summary'
import { SubmissionSummaryStats } from './SubmissionSummaryStats'
import type { StudentMaterialProjection } from '../../../types/student-material'
import { fetchStudentSubmission, submitStudentMaterial, saveStudentParentFeedback, requestNextAfterSubmission, type SubmissionResult } from '../../../lib/student-material-api'
import { useMaterialDraft } from '../../../hooks/use-material-draft'
import { recordMaterialLearningEvent } from '../../../lib/material-learning-analytics'
import { materialDownloadFilename, openMaterialDownload } from '../../../lib/materials'

export interface PaperReaderProps {
  projection: StudentMaterialProjection
  studyNote?: ReactNode
  studentPdfUrl?: string | null
  onSwitchToPdf?: () => void
}

export function PaperReader({
  projection,
  studyNote,
  onSwitchToPdf,
}: PaperReaderProps) {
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
  } = useMaterialDraft({ materialId: projection.material_id })

  const [activeChapter, setActiveChapter] = useState<string>('opening')
  const [submission, setSubmission] = useState<SubmissionResult | null>(null)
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
  const [feedbackDetailsOpen, setFeedbackDetailsOpen] = useState(false)
  const [feedbackReady, setFeedbackReady] = useState(false)
  const [pendingWish, setPendingWish] = useState('')
  const wishReview = useRef<HTMLDivElement>(null)
  const [feedbackDetails, setFeedbackDetails] = useState({ mistakesText: '', childComments: '' })
  const startedMaterial = useRef<string | null>(null)
  const lastAnswerPosition = useRef<{ materialId: string; chapterId: string; questionId: string } | null>(null)

  const {
    savedPosition,
    hasConflict: navConflict,
    saveError: navSaveError,
    recordPosition,
    dismissResumePrompt,
  } = useMaterialLearningNavigation({
    materialId: projection.material_id,
    enabled: !submission,
  })

  useEffect(() => {
    void recordMaterialLearningEvent(projection.material_id, 'material_opened')
  }, [projection.material_id])

  useEffect(() => {
    if (status === 'error') void recordMaterialLearningEvent(projection.material_id, 'save_failed')
  }, [projection.material_id, status])

  useEffect(() => {
    if (pendingWish && feedbackChoice === 'form' && feedbackReady) {
      wishReview.current?.focus({ preventScroll: true })
      wishReview.current?.scrollIntoView({ block: 'center' })
    }
  }, [pendingWish, feedbackReady, feedbackChoice])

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
      if (data) {
        setReportedCompletion(data.completion_rate ?? null)
        setDifficulty(data.difficulty ?? 3)
        setWeakArea(data.weak_area ?? '')
        setComments(data.parent_comments ?? '')
        setFeedbackDetailsOpen(Boolean(data.parent_comments))
        setFeedbackDetails({ mistakesText: data.mistakes_text ?? '', childComments: data.child_comments ?? '' })
      }
      setFeedbackReady(true)
    } catch { setActionError('既有回饋無法載入，請重試後再儲存。') }
    finally { setFeedbackLoading(false) }
  }

  useEffect(() => {
    let active = true
    setSubmissionLoading(true)
    setSubmissionFailed(false)
    void fetchStudentSubmission(projection.material_id).then((result) => {
      if (active) {
        setSubmission(result)
        if (result?.next_requested) {
          setFeedbackChoice('closed')
          setRequestMessage(result.next_request_status === 'failed' || result.next_request_status === 'canceled'
            ? '下一份教材未完成，請聯絡我們協助恢復；已提交的作答仍會保留。'
            : '已收到下一份申請。')
        }
      }
    }).catch(() => { if (active) setSubmissionFailed(true) })
      .finally(() => { if (active) setSubmissionLoading(false) })
    return () => { active = false }
  }, [projection.material_id, loadAttempt])

  const lesson = projection.student_lesson
  const resumeQuestions = savedPosition?.chapter_id === 'homework'
    ? lesson.homework?.questions ?? []
    : lesson.practice?.flatMap(stage => stage.questions) ?? []
  const resumeIndex = resumeQuestions.findIndex(question => (question.id || question.questionId) === savedPosition?.question_id)
  const sessionPlan = useMemo(() => buildMaterialSessionPlan(projection.student_lesson), [projection.student_lesson])

  const questions = useMemo(() => [
    ...(lesson.practice?.flatMap(stage => stage.questions ?? []) ?? []),
    ...(lesson.homework?.questions ?? []),
  ], [lesson])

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
    void position.then(() => { if (active) window.location.assign('/dashboard') })
    return () => { active = false }
  }, [leaving, status, projection.material_id, recordPosition, submission])

  const confirmSheet = useRef<HTMLDialogElement>(null)
  const [paperSubmit, setPaperSubmit] = useState(false)
  const answeredCount = countAnsweredQuestions(questions, answers)
  const cannotSubmit = actionBusy || isInitialLoading || submissionLoading || submissionFailed || status !== 'saved' || hasConflict || Boolean(submission)

  function reviewSubmission(paper: boolean) {
    if (cannotSubmit) return
    setPaperSubmit(paper)
    confirmSheet.current?.showModal()
  }

  async function submitWholeMaterial() {
    if (cannotSubmit) return
    confirmSheet.current?.close()
    setActionBusy(true)
    setActionError('')
    try {
      const result = await submitStudentMaterial(projection.material_id, version)
      if ('conflict' in result && result.conflict) {
        setActionError('草稿已在其他裝置更新。請重新載入後確認作答，再提交。')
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
        childComments: [feedbackDetails.childComments, pendingWish].filter(Boolean).join('\n'),
      })
      setPendingWish('')
      setFeedbackChoice('saved')
      setFeedbackReady(false)
      requestAnimationFrame(() => feedbackTrigger.current?.focus())
    } catch { setActionError('回饋未儲存，請再試一次。') }
    finally { setActionBusy(false) }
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
      await openMaterialDownload(projection.material_id, 'student', materialDownloadFilename(
        projection.child_name, projection.material_week, 'student', projection.week_number,
      ))
    } catch (error) {
      setDownloadMessage(error instanceof Error && error.message === 'PDF_PENDING'
        ? 'PDF 正在準備，請稍後再按下載。'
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
    const card = document.getElementById(`q-card-${questionId}`)
    if (!card) {
      const fallbackChapter = getChapterForQuestion(questionId)
      handleChapterClick(fallbackChapter)
      return
    }
    card.tabIndex = -1
    card.scrollIntoView({ block: 'center' })
    card.focus({ preventScroll: true })
    if (!submission) {
      const chapterId = getChapterForQuestion(questionId)
      void recordPosition(chapterId, questionId)
    }
  }

  function handleChapterClick(id: string) {
    setActiveChapter(id)
    const element = document.getElementById(`chapter-${id}`)
    if (element) {
      element.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
      element.tabIndex = -1
      element.focus({ preventScroll: true })
    } else {
      const fallback = document.getElementById('chapter-reading') || document.getElementById('chapter-opening')
      if (fallback) {
        fallback.scrollIntoView({ block: 'start' })
        fallback.tabIndex = -1
        fallback.focus({ preventScroll: true })
      }
    }
    if (!submission) {
      void recordPosition(id, null)
    }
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
    <div className="paper-reader-container" inert={leaving || isInitialLoading || submissionLoading} aria-busy={isInitialLoading || submissionLoading}>
      {!submission && !submissionFailed && status !== 'idle' && (showPause || leaving || status === 'error' || status === 'conflict') && (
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

      <LearningStartPanel
        plan={sessionPlan}
        answers={submission?.answers ?? answers}
        saveStatus={status}
        isReadOnly={Boolean(submission)}
        onJumpToChapter={handleChapterClick}
        onJumpToQuestion={jumpToQuestion}
        onPauseAndLeave={handlePauseAndLeave}
      />

      {/* In-flow toolbar with save status and chapter navigation */}
      <header ref={readerToolbar} className="paper-reader-toolbar" role="region" aria-label="教材閱讀工具列">
        <div className="paper-reader-toolbar-left">
          <span className="paper-reader-title-badge">閱讀工具</span>

          {/* Save Status Badge */}
          <div className={`paper-save-status status-${submission ? 'saved' : status}`} role="status" aria-live="polite">
            {submission && <span>✓ 已提交 · {submission.next_requested || requestMessage === '已收到下一份申請。' ? '已申請下一份' : '作答已鎖定'}</span>}
            {!submission && <>
            {status === 'saving' && <span>⏳ 儲存中…</span>}
            {status === 'saved' && (
              <span>✓ 草稿已保存 {formattedSavedTime ? `(${formattedSavedTime})` : ''}</span>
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
          {lesson.vocabulary && lesson.vocabulary.length > 0 && (
            <button
              type="button"
              className={`paper-chapter-btn ${activeChapter === 'vocabulary' ? 'active' : ''}`}
              onClick={() => handleChapterClick('vocabulary')}
            >
              單字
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
          {lesson.homework && (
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

      <StudentLessonRenderer lesson={lesson ?? {}} answers={submission?.answers ?? answers}
        results={submission?.results}
        selfCheck={submission?.self_check ?? selfCheck}
        readOnly={Boolean(submission) || actionBusy || submissionFailed || status === 'idle'}
        onAnswerChange={(key, value, immediate) => {
          const question = [...(lesson.practice ?? []).flatMap(stage => stage.questions ?? []), ...(lesson.homework?.questions ?? [])]
            .find(question => {
              const id = question.id || question.questionId
              return Boolean(id && (id === key || sessionPlan.steps.some(step => step.questionAnswerKeys?.[id]?.includes(key))))
            })
          const questionId = question && (question.id || question.questionId)
          if (questionId) lastAnswerPosition.current = {
            materialId: projection.material_id, chapterId: getChapterForQuestion(questionId), questionId,
          }
          if (value.trim() && startedMaterial.current !== projection.material_id) {
            startedMaterial.current = projection.material_id
            void recordMaterialLearningEvent(projection.material_id, 'answer_started')
          }
          updateAnswer(key, value, immediate)
        }} onToggleSelfCheck={toggleSelfCheck} />

      <section ref={completionPanel} id="results" tabIndex={-1} className="paper-sheet paper-completion" aria-label="完成本週教材">
        <h2 className="paper-section-title">完成本週教材</h2>
        {!submission && (
          <>
            <p>可以只完成一部分。未作答的題目會標為「未作答」，不算答錯；整份提交後才能查看客觀題正解。</p>
            <dialog className="reader-sheet submit-sheet" aria-label="提交前確認" ref={confirmSheet}>
              <div>
                <p className="overline">提交前確認</p>
                <h3>{paperSubmit ? '提交目前的線上記錄？' : '準備好交卷了嗎？'}</h3>
                <div className="submit-counts">
                  <strong>已作答：{answeredCount} 題</strong>
                  <span>未作答：{Math.max(0, questions.length - answeredCount)} 題</span>
                </div>
                {paperSubmit && <p>紙本答案不會自動轉為線上作答。下一份教材需另外申請。</p>}
                <p>未作答不算答錯。提交後可以看解答，無法再修改這次的作答。</p>
                <footer>
                  <button className="button button-secondary" type="button" onClick={() => confirmSheet.current?.close()}>回去檢查</button>
                  <button className="button" type="button" disabled={cannotSubmit} onClick={() => void submitWholeMaterial()}>確認提交</button>
                </footer>
              </div>
            </dialog>
            <div className="completion-options-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', marginTop: '1rem' }}>
              <div className="completion-web-option">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => reviewSubmission(false)}
                  disabled={cannotSubmit}
                >
                  {actionBusy ? '提交中…' : '提交整份教材'}
                </button>
                {(status === 'unsaved' || status === 'saving') && <p role="status">儲存後即可提交。</p>}
              </div>

              <div
                className="paper-fast-track-box"
                style={{
                  padding: '1.1rem 1.25rem',
                  border: '1.5px dashed var(--color-rule-strong)',
                  borderRadius: 'var(--radius-control)',
                  background: 'rgba(40, 79, 62, 0.03)',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                  <span style={{ fontSize: '1.1rem' }}>📄</span>
                  <strong style={{ fontSize: '0.95rem', color: 'var(--color-ink)' }}>孩子已用紙筆在 A4 紙本上完成？</strong>
                </div>
                <p style={{ margin: '0 0 0.85rem', fontSize: '0.86rem', color: 'var(--color-muted)', lineHeight: 1.5 }}>
                  不必重打紙本答案。提交目前的線上記錄後即可核對解答；未輸入的題目會保留為未作答，不算答錯。下一份教材需另外申請。
                </p>
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => reviewSubmission(true)}
                  disabled={cannotSubmit}
                >
                  {actionBusy ? '處理中…' : '已在紙本作答：提交目前記錄並看解答 →'}
                </button>
              </div>
            </div>
          </>
        )}
        {submission && (
          <>
            <p role="status">已於 {new Date(submission.submitted_at).toLocaleString('zh-TW')} 提交。本次作答已鎖定。</p>
            <SubmissionSummaryStats summary={summarizeSubmission(lesson, submission.results)} />
            <p>未作答不算答錯；開放題尚未評分，可參考答案自行回顧。</p>

            <ChildToParentQuizCard quiz={readChildToParentQuiz(lesson)} />

            <SerialEpisodeChoiceCard
              materialId={projection.material_id}
              childId={projection.child_id}
              episode={readSerialEpisode(lesson)}
            />

            <MaterialNextStepPanel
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

            {!submission.next_requested && feedbackChoice !== 'saved' && (
              <NextPacketWishCard
                key={projection.material_id}
                pending={Boolean(pendingWish)}
                disabled={actionBusy || feedbackLoading}
                onReview={wish => { setPendingWish(wish); void openFeedback() }}
              />
            )}
            <Reveal open={feedbackChoice === 'form'} id={`reader-feedback-${projection.material_id}`}>
            {feedbackActivated && <div className="feedback-form" aria-busy={feedbackLoading}>
              {feedbackLoading && <p role="status">正在載入家長回饋…</p>}
              {!feedbackReady && !feedbackLoading && <button type="button" className="button" onClick={() => void openFeedback()}>重試載入回饋</button>}
              {(() => {
                const readerCompletionId = `reader-completion-${projection.material_id}`
                const readerMissingHintId = `reader-feedback-missing-${projection.material_id}`
                const missingFields: MissingFeedbackField[] = feedbackReady && reportedCompletion === null
                  ? [{ key: 'completion', label: '完成度', targetId: readerCompletionId }]
                  : []
                return (
                  <fieldset disabled={!feedbackReady || actionBusy} className="paper-feedback-fields">
                    {pendingWish && (
                      <div ref={wishReview} tabIndex={-1} className="wish-review">
                        <strong>孩子的許願（尚未儲存）</strong>
                        <p>{pendingWish}</p>
                        <button type="button" className="button button-secondary" onClick={() => setPendingWish('')}>移除這次許願</button>
                      </div>
                    )}
                    <FeedbackChoice id={readerCompletionId} legend="這週完成多少？（含紙本）" name={`reader-completion-${projection.material_id}`} value={reportedCompletion} options={[[0, '還沒開始'], [25, '剛開始'], [50, '做了一部分'], [75, '大部分完成'], [100, '全部完成']]} onChange={setReportedCompletion} />
                    <p className="muted">線上已作答 {submission.results.filter(result => result.status !== 'unanswered').length}/{submission.results.length} 題；紙本作答不會自動計入。{reportedCompletion === null ? '請點選實際完成情況，再儲存回饋。' : '完成度以你選擇的情況為準，可包含紙本。'}</p>
                    <FeedbackChoice legend="整體難度" name={`reader-difficulty-${projection.material_id}`} value={difficulty} options={[[1, '太簡單'], [3, '剛剛好'], [5, '太難']]} onChange={setDifficulty} />
                    <fieldset className="feedback-question"><legend>最需要加強</legend><div className="choice-group">
                      {[[ '', '沒有特別'], ['vocabulary', '單字'], ['grammar', '文法'], ['reading', '閱讀'], ['writing', '寫作'], ['mixed', '多個部分']].map(([value, label]) => <label className="choice-chip" key={value}><input type="radio" name={`reader-weak-area-${projection.material_id}`} value={value} checked={weakArea === value} onChange={() => setWeakArea(value)} /><span>{label}</span></label>)}
                    </div></fieldset>
                    <button className="feedback-detail-trigger" type="button" aria-expanded={feedbackDetailsOpen} aria-controls={`reader-observations-${projection.material_id}`} onClick={() => setFeedbackDetailsOpen((open) => !open)}>補充其他觀察（選填）<span aria-hidden="true">{feedbackDetailsOpen ? '收起 ⌃' : '展開 ⌄'}</span></button>
                    <Reveal open={feedbackDetailsOpen} id={`reader-observations-${projection.material_id}`}>
                    <label>其他觀察（選填）
                      <textarea maxLength={2000} value={comments} onChange={(event) => setComments(event.target.value)} />
                    </label>
                    </Reveal>
                    <div className="feedback-submit-row">
                      <button
                        className="button button-secondary"
                        type="button"
                        aria-describedby={missingFields.length > 0 ? readerMissingHintId : undefined}
                        disabled={actionBusy || !feedbackReady || reportedCompletion === null}
                        onClick={() => void saveOptionalFeedback()}
                      >
                        儲存回饋
                      </button>
                      <MissingFeedbackHint hintId={readerMissingHintId} missingFields={missingFields} />
                    </div>
                  </fieldset>
                )
              })()}
              <button className="button button-quiet" type="button" disabled={actionBusy} onClick={() => { setFeedbackChoice('closed'); requestAnimationFrame(() => feedbackTrigger.current?.focus()) }}>稍後再填</button>
            </div>}
            </Reveal>
          </>
        )}
        {actionError && <p className="notice notice-error" role="alert">{actionError}</p>}
      </section>

      {/* Footer Navigation */}
      <div style={{ textAlign: 'center', marginTop: 'var(--space-6)' }}>
        <a className="text-link button-link scoped-material-nav-link" href="/dashboard" onClick={handleInternalLink}>
          ← 查看所有教材與學習紀錄
        </a>
      </div>
    </div>
  )
}
