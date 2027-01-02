import { useEffect, useRef, useState } from 'react'
import { MotionConfig, motion, useReducedMotion } from 'framer-motion'
import type { Session } from '@supabase/supabase-js'
import './App.css'
import './styles/beta-trust-ux.css'
import './styles/landing-details.css'
import './styles/ui-primitives.css'
import './styles/child-desk-settings.css'
import './styles/lunar-new-year.css'
import { navigate, useRoute } from './app/use-route'
import { AdditionalChildConfirmation } from './components/auth/AdditionalChildConfirmation'
import { FloatingLineConcierge } from './components/layout/FloatingLineConcierge'
import { LunarNewYearDecor } from './components/festive/LunarNewYearDecor'
import { getActiveSeasonalTheme } from './lib/seasonal-theme'
import { getSupabaseClient } from './lib/supabase'
import { AboutPage } from './routes/AboutPage'
import { ChildOnboardingPage } from './routes/ChildOnboardingPage'
import { ChildProfilePage } from './routes/ChildProfilePage'
import { ChildMaterialsPage } from './routes/ChildMaterialsPage'
import { DashboardPage } from './routes/DashboardPage'
import { GuidePage } from './routes/GuidePage'
import { EmailAuthPanel } from './components/auth/EmailAuthPanel'
import { parentDestination } from './lib/auth-redirect'
import { LandingPage } from './routes/LandingPage'
import { BillingPage } from './routes/BillingPage'
import { ParentSession } from './components/layout/ParentSession'
import { WaitlistPage } from './routes/WaitlistPage'
import { CheckupPage } from './routes/CheckupPage'
import { SamplePage } from './routes/SamplePage'
import { FeedbackPage } from './routes/FeedbackPage'
import { ParentGuideFeedbackPage } from './routes/ParentGuideFeedbackPage'
import { PrivacyPage } from './routes/PrivacyPage'
import { TermsPage } from './routes/TermsPage'
import { RefundPage } from './routes/RefundPage'
import { ScopedMaterialPage } from './routes/ScopedMaterialPage'
import { AuthenticatedMaterialPage } from './routes/AuthenticatedMaterialPage'
import { AnnouncementsPage } from './routes/AnnouncementsPage'
import { AnnouncementDetailPage } from './routes/AnnouncementDetailPage'
import { ChildAssessmentPage } from './routes/ChildAssessmentPage'
import { AssessmentHubPage } from './routes/AssessmentHubPage'
import { PayPage } from './routes/PayPage'
import { StudyDeskPage } from './routes/StudyDeskPage'
import { StudyDeskMaterialPage } from './routes/StudyDeskMaterialPage'
import { touchParentActivity } from './lib/parent-activity'
import { flushPendingLegalAcceptance } from './lib/legal-acceptance'
import { getAuthErrorMessage } from './lib/social-auth'
import {
  trackAdditionalChildConfirmed,
  trackAuthComplete,
  trackChildCreated,
  trackExistingParentDetected,
  trackOnboardingComplete,
  trackPendingOnboardingDiscarded,
} from './lib/analytics'
import { listChildren } from './lib/children'
import { invalidateParentDataCache } from './hooks/use-parent-data'
import {
  clearOnboardingTokenFromUrl,
  confirmAdditionalChildOnboarding,
  discardPendingOnboarding,
  finalizePendingOnboarding,
  readOnboardingToken,
} from './lib/onboarding-handoff'

const LANDING_DRAFT_KEY = 'paper-english:landing-profile-draft'

type AdditionalChildConfirmationState = {
  token: string
  existingChildId: string
  existingChildName: string
} | null

function clearLandingHandoffClientState() {
  clearOnboardingTokenFromUrl()
  try { window.sessionStorage.removeItem(LANDING_DRAFT_KEY) } catch {}
}

function App() {
  const route = useRoute()
  const isPaymentLinkRoute = route.name === 'pay'
  const isStudyDeskRoute = route.name === 'study' || route.name === 'study-material'
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [finalizingOnboarding, setFinalizingOnboarding] = useState(false)
  const [onboardingError, setOnboardingError] = useState('')
  const [authCallbackBusy, setAuthCallbackBusy] = useState(false)
  const [authCallbackError, setAuthCallbackError] = useState('')
  const [authErrorBanner, setAuthErrorBanner] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    const params = new URLSearchParams(window.location.search)
    return getAuthErrorMessage(params.get('auth_error'))
  })
  const [additionalChildConfirmation, setAdditionalChildConfirmation] = useState<AdditionalChildConfirmationState>(null)
  const [additionalChildBusy, setAdditionalChildBusy] = useState(false)
  const [additionalChildError, setAdditionalChildError] = useState('')
  const onboardingFinalizeRef = useRef<string | null>(null)
  const lineCallbackRef = useRef(false)
  const reduceMotion = useReducedMotion()
  const seasonalTheme = getActiveSeasonalTheme()

  useEffect(() => {
    if (typeof document === 'undefined') return
    if (seasonalTheme === 'default') {
      delete document.documentElement.dataset.seasonalTheme
    } else {
      document.documentElement.dataset.seasonalTheme = seasonalTheme
    }
  }, [seasonalTheme])

  useEffect(() => {
    if (typeof document === 'undefined' || !isStudyDeskRoute) return
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => {
      meta.remove()
    }
  }, [isStudyDeskRoute])

  useEffect(() => {
    if (isPaymentLinkRoute || isStudyDeskRoute) return

    const supabase = getSupabaseClient()

    const finalizeLandingOnboarding = (token: string) => {
      if (onboardingFinalizeRef.current === token) return
      onboardingFinalizeRef.current = token
      setFinalizingOnboarding(true)
      setOnboardingError('')
      void finalizePendingOnboarding(token).then(async (result) => {
        if (result.status === 'additional_child_confirmation_required') {
          trackExistingParentDetected({ flow: 'landing_onboarding' })
          const existingChildren = await listChildren()
          const existingChild = existingChildren[0]
          if (!existingChild) throw new Error('existing_child_missing')
          setAdditionalChildConfirmation({
            token,
            existingChildId: existingChild.id,
            existingChildName: existingChild.display_name,
          })
          return
        }

        invalidateParentDataCache()
        clearLandingHandoffClientState()
        navigate(`/dashboard?childId=${result.childId}`)
      }).catch((caught) => {
        console.error('Landing onboarding finalization failed', caught)
        onboardingFinalizeRef.current = null
        setOnboardingError('孩子資料還在，帳號連結目前尚未完成。請重新整理再試一次。')
      }).finally(() => setFinalizingOnboarding(false))
    }

    const handleSession = (nextSession: Session | null) => {
      setSession(nextSession)
      setReady(true)
      if (nextSession) {
        void touchParentActivity()
        void flushPendingLegalAcceptance()
        trackAuthComplete({ user_id: nextSession.user.id })
        const onboardingToken = readOnboardingToken()
        if (onboardingToken) finalizeLandingOnboarding(onboardingToken)
        else if (window.location.pathname === '/') {
          const next = parentDestination(new URLSearchParams(window.location.search).get('next') ?? '')
          if (next) navigate(next)
        }
      }
    }

    void supabase.auth.getSession().then(({ data }) => { handleSession(data.session) })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => { handleSession(nextSession) })
    return () => subscription.unsubscribe()
  }, [isPaymentLinkRoute, isStudyDeskRoute])

  useEffect(() => {
    if (route.name !== 'auth-callback' || lineCallbackRef.current) return
    lineCallbackRef.current = true

    const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash
    const hashParams = new URLSearchParams(hashRaw)
    const tokenHash = hashParams.get('line_token_hash')
    const rawNext = hashParams.get('next') ?? '/dashboard'
    const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard'

    // Immediately strip token fragment from browser URL
    window.history.replaceState({}, '', window.location.pathname + window.location.search)

    if (!tokenHash) {
      setAuthCallbackError('找不到有效的 LINE 登入憑證，請回到首頁重新登入。')
      return
    }

    setAuthCallbackBusy(true)
    setAuthCallbackError('')
    void getSupabaseClient().auth.verifyOtp({
      token_hash: tokenHash,
      type: 'magiclink',
    }).then(({ error }) => {
      if (error) {
        console.error('LINE OTP verification failed:', error)
        setAuthCallbackError('LINE 登入憑證已逾時或無效，請回到首頁重新登入。')
        return
      }
      navigate(safeNext)
    }).catch((error) => {
      console.error('LINE callback unexpected error:', error)
      setAuthCallbackError('登入完成時發生錯誤，請回到首頁再試一次。')
    }).finally(() => {
      setAuthCallbackBusy(false)
    })
  }, [route.name])

  useEffect(() => {
    if (typeof window === 'undefined' || !authErrorBanner) return
    const params = new URLSearchParams(window.location.search)
    if (params.has('auth_error')) {
      params.delete('auth_error')
      const nextSearch = params.toString()
      window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`)
    }
  }, [authErrorBanner])

  useEffect(() => {
    if (session) {
      void touchParentActivity()
    }
  }, [session, route])

  async function confirmAdditionalChild() {
    if (!additionalChildConfirmation || additionalChildBusy) return
    setAdditionalChildBusy(true)
    setAdditionalChildError('')
    try {
      const childId = await confirmAdditionalChildOnboarding(additionalChildConfirmation.token)
      invalidateParentDataCache()
      clearLandingHandoffClientState()
      setAdditionalChildConfirmation(null)
      trackAdditionalChildConfirmed(childId, { flow: 'landing_onboarding' })
      trackChildCreated(childId, { flow: 'landing_onboarding', finalized_after_auth: true, additional_child: true })
      trackOnboardingComplete(childId, { flow: 'landing_onboarding', finalized_after_auth: true, additional_child: true })
      navigate(`/dashboard?childId=${childId}`)
    } catch (caught) {
      console.error('Additional child confirmation failed', caught)
      setAdditionalChildError('目前無法新增孩子，請稍後再試。')
    } finally {
      setAdditionalChildBusy(false)
    }
  }

  async function discardAdditionalChildDraft() {
    if (!additionalChildConfirmation || additionalChildBusy) return
    setAdditionalChildBusy(true)
    setAdditionalChildError('')
    try {
      await discardPendingOnboarding(additionalChildConfirmation.token)
      const existingChildId = additionalChildConfirmation.existingChildId
      invalidateParentDataCache()
      clearLandingHandoffClientState()
      setAdditionalChildConfirmation(null)
      trackPendingOnboardingDiscarded({ flow: 'landing_onboarding' })
      navigate(`/dashboard?childId=${existingChildId}`)
    } catch (caught) {
      console.error('Discard pending onboarding failed', caught)
      setAdditionalChildError('目前無法返回原本孩子資料，請稍後再試。')
    } finally {
      setAdditionalChildBusy(false)
    }
  }

  if (isPaymentLinkRoute) return <PayPage />
  if (route.name === 'study') return <StudyDeskPage />
  if (route.name === 'study-material') return <StudyDeskMaterialPage materialId={route.params.materialId} />

  if (route.name === 'auth-callback') {
    if (authCallbackError) {
      return (
        <main className="loading-state onboarding-progress-shell" role="alert">
          <section className="onboarding-progress-card onboarding-progress-error">
            <p className="overline">LINE 登入</p>
            <h1>目前無法完成登入</h1>
            <p>{authCallbackError}</p>
            <button
              className="button"
              type="button"
              onClick={() => navigate('/')}
            >
              回到首頁重新登入
            </button>
          </section>
        </main>
      )
    }

    return (
      <main className="loading-state onboarding-progress-shell" role="status">
        <section className="onboarding-progress-card">
          <div className="loading-spinner" aria-hidden="true" />
          <p className="overline">紙屬英文</p>
          <h1>{authCallbackBusy ? '正在完成 LINE 安全登入…' : '即將進入您的控制台'}</h1>
          <p>正在確認帳號身分，馬上就會自動跳轉。</p>
        </section>
      </main>
    )
  }

  if (!ready || finalizingOnboarding) {
    return (
      <main className="loading-state onboarding-progress-shell" role="status">
        <section className="onboarding-progress-card">
          <div className="loading-spinner" aria-hidden="true" />
          <p className="overline">紙屬英文</p>
          <h1>{finalizingOnboarding ? '正在把孩子資料接到帳號' : '正在確認登入狀態'}</h1>
          <p>{finalizingOnboarding ? '剛剛填的資料已經收到，不需要重填。這一步完成後會直接帶你查看第一週教材製作進度。' : '正在確認安全登入連結，馬上就會進入。'}</p>
          {finalizingOnboarding && (
            <div className="onboarding-progress-list" aria-label="帳號設定進度">
              <div><span className="progress-check">✓</span><strong>孩子資料已收到</strong></div>
              <div className="progress-active"><span className="mini-spinner" aria-hidden="true" /><strong>連結家長帳號</strong></div>
              <div><span className="progress-dot">3</span><span>開啟第一週教材進度</span></div>
            </div>
          )}
        </section>
      </main>
    )
  }

  if (additionalChildConfirmation) {
    return (
      <AdditionalChildConfirmation
        existingChildName={additionalChildConfirmation.existingChildName}
        busy={additionalChildBusy}
        error={additionalChildError}
        onConfirm={() => void confirmAdditionalChild()}
        onDiscard={() => void discardAdditionalChildDraft()}
      />
    )
  }

  if (onboardingError) {
    return (
      <main className="loading-state onboarding-progress-shell" role="alert">
        <section className="onboarding-progress-card onboarding-progress-error">
          <p className="overline">資料沒有消失</p>
          <h1>帳號連結還差最後一步</h1>
          <p>{onboardingError}</p>
          <button className="button" type="button" onClick={() => window.location.reload()}>重新嘗試</button>
        </section>
      </main>
    )
  }

  if (route.name === 'material') return <ScopedMaterialPage session={session} />

  const destination = parentDestination(window.location.pathname + window.location.search + window.location.hash)
  const page = route.name === 'privacy'
    ? <PrivacyPage />
    : route.name === 'terms'
      ? <TermsPage />
      : route.name === 'refund'
        ? <RefundPage />
        : route.name === 'about'
          ? <AboutPage />
          : route.name === 'guide'
            ? <GuidePage />
            : route.name === 'sample'
              ? <SamplePage session={session} />
              : route.name === 'waitlist'
                ? <WaitlistPage />
                : route.name === 'checkup'
                  ? <CheckupPage session={session} />
                  : !session
                    ? (
                      <>
                        {authErrorBanner && (
                          <div className="auth-global-error-banner" role="alert">
                            <span>{authErrorBanner}</span>
                            <button type="button" onClick={() => setAuthErrorBanner(null)} aria-label="關閉訊息">×</button>
                          </div>
                        )}
                        {destination ? (
                          <main className="container page-shell">
                            <EmailAuthPanel className="auth-entry" returnPath={destination}
                              title={route.name === 'billing' ? '登入查看孩子的訂閱方案' : '登入查看孩子的教材與學習紀錄'}
                              description="請用原本的家長帳號登入，完成後會回到剛才開啟的頁面。" />
                          </main>
                        ) : <LandingPage />}
                      </>
                    )
                    : route.name === 'child-new' ? <ChildOnboardingPage session={session} /> : route.name === 'child-edit' ? <ChildOnboardingPage session={session} childId={route.params.id} /> : route.name === 'assessment' ? <AssessmentHubPage session={session} /> : route.name === 'child-assessment' ? <ChildAssessmentPage key={session.user.id + route.params.id} session={session} childId={route.params.id} /> : route.name === 'child-materials' ? <ChildMaterialsPage session={session} childId={route.params.id} /> : route.name === 'child-overview' ? <ChildProfilePage session={session} childId={route.params.id} /> : route.name === 'authenticated-material' ? <AuthenticatedMaterialPage session={session} materialId={route.params.materialId} /> : route.name === 'feedback' ? <FeedbackPage session={session} materialId={route.params.materialId} /> : route.name === 'parent-guide-feedback' ? <ParentGuideFeedbackPage session={session} /> : route.name === 'billing' ? <BillingPage session={session} /> : route.name === 'announcements' ? <AnnouncementsPage session={session} /> : route.name === 'announcement-detail' ? <AnnouncementDetailPage session={session} announcementId={route.params.id} /> : <DashboardPage session={session} />

  return (
    <MotionConfig reducedMotion="user">
      <LunarNewYearDecor theme={seasonalTheme} routeName={route.name} />
      <motion.div className="route-stage" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}>
        <ParentSession.Provider value={Boolean(session)}>{page}</ParentSession.Provider>
      </motion.div>
      {(session || !destination) && <FloatingLineConcierge isAuthenticated={Boolean(session)} parentId={session?.user.id ?? null} routeName={route.name} />}
    </MotionConfig>
  )
}

export default App
