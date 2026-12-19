import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AppShell } from '../components/layout/AppShell'
import { PublicHeader } from '../components/layout/PublicHeader'
import { PublicFooter } from '../components/layout/PublicFooter'
import { navigate } from '../app/use-route'
import { saveDraft } from '../lib/profile-form'
import { startGoogleAuth, startLineAuth } from '../lib/social-auth'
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

  async function handleStart() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const started = await startPublicCheckup(gradeStage)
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
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setError('送出答案時遇到一點問題，請再按一次就好，剛剛選的答案都有留著。')
    } finally {
      setBusy(false)
    }
  }

  function advanceWithAnswer(answer: CheckupAnswerInput) {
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
      setHookError('Google 登入暫時連不上，請再試一次。')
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
    saveDraft(LANDING_DRAFT_KEY, draft)
    trackCheckupToOnboardingClick({ method: 'signed_in_child_new', grade_stage: draft.gradeStage })
    navigate('/children/new')
  }

  async function handleCopyShareLink() {
    if (!result) return
    const shareUrl = buildCheckupShareUrl()
    const shareText = buildCheckupShareText(result, shareUrl)
    trackCheckupShareClick({ channel: 'copy_link', grade_stage: result.gradeStage })
    try {
      await navigator.clipboard.writeText(shareText)
      setCopyFeedback('已複製分享文字與連結！')
    } catch {
      setCopyFeedback(`複製這裡分享：${shareUrl}`)
    }
  }

  const currentItem = items[currentIndex] ?? null
  const isIntro = !result && (!sessionToken || items.length === 0)
  const isQuiz = !result && Boolean(sessionToken && currentItem)

  const shareUrl = result ? buildCheckupShareUrl() : ''
  const shareText = result ? buildCheckupShareText(result, shareUrl) : ''
  const lineShareHref = result ? buildLineShareUrl(shareText) : '#'

  return (
    <AppShell className="checkup-page" header={<PublicHeader />}>
      <main className="checkup-shell">
        {isIntro && (
          <section className="checkup-card" aria-labelledby="checkup-intro-title">
            <p className="checkup-eyebrow">免費・免註冊 · 約 3 分鐘</p>
            <h1 id="checkup-intro-title" className="checkup-title">
              3 分鐘國中英文弱點體檢
            </h1>
            <p className="checkup-subtitle">
              不用註冊、不用先填 Email。選好孩子現在的階段，做完 8 題精選會考方向小題，馬上就能看懂接下來最值得先補哪裡。
            </p>

            <ul className="checkup-reassurance-list" aria-label="體檢特色">
              <li><span className="checkup-reassurance-dot" aria-hidden="true" />8 題單選（2 題單字・3 題文法・3 題短文閱讀），手機點一點就能完成</li>
              <li><span className="checkup-reassurance-dot" aria-hidden="true" />不用註冊，做完立刻看到用白話寫的重點報告</li>
              <li><span className="checkup-reassurance-dot" aria-hidden="true" />幫你避開亂寫題海，先找出最省力的第一步</li>
            </ul>

            <p className="checkup-section-label">孩子目前在哪個階段？</p>
            <div className="checkup-grade-grid" role="radiogroup" aria-label="選擇就學階段">
              {CHECKUP_GRADE_OPTIONS.map((option) => {
                const selected = gradeStage === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`checkup-grade-btn${selected ? ' is-selected' : ''}`}
                    onClick={() => setGradeStage(option.value)}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.hint}</span>
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              className="checkup-primary-btn"
              disabled={busy}
              onClick={() => void handleStart()}
            >
              {busy ? '正在準備題目…' : '開始 3 分鐘弱點體檢'}
            </button>

            {error && <p className="checkup-error" role="alert">{error}</p>}
          </section>
        )}

        {isQuiz && currentItem && (
          <section className="checkup-card" aria-live="polite">
            <div className="checkup-progress-head">
              <span>第 {currentIndex + 1} / {items.length} 題 · 約 2 分鐘</span>
              <span>{CHECKUP_GRADE_OPTIONS.find((o) => o.value === gradeStage)?.label}</span>
            </div>
            <div className="checkup-progress-track" aria-hidden="true">
              <div
                className="checkup-progress-fill"
                style={{ width: `${Math.round(((currentIndex + 1) / items.length) * 100)}%` }}
              />
            </div>

            <span className="checkup-domain-tag">{domainHintLabel(currentItem.domain)}</span>

            {currentItem.passage && (
              <div className="checkup-passage">
                <div className="checkup-passage-head">
                  <strong>短文：{currentItem.passage.title}</strong>
                  <button
                    type="button"
                    className="checkup-passage-toggle"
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
                    disabled={busy}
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

            <div className="checkup-question-footer">
              <button
                type="button"
                className="checkup-text-btn"
                disabled={currentIndex === 0 || busy}
                onClick={() => setCurrentIndex((idx) => Math.max(0, idx - 1))}
              >
                ← 回上一題
              </button>
              <button
                type="button"
                className="checkup-text-btn"
                disabled={busy}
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

            {busy && <p className="checkup-subtitle" style={{ marginTop: 12, marginBottom: 0 }}>正在整理報告…</p>}
            {error && <p className="checkup-error" role="alert">{error}</p>}
          </section>
        )}

        {result && (
          <section className="checkup-card" aria-labelledby="checkup-result-title">
            <p className="checkup-eyebrow">{result.gradeStageLabelZh} · 弱點體檢報告</p>
            <h1 id="checkup-result-title" className="checkup-title">
              {result.overallHeadlineZh}
            </h1>

            <div className="checkup-score-banner">
              <strong>答對 {result.correctCount} / {result.totalItems} 題</strong>
              <p>{result.overallSummaryZh}</p>
            </div>

            <p className="checkup-section-label">三大塊目前的狀態</p>
            <div className="checkup-domains">
              {result.domainSummaries.map((domain) => {
                const pct = Math.round((domain.correct / domain.total) * 100)
                return (
                  <div key={domain.domain} className="checkup-domain-row">
                    <div className="checkup-domain-head">
                      <strong>{domain.labelZh}</strong>
                      <span className={`checkup-status-badge is-${domain.status}`}>
                        {domain.statusLabelZh}
                      </span>
                    </div>
                    <div className="checkup-bar-track" aria-hidden="true">
                      <div
                        className={`checkup-bar-fill is-${domain.status}`}
                        style={{ width: `${Math.max(pct, 6)}%` }}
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

            {result.focusSkills.length > 0 && (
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
              <p>覺得不錯的話，分享給其他家長一起測測看（不會包含孩子的名字）</p>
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
                <p style={{ marginTop: 8, marginBottom: 0, color: '#173f35', fontWeight: 600 }}>
                  {copyFeedback}
                </p>
              )}
            </div>

            <div className="checkup-hook-card">
              <h2>
                {result.focusSkills.length > 0
                  ? `想用孩子喜歡的題材，幫他把「${result.focusSkills.map((s) => s.skillLabelZh).join('、')}」補起來嗎？`
                  : '想用孩子喜歡的題材，幫他做出下一份挑戰教材嗎？'}
              </h2>
              <p>
                不用重填程度，這份結果會直接帶入。第一份專屬教材完全免費、免綁卡，不自動扣款。
              </p>

              {session ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  <button
                    type="button"
                    className="checkup-primary-btn"
                    onClick={handleSignedInNewChild}
                  >
                    用這份結果新增孩子資料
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

                  <button
                    type="button"
                    className="checkup-primary-btn checkup-line-btn"
                    disabled={hookBusy}
                    onClick={() => void handleLineOnboarding()}
                  >
                    {hookBusy ? '正在前往登入…' : '用 LINE 一鍵免費領取專屬教材'}
                  </button>

                  {hookError && <p className="checkup-error" role="alert">{hookError}</p>}

                  <div className="checkup-alt-auth">
                    <button type="button" onClick={() => void handleGoogleOnboarding()}>
                      改用 Google 領取
                    </button>
                    <button type="button" onClick={handleEmailOnboarding}>
                      改用 Email 領取
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="checkup-retake-row">
              <button type="button" className="checkup-text-btn" onClick={handleReset}>
                再做一次體檢
              </button>
            </div>
          </section>
        )}
      </main>
      <PublicFooter />
    </AppShell>
  )
}
