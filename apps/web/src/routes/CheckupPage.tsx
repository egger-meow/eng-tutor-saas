import { storyArt } from '../illustrations/stories'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useResetOnPageReturn } from '../hooks/use-reset-on-page-return'
import { AppShell } from '../components/layout/AppShell'
import { PublicHeader } from '../components/layout/PublicHeader'
import { PublicFooter } from '../components/layout/PublicFooter'
import { navigate } from '../app/use-route'
import { useEnrollmentState, getEnrollmentCta } from '../lib/enrollment'
import { saveDraft } from '../lib/profile-form'
import { isLineInAppBrowser, startGoogleAuth, startLineAuth } from '../lib/social-auth'
import {
  trackCheckupComplete,
  trackCheckupShareClick,
  trackCheckupStart,
  trackCheckupToOnboardingClick,
  trackCheckupView,
} from '../lib/analytics'
import {
  CHECKUP_GRADE_OPTIONS,
  CHECKUP_INTEREST_CHIPS,
  buildCheckupShareText,
  buildCheckupShareUrl,
  buildLineShareUrl,
  buildProfileDraftFromCheckup,
  readPersistedCheckup,
  savePersistedCheckup,
  startPublicCheckup,
  submitPublicCheckup,
  type CheckupAnswerInput,
  type CheckupClientItem,
  type CheckupGradeStage,
  type CheckupResultSummary,
} from '../lib/public-checkup'
import '../styles/checkup.css'

const LANDING_DRAFT_KEY = 'paper-english:landing-profile-draft'

type CheckupPageProps = {
  session?: Session | null
}

function domainHintLabel(domain: CheckupClientItem['domain']): string {
  if (domain === 'vocabulary') return '單字小題'
  if (domain === 'grammar') return '文法小題'
  return '短文閱讀'
}

export function CheckupPage({ session = null }: CheckupPageProps) {
  const { state: enrollment, error: enrollmentError } = useEnrollmentState()
  const { isWaitlist } = getEnrollmentCta(enrollment, enrollmentError)
  const questionHead = useRef<HTMLDivElement>(null)
  const resultHead = useRef<HTMLHeadingElement>(null)
  const [expired, setExpired] = useState(false)
  const [gradeStage, setGradeStage] = useState<CheckupGradeStage>('grade_7')
  const [sessionToken, setSessionToken] = useState<string | null>(null)
  const [items, setItems] = useState<CheckupClientItem[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, CheckupAnswerInput>>({})
  const [result, setResult] = useState<CheckupResultSummary | null>(null)
  const [passageOpen, setPassageOpen] = useState(true)
  const [reviewOpen, setReviewOpen] = useState(false)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copyFeedback, setCopyFeedback] = useState('')

  // 2-field conversion hook state
  const [nickname, setNickname] = useState('')
  const [selectedInterests, setSelectedInterests] = useState<string[]>([])
  const [customInterest, setCustomInterest] = useState('')
  const [hookError, setHookError] = useState('')
  const [hookBusy, setHookBusy] = useState(false)

  const resetHookBusy = useCallback(() => setHookBusy(false), [])
  useResetOnPageReturn(resetHookBusy)

  useEffect(() => {
    trackCheckupView()
    const saved = readPersistedCheckup()
    if (saved) {
      setGradeStage(saved.gradeStage)
      setSessionToken(saved.sessionToken)
      setItems(saved.items)
      setCurrentIndex(Math.min(saved.currentIndex, Math.max(saved.items.length - 1, 0)))
      setAnswers(saved.answers ?? {})
      setResult(saved.result ?? null)
    }
  }, [])

  useEffect(() => {
    if (!sessionToken || items.length === 0) return
    savePersistedCheckup({
      sessionToken,
      gradeStage,
      items,
      currentIndex,
      answers,
      result,
    })
  }, [sessionToken, gradeStage, items, currentIndex, answers, result])

  useEffect(() => {
    if (!sessionToken) return
    const heading = result ? resultHead.current : questionHead.current
    heading?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [currentIndex, result, sessionToken])

  async function handleStart() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const started = await startPublicCheckup(gradeStage)
      setGradeStage(started.gradeStage)
      setSessionToken(started.sessionToken)
      setItems(started.items)
      setCurrentIndex(0)
      setAnswers({})
      setResult(null)
      setPassageOpen(true)
      setReviewOpen(false)
      trackCheckupStart({ grade_stage: gradeStage })
    } catch {
      setError('題目暫時載入失敗，請再點一次試試看。')
    } finally {
      setBusy(false)
    }
  }

  async function finishCheckup(nextAnswers: Record<string, CheckupAnswerInput>) {
    if (!sessionToken || busy) return
    setBusy(true)
    setError('')
    try {
      const orderedResponses: CheckupAnswerInput[] = items.map((item) => {
        const entry = nextAnswers[item.id]
        if (!entry) return { itemId: item.id, choiceId: null, skipped: true }
        return entry
      })
      const summary = await submitPublicCheckup(sessionToken, orderedResponses)
      setResult(summary)
      trackCheckupComplete({
        grade_stage: summary.gradeStage,
        correct_count: summary.correctCount,
        total_items: summary.totalItems,
        skipped_count: summary.skippedCount,
      })
    } catch (cause) {
      const ended = cause instanceof Error && ['session_expired', 'session_not_found'].includes(cause.message)
      setExpired(ended)
      setError(ended ? '這份體檢已過期，請重新開始。' : '暫時無法送出。已保留作答，連線恢復後可再試一次。')
    } finally {
      setBusy(false)
    }
  }

  function advanceWithAnswer(answer: CheckupAnswerInput) {
    if (busy || expired) return
    setError('')
    setPassageOpen(true)
    const nextAnswers = { ...answers, [answer.itemId]: answer }
    setAnswers(nextAnswers)
    if (currentIndex + 1 < items.length) {
      setCurrentIndex(currentIndex + 1)
    } else {
      void finishCheckup(nextAnswers)
    }
  }

  function handleReset() {
    savePersistedCheckup(null)
    setSessionToken(null)
    setItems([])
    setCurrentIndex(0)
    setAnswers({})
    setResult(null)
    setError('')
    setReviewOpen(false)
    setCopyFeedback('')
    setExpired(false)
    setNickname('')
    setSelectedInterests([])
    setCustomInterest('')
    setHookError('')
    setPassageOpen(true)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function toggleInterest(chip: string) {
    setSelectedInterests((prev) =>
      prev.includes(chip) ? prev.filter((item) => item !== chip) : [...prev, chip],
    )
  }

  function collectInterests(): string[] {
    const custom = customInterest.trim()
    return custom ? [...selectedInterests, custom] : selectedInterests
  }

  function prepareDraftOrFail() {
    if (!result) return null
    if (!nickname.trim()) {
      setHookError('幫孩子填一個小暱稱就好（不用本名喔）')
      return null
    }
    setHookError('')
    return buildProfileDraftFromCheckup(result, nickname, collectInterests())
  }

  async function handleLineOnboarding() {
    const draft = prepareDraftOrFail()
    if (!draft || hookBusy) return
    setHookBusy(true)
    saveDraft(LANDING_DRAFT_KEY, draft)
    trackCheckupToOnboardingClick({ method: 'line', grade_stage: draft.gradeStage })
    try {
      await startLineAuth({
        flow: 'landing_onboarding',
        returnPath: '/dashboard',
        draft,
      })
    } catch {
      setHookError('LINE 登入暫時連不上，也可以先改用 Google 或 Email 領取喔。')
      setHookBusy(false)
    }
  }

  async function handleGoogleOnboarding() {
    const draft = prepareDraftOrFail()
    if (!draft || hookBusy) return
    setHookBusy(true)
    saveDraft(LANDING_DRAFT_KEY, draft)
    trackCheckupToOnboardingClick({ method: 'google', grade_stage: draft.gradeStage })
    try {
      await startGoogleAuth('/dashboard')
    } catch {
      setHookError(
        isLineInAppBrowser()
          ? '在 LINE 內建瀏覽器無法啟動 Google 登入，建議直接點「用 LINE 登入並帶入體檢結果」，或點右上角「⋯ → 在預設瀏覽器開啟」再試。'
          : 'Google 登入暫時連不上，請再試一次。',
      )
      setHookBusy(false)
    }
  }

  function handleEmailOnboarding() {
    const draft = prepareDraftOrFail()
    if (!draft) return
    saveDraft(LANDING_DRAFT_KEY, draft)
    trackCheckupToOnboardingClick({ method: 'email', grade_stage: draft.gradeStage })
    navigate('/#onboarding')
  }

  function handleSignedInNewChild() {
    if (!result) return
    const draft = buildProfileDraftFromCheckup(
      result,
      nickname.trim() || '我的孩子',
      collectInterests(),
    )
    saveDraft('paper-english:profile-draft:new', draft)
    trackCheckupToOnboardingClick({ method: 'signed_in_child_new', grade_stage: draft.gradeStage })
    navigate('/children/new')
  }

  async function handleCopyShareLink() {
    if (!result) return
    const shareUrl = buildCheckupShareUrl()
    trackCheckupShareClick({ channel: 'copy_link', grade_stage: result.gradeStage })
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopyFeedback('已複製體檢連結。')
    } catch {
      setCopyFeedback(`複製這裡分享：${shareUrl}`)
    }
  }

  const currentItem = items[currentIndex] ?? null
  const isIntro = !result && (!sessionToken || items.length === 0)
  const isQuiz = !result && Boolean(sessionToken && currentItem)

  const shareUrl = result ? buildCheckupShareUrl() : ''
  const shareText = result ? buildCheckupShareText(shareUrl) : ''
  const lineShareHref = result ? buildLineShareUrl(shareText) : '#'

  return (
    <AppShell className="checkup-page" header={<PublicHeader enrollment={enrollment} enrollmentError={enrollmentError} />}>
      <div className="checkup-shell">
        {isIntro && (
          <section className="checkup-intro" aria-labelledby="checkup-intro-title">
            <div className="checkup-cover">
              <p className="checkup-eyebrow">免費體檢　/　不用註冊</p>
              <h1 id="checkup-intro-title">3 分鐘<span>國中英文</span><span>弱點體檢</span></h1>
              <p>做完 8 題，看看孩子可以先練什麼。每題都能跳過，沒有倒數計時。</p>
              <img src={storyArt['deep-blue']} width="720" height="300" alt="" />
              <ul aria-label="體檢題型">
                <li>單字 <b>2</b> 題</li><li>文法 <b>3</b> 題</li><li>閱讀 <b>3</b> 題</li>
              </ul>
            </div>
            <div className="checkup-start">
              <fieldset disabled={busy}>
                <legend>孩子目前在哪個階段？</legend>
                <div className="checkup-grade-grid">
                  {CHECKUP_GRADE_OPTIONS.map(option => (
                    <label key={option.value} className="checkup-grade-btn">
                      <input type="radio" name="stage" value={option.value}
                        checked={gradeStage === option.value} onChange={() => setGradeStage(option.value)} />
                      <strong>{option.label}</strong>
                      <span>{option.hint}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <button type="button" className="checkup-primary-btn" disabled={busy} onClick={() => void handleStart()}>
                {busy ? '正在準備題目…' : '開始 3 分鐘弱點體檢'}
              </button>
              {error && <p className="checkup-error" role="alert">{error}</p>}
              <p>結果只供練習參考，無法預測會考成績。</p>
            </div>
          </section>
        )}

        {isQuiz && currentItem && (
          <section className="checkup-card checkup-quiz" aria-label="體檢作答">
            <div ref={questionHead} tabIndex={-1} className="checkup-progress-head">
              <span>第 {currentIndex + 1} / {items.length} 題</span>
              <span>{CHECKUP_GRADE_OPTIONS.find((o) => o.value === gradeStage)?.label}</span>
            </div>
            <div className="checkup-progress-track" aria-hidden="true">
              <div
                className="checkup-progress-fill"
                style={{ transform: `scaleX(${(currentIndex + 1) / items.length})` }}
              />
            </div>

            <div className="checkup-question" key={currentItem.id}>
              <span className="checkup-domain-tag">{domainHintLabel(currentItem.domain)}</span>

              {currentItem.passage && (
                <div className="checkup-passage">
                  <div className="checkup-passage-head">
                    <strong>短文：{currentItem.passage.title}</strong>
                    <button
                      type="button"
                      className="checkup-passage-toggle"
                      aria-expanded={passageOpen}
                      onClick={() => setPassageOpen((open) => !open)}
                    >
                      {passageOpen ? '先收起來' : '展開短文'}
                    </button>
                  </div>
                  {passageOpen && (
                    <p className="checkup-passage-body">{currentItem.passage.content}</p>
                  )}
                </div>
              )}

              <h2 className="checkup-prompt">{currentItem.prompt}</h2>

              <div className="checkup-options">
                {currentItem.choices.map((choice) => {
                  const isSelected = answers[currentItem.id]?.choiceId === choice.id && !answers[currentItem.id]?.skipped
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      className={`checkup-option-btn${isSelected ? ' is-selected' : ''}`}
                      disabled={busy || expired}
                      aria-pressed={isSelected}
                      onClick={() =>
                        advanceWithAnswer({
                          itemId: currentItem.id,
                          choiceId: choice.id,
                          skipped: false,
                        })
                      }
                    >
                      <span className="checkup-option-key">{choice.id}</span>
                      <span>{choice.text}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="checkup-question-footer">
              <button
                type="button"
                className="checkup-text-btn"
                disabled={currentIndex === 0 || busy || expired}
                onClick={() => { setError(''); setPassageOpen(true); setCurrentIndex(idx => Math.max(0, idx - 1)) }}
              >
                ← 回上一題
              </button>
              <button
                type="button"
                className="checkup-text-btn"
                disabled={busy || expired}
                onClick={() =>
                  advanceWithAnswer({
                    itemId: currentItem.id,
                    choiceId: null,
                    skipped: true,
                  })
                }
              >
                不太確定，先跳過 →
              </button>
            </div>

            {error && !busy && (expired
              ? <button type="button" className="checkup-primary-btn" onClick={handleReset}>重新開始體檢</button>
              : <button type="button" className="checkup-primary-btn" onClick={() => void finishCheckup(answers)}>重新送出答案</button>
            )}
            {busy && <p role="status" className="checkup-subtitle" style={{ marginTop: 12, marginBottom: 0 }}>正在整理報告…</p>}
            {error && <p className="checkup-error" role="alert">{error}</p>}
          </section>
        )}

        {result && (
          <section className="checkup-card" aria-labelledby="checkup-result-title">
            <p className="checkup-eyebrow">{result.gradeStageLabelZh} · 弱點體檢報告</p>
            <h1 ref={resultHead} tabIndex={-1} id="checkup-result-title" className="checkup-title">
              {result.skippedCount === result.totalItems ? '這次都跳過了，還看不出練習方向。' : result.overallHeadlineZh}
            </h1>

            <div className="checkup-score-banner">
              <strong>答對 {result.correctCount} / {result.totalItems} 題</strong>
              <p>{result.skippedCount === result.totalItems ? '可以先看看下方檢討，再試一次。' : result.overallSummaryZh}</p>
            </div>

            <p className="checkup-section-label">各題型作答情況</p>
            <div className="checkup-domains">
              {result.domainSummaries.map((domain) => {
                const pct = Math.round((domain.correct / domain.total) * 100)
                return (
                  <div key={domain.domain} className="checkup-domain-row">
                    <div className="checkup-domain-head">
                      <strong>{domain.labelZh}</strong>
                      <span className={`checkup-status-badge is-${domain.status}`}>
                        {domain.total === domain.skipped ? '尚未作答' : domain.statusLabelZh}
                      </span>
                    </div>
                    <div className="checkup-bar-track" aria-hidden="true">
                      <div
                        className={`checkup-bar-fill is-${domain.status}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="checkup-domain-meta">
                      答對 {domain.correct} / {domain.total} 題
                      {domain.skipped > 0 ? `（跳過 ${domain.skipped} 題）` : ''}
                    </span>
                  </div>
                )
              })}
            </div>

            {result.skippedCount < result.totalItems && result.focusSkills.length > 0 && (
              <>
                <p className="checkup-section-label">接下來最值得先練的重點</p>
                <div className="checkup-focus-list">
                  {result.focusSkills.map((focus) => (
                    <div key={focus.skill} className="checkup-focus-item">
                      <strong>{focus.domainLabelZh}・{focus.skillLabelZh}</strong>
                      <p>{focus.tipZh}</p>
                    </div>
                  ))}
                </div>
              </>
            )}

            <button
              type="button"
              className="checkup-secondary-btn"
              aria-expanded={reviewOpen}
              onClick={() => setReviewOpen((open) => !open)}
            >
              {reviewOpen ? '收起逐題檢討' : '看看哪幾題卡住了（展開檢討）'}
            </button>

            {reviewOpen && (
              <div className="checkup-review-list">
                {result.itemReviews.map((review) => (
                  <div
                    key={review.itemId}
                    className={`checkup-review-item${review.isCorrect ? '' : ' is-wrong'}`}
                  >
                    <div className="checkup-review-item-head">
                      <span>第 {review.order} 題 · {review.domainLabelZh}（{review.skillLabelZh}）</span>
                      <span>{review.isCorrect ? '✓ 答對' : review.skipped ? '已跳過' : '再練一下'}</span>
                    </div>
                    <p className="checkup-review-prompt">{review.prompt}</p>
                    <p className="checkup-review-answers">
                      {!review.skipped && review.selectedChoiceId && (
                        <>孩子選了：{review.selectedChoiceId}. {review.selectedChoiceText ?? ''} · </>
                      )}
                      參考答案：<strong>{review.correctChoiceId}. {review.correctChoiceText}</strong>
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="checkup-share-box">
              <p>邀請朋友試做。只分享體檢入口，不會附上孩子的成績或弱項。</p>
              <div className="checkup-share-actions">
                <a
                  className="checkup-secondary-btn"
                  href={lineShareHref}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() =>
                    trackCheckupShareClick({ channel: 'line', grade_stage: result.gradeStage })
                  }
                >
                  傳給 LINE 好友
                </a>
                <button
                  type="button"
                  className="checkup-secondary-btn"
                  onClick={() => void handleCopyShareLink()}
                >
                  複製連結
                </button>
              </div>
              {copyFeedback && (
                <p role="status" style={{ marginTop: 8, marginBottom: 0, overflowWrap: 'anywhere', color: '#173f35', fontWeight: 600 }}>
                  {copyFeedback}
                </p>
              )}
            </div>

            {result.skippedCount < result.totalItems && <div className="checkup-hook-card">
              <h2>
                {result.focusSkills.length > 0
                  ? `用孩子喜歡的故事，練習「${result.focusSkills[0].skillLabelZh}」`
                  : '用孩子喜歡的故事，開始第一份教材'}
              </h2>
              <p>
                {isWaitlist ? '目前新生需候補，登記不收費。' : '帶入這份結果設定程度。每位孩子第一份教材免費，免綁卡、不自動扣款。'}
              </p>

              {isWaitlist && !session ? <a href="/waitlist" className="checkup-primary-btn">登記候補</a> : session ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  <button
                    type="button"
                    className="checkup-primary-btn"
                    onClick={handleSignedInNewChild}
                  >
                    {isWaitlist ? '帶入結果並填寫候補資料' : '用這份結果新增孩子資料'}
                  </button>
                  <button
                    type="button"
                    className="checkup-secondary-btn"
                    onClick={() => navigate('/assessment')}
                  >
                    前往完整孩子程度診斷
                  </button>
                </div>
              ) : (
                <>
                  <div className="checkup-field">
                    <label htmlFor="checkup-nickname">孩子暱稱（不用本名）</label>
                    <input
                      id="checkup-nickname"
                      type="text"
                      className="checkup-input"
                      placeholder="例如：小明、安安"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      maxLength={80}
                    />
                  </div>

                  <div className="checkup-field">
                    <label htmlFor="checkup-custom-interest">最近喜歡什麼？（點選或自己打）</label>
                    <div className="checkup-chips">
                      {CHECKUP_INTEREST_CHIPS.map((chip) => {
                        const selected = selectedInterests.includes(chip)
                        return (
                          <button
                            key={chip}
                            type="button"
                            className={`checkup-chip${selected ? ' is-selected' : ''}`}
                            aria-pressed={selected}
                            onClick={() => toggleInterest(chip)}
                          >
                            {chip}
                          </button>
                        )
                      })}
                    </div>
                    <input
                      id="checkup-custom-interest"
                      type="text"
                      className="checkup-input"
                      placeholder="也可以自己輸入，例如：F1 賽車、Minecraft"
                      value={customInterest}
                      onChange={(e) => setCustomInterest(e.target.value)}
                      maxLength={100}
                    />
                  </div>

                  <p className="checkup-legal">繼續即表示同意<a href="/terms" target="_blank" rel="noreferrer">服務條款</a>與<a href="/privacy" target="_blank" rel="noreferrer">隱私權政策</a>。</p>
                  <button
                    type="button"
                    className="checkup-primary-btn checkup-line-btn"
                    disabled={hookBusy}
                    onClick={() => void handleLineOnboarding()}
                  >
                    {hookBusy ? '正在前往登入…' : '用 LINE 登入並帶入體檢結果'}
                  </button>

                  {hookError && <p className="checkup-error" role="alert">{hookError}</p>}

                  <div className="checkup-alt-auth">
                    <button type="button" disabled={hookBusy} onClick={() => void handleGoogleOnboarding()}>
                      改用 Google 領取
                    </button>
                    <button type="button" disabled={hookBusy} onClick={handleEmailOnboarding}>
                      改用 Email 領取
                    </button>
                  </div>
                  {isLineInAppBrowser() && (
                    <p className="social-auth-webview-hint" style={{ marginTop: 10 }}>
                      💡 你目前在 LINE 內建瀏覽器中，建議直接點上方「用 LINE 登入並帶入體檢結果」（免輸密碼）；若要使用 Google 登入，請點右上角「⋯ → 在預設瀏覽器開啟」。
                    </p>
                  )}
                </>
              )}
            </div>}

            <div className="checkup-retake-row">
              <button type="button" className="checkup-text-btn" disabled={hookBusy} onClick={handleReset}>
                再做一次體檢
              </button>
            </div>
          </section>
        )}
      </div>
      <PublicFooter />
    </AppShell>
  )
}
