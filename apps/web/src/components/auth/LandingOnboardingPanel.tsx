import { useEffect, useRef, useState, type FormEvent } from 'react'
import { OnboardingLayout } from '../onboarding/OnboardingLayout'
import { AboutStep } from '../onboarding/steps/AboutStep'
import { EmailAuthPanel } from './EmailAuthPanel'
import { SocialAuthButtons } from './SocialAuthButtons'
import { Week1FastProgress } from '../materials/Week1FastProgress'
import { getAnonymousId, trackChildFormStart } from '../../lib/analytics'
import { startLandingOnboarding, type LandingOnboardingStartStatus } from '../../lib/landing-onboarding-start'
import { emptyProfileDraft, MIN_WEEKLY_MINUTES, MAX_WEEKLY_MINUTES, readDraft, saveDraft, validateProfileStep, type ProfileDraft } from '../../lib/profile-form'
import { levels } from '../onboarding/step-types'
import {
  clearWeek1ProgressToken,
  readAnonymousWeek1Progress,
  readWeek1ProgressToken,
  saveWeek1ProgressToken,
  type Week1Progress,
} from '../../lib/week1-progress'
import '../../styles/onboarding-refinement.css'
import '../../styles/landing-onboarding.css'

const LANDING_DRAFT_KEY = 'paper-english:landing-profile-draft'

export const LANDING_TOTAL_STEPS = 2

const stepMeta = [
  ['孩子的程度與興趣', '選個最接近的起點，日後都能調整。'],
  ['選擇家長登入方式', '可選 LINE、Google 或 Email。若已有帳號，請用原本的方式登入。'],
] as const

type PanelMode = 'profile' | 'email' | 'existing' | 'submitted'

export type LandingOnboardingPanelProps = {
  onSwitchToLogin?: () => void
}

export function LandingOnboardingPanel({ onSwitchToLogin }: LandingOnboardingPanelProps = {}) {
  const [mode, setMode] = useState<PanelMode>('profile')
  const [step, setStep] = useState(1)
  const [draft, setDraft] = useState<ProfileDraft>(() => readDraft(LANDING_DRAFT_KEY) ?? emptyProfileDraft)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [submissionStatus, setSubmissionStatus] = useState<LandingOnboardingStartStatus | null>(null)
  const [week1Progress, setWeek1Progress] = useState<Week1Progress | null>(null)
  const [notice, setNotice] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (mode !== 'submitted' || submissionStatus !== 'accepted') return
    const token = readWeek1ProgressToken()
    if (!token) return

    const startedAt = Date.now()
    let cancelled = false
    let inFlight = false
    let timer: number | null = null

    const nextDelay = () => {
      const elapsed = Date.now() - startedAt
      if (elapsed < 30_000) return 2_000
      if (elapsed < 180_000) return 5_000
      return 10_000
    }

    const schedule = () => {
      if (cancelled) return
      timer = window.setTimeout(() => {
        timer = null
        void poll()
      }, nextDelay())
    }

    const poll = async () => {
      if (cancelled || inFlight) return
      if (Date.now() - startedAt >= 2 * 60 * 60 * 1000) {
        clearWeek1ProgressToken()
        return
      }
      if (document.hidden) return

      inFlight = true
      try {
        const progress = await readAnonymousWeek1Progress(token)
        if (!cancelled && progress) {
          setWeek1Progress(progress)
          if (progress.ready) {
            clearWeek1ProgressToken()
            return
          }
        }
      } catch {
        // Keep the last confirmed stage through an intermittent network failure.
      } finally {
        inFlight = false
      }
      schedule()
    }

    void poll()
    const onVisibility = () => {
      if (!document.hidden && !cancelled && timer === null && !inFlight) void poll()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      if (timer !== null) window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [mode, submissionStatus])

  useEffect(() => {
    if (step === LANDING_TOTAL_STEPS) {
      window.requestAnimationFrame(() => {
        document.getElementById('landing-onboarding-email')?.focus({ preventScroll: true })
      })
    }
  }, [step])

  function markStarted() {
    if (started.current) return
    started.current = true
    trackChildFormStart({ flow: 'landing_onboarding' })
  }

  function scrollToCard() {
    if (typeof window === 'undefined') return
    window.requestAnimationFrame(() => {
      const card = document.getElementById('onboarding') ?? document.querySelector('.landing-onboarding-card')
      card?.scrollIntoView({ behavior: 'auto', block: 'start' })
    })
  }

  function update(patch: Partial<ProfileDraft>) {
    markStarted()
    setDraft((current) => {
      const next = { ...current, ...patch }
      saveDraft(LANDING_DRAFT_KEY, next)
      return next
    })
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in patch))))
  }

  function next() {
    markStarted()
    if (step === 1) {
      const nextErrors = validateProfileStep(1, draft)
      if (draft.weeklyMinutes < MIN_WEEKLY_MINUTES || draft.weeklyMinutes > MAX_WEEKLY_MINUTES) {
        nextErrors.weeklyMinutes = '每週時間請填 30 到 240 分鐘。'
      }
      setErrors(nextErrors)
      if (Object.keys(nextErrors).length > 0) return
    }
    if (step < LANDING_TOTAL_STEPS) {
      const nextStep = Math.min(LANDING_TOTAL_STEPS, step + 1)
      setStep(nextStep)
      if (nextStep === LANDING_TOTAL_STEPS) setMode('email')
      scrollToCard()
    }
  }

  function prev() {
    if (step > 1) {
      const prevStep = step - 1
      setStep(prevStep)
      if (prevStep < LANDING_TOTAL_STEPS) setMode('profile')
      scrollToCard()
    }
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || mode === 'submitted') return
    if (!email.trim()) return
    setBusy(true)
    setNotice(null)
    try {
      const result = await startLandingOnboarding({
        email: email.trim(),
        draft,
        anonymousId: getAnonymousId(),
        redirectOrigin: window.location.origin,
      })

      setSubmissionStatus(result.status)
      clearWeek1ProgressToken()
      setWeek1Progress(result.status === 'accepted' ? (result.initialProgress ?? null) : null)
      if (result.status === 'accepted' && result.progressToken && !result.initialProgress?.ready) {
        saveWeek1ProgressToken(result.progressToken)
      }
      setMode('submitted')
    } catch (caught) {
      console.error('Landing onboarding request failed', caught)
      setNotice({ kind: 'error', text: '目前無法送出登入信，請稍後再試。若剛剛已收到 Email，請直接使用最新一封登入信。' })
    } finally {
      setBusy(false)
    }
  }

  if (mode === 'existing') {
    return (
      <div className="landing-onboarding-panel">
        <EmailAuthPanel />
        <button className="text-link" type="button" onClick={() => { setMode('profile'); setStep(1); }}>第一次使用？先填孩子資料</button>
      </div>
    )
  }

  if (mode === 'submitted') {
    const waitlisted = submissionStatus === 'waitlisted'
    return (
      <div className="onboarding-container landing-onboarding-panel">
        <section className="onboarding-success-card" role="status" aria-live="polite">
          <div className="onboarding-badge">紙屬英文 Beta</div>
          <p className="overline">{waitlisted ? '候補已完成' : '登入信已寄出'}</p>
          <h2>{waitlisted ? '候補已登記，登入信已寄出' : week1Progress?.ready ? '第一週教材完成了' : week1Progress?.stage === 'queued' ? '第一週教材已排入製作' : '已收到孩子資料，請查看信箱'}</h2>
          <p>
            {waitlisted
              ? '目前名額已滿，已幫你登記候補。輪到你時我們會寄 Email 通知，不會先開始產生教材。'
              : week1Progress?.ready
                ? '請點開信中的登入連結，立刻就能開始線上作答，或下載列印 A4 PDF 教材。'
                : '請點開信中的登入連結，確認孩子資料並查看教材進度。可以先離開這一頁，不必等候。'}
          </p>
          {waitlisted ? (
            <div className="onboarding-progress-list" aria-label="候補處理進度">
              <div><span className="progress-check">✓</span><strong>孩子資料已收到</strong></div>
              <div><span className="progress-check">✓</span><strong>安全登入信已寄出</strong></div>
            </div>
          ) : (
            week1Progress && <Week1FastProgress progress={week1Progress} />
          )}
          <p className="muted" style={{ fontSize: '0.875rem', marginTop: 'var(--space-3)' }}>
            登入信只用來安全登入，不需要重複送出。若收件匣沒看到，請先檢查垃圾郵件或促銷分類。
          </p>
          <div className="onboarding-actions">
            <button className="button button-secondary" type="button" onClick={() => setMode('existing')}>已有信？前往登入</button>
          </div>
        </section>
      </div>
    )
  }

  const [title, description] = stepMeta[step - 1] ?? stepMeta[0]

  return (
    <div className="onboarding-container landing-onboarding-panel">
      <div className="landing-step-kicker">第一週免費　/　{step === 1 ? '第一次使用？先填孩子資料' : '家長確認'}</div>
      <OnboardingLayout
        step={step}
        totalSteps={LANDING_TOTAL_STEPS}
        title={title}
        description={description}
        actions={
          <>
            {step > 1 && (
              <button
                className="button button-secondary"
                type="button"
                disabled={busy}
                onClick={prev}
              >
                上一步
              </button>
            )}
            {step === LANDING_TOTAL_STEPS ? (
              <button
                className="button button-primary"
                type="submit"
                form="landing-email-form"
                disabled={busy}
              >
                {busy ? '正在送出…' : '開始準備第一週教材'}
              </button>
            ) : (
              <button className="button button-primary" type="button" onClick={next}>
                下一步，選擇登入方式 →
              </button>
            )}
          </>
        }
      >
        {step === LANDING_TOTAL_STEPS ? (
          <div className="onboarding-step-content">
            <div className="landing-draft-summary-pill" style={{
              background: 'var(--surface-sunken, #f8fafc)',
              border: '1px solid var(--border-subtle, #e2e8f0)',
              borderRadius: 'var(--radius-md, 8px)',
              padding: '12px 16px',
              marginBottom: '16px',
            }}>
              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                為 {draft.displayName || '孩子'} 製作專屬教材
              </div>
              <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {draft.gradeStage === 'incoming_grade_7' ? '即將升國一' : `國${['一','二','三'][draft.grade - 7]}`} ·{' '}
                {draft.baselineLevel ? levels.find((l) => l.value === draft.baselineLevel)?.label : '自適應起點'} ·{' '}
                主題：{draft.favoriteStories || (draft.interests && draft.interests.length > 0 ? draft.interests.join('、') : '綜合探索')}
              </div>
            </div>
            <SocialAuthButtons
              mode="landing_onboarding"
              draft={draft}
              returnPath="/dashboard"
              lineLabel="用 LINE 一鍵登入並開始製作第一週教材"
              googleLabel="使用 Google 帳號繼續"
              dividerLabel="或改用 Email 接收連結"
              disabled={busy}
            />
            <form id="landing-email-form" onSubmit={submitEmail} className="landing-email-step-form">
              <label className="field-group" htmlFor="landing-onboarding-email">
                <span className="field-title">家長 Email <small className="field-hint">接收每週教材與安全登入連結</small></span>
                <input
                  id="landing-onboarding-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="parent@example.com"
                  disabled={busy}
                />
              </label>
              <p className="auth-legal-consent">
                點擊送出即代表您已審閱並同意紙屬英文的 <a href="/terms" target="_blank" rel="noreferrer">服務條款</a> 與 <a href="/privacy" target="_blank" rel="noreferrer">隱私權政策</a>。
              </p>
            </form>
            {notice && <p className={`notice notice-${notice.kind}`} role="status">{notice.text}</p>}
          </div>
        ) : (
          <AboutStep
            draft={draft}
            errors={errors}
            update={update}
            showExpressInterests={true}
            onAutoAdvance={next}
          />
        )}
      </OnboardingLayout>
      <div className="landing-onboarding-returning-hint" style={{ marginTop: 'var(--space-4)', textAlign: 'center' }}>
        <span className="muted" style={{ fontSize: '0.875rem' }}>已經幫孩子建立過檔案？</span>{' '}
        <button
          type="button"
          className="button-link text-link"
          style={{ fontSize: '0.875rem' }}
          onClick={onSwitchToLogin || (() => setMode('existing'))}
        >
          點此登入查看教材 →
        </button>
      </div>
    </div>
  )
}
