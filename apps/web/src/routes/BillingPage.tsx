import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { navigate } from '../app/use-route'
import { ChildSubscription } from '../components/billing/ChildSubscription'
import { AppShell } from '../components/layout/AppShell'
import { ParentNavigation } from '../components/layout/ParentNavigation'
import { PageTransition } from '../components/motion/PageTransition'
import { listChildren, type Child } from '../lib/children'
import { serviceDeadline, type BillingPlan } from '../lib/billing-plans'
import { BillingNotice, prepareCheckout, redirectToCheckout, stopMonthlyPayments, listOwnedSubscriptions, type SubscriptionView, type Renewal } from '../lib/subscriptions'
import { listOwnedWaitlist, type OwnedWaitlistEntry } from '../lib/waitlist'
import { getSupabaseClient } from '../lib/supabase'
import { legalConfig, lineOaConfig } from '../lib/config'
import { acceptCurrentTermsVersion } from '../lib/legal-acceptance'
import { useEnrollmentState } from '../lib/enrollment'
import '../styles/billing.css'

export function BillingPage({
  session,
  initialChildren,
  initialSubscriptions,
  initialWaitlist,
  initialAcceptedTermsVersion,
  initialLegalLoaded,
  initialLegalError,
}: {
  session: Session
  initialChildren?: Child[]
  initialSubscriptions?: SubscriptionView[]
  initialWaitlist?: OwnedWaitlistEntry[]
  initialAcceptedTermsVersion?: string | null
  initialLegalLoaded?: boolean
  initialLegalError?: string
}) {
  const [children, setChildren] = useState<Child[]>(initialChildren ?? [])
  const [subscriptions, setSubscriptions] = useState<SubscriptionView[]>(initialSubscriptions ?? [])
  const [waitlistEntries, setWaitlistEntries] = useState<OwnedWaitlistEntry[]>(initialWaitlist ?? [])
  const [loading, setLoading] = useState(initialChildren === undefined && initialSubscriptions === undefined)
  const [reminders, setReminders] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  async function toggleReminders(enabled: boolean) {
    setSaving(true)
    try {
      const result = await getSupabaseClient().rpc('set_billing_reminders', { p_enabled: enabled })
      if (result.error || result.data !== enabled) throw new Error()
      setReminders(enabled)
      setError('')
    } catch { setError('到期提醒設定未儲存，請稍後再試。') }
    finally { setSaving(false) }
  }
  const [error, setError] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [legalError, setLegalError] = useState(initialLegalError ?? '')
  const [legalLoaded, setLegalLoaded] = useState(initialLegalLoaded ?? (initialAcceptedTermsVersion !== undefined))
  const [activatingChildId, setActivatingChildId] = useState<string | null>(null)
  const [activatedChildId, setActivatedChildId] = useState<string | null>(null)
  const [highlightedChildId, setHighlightedChildId] = useState<string | null>(null)
  const [checkoutNotice, setCheckoutNotice] = useState('')
  const [cancelingChildId, setCancelingChildId] = useState<string | null>(null)
  const [acceptedTermsVersion, setAcceptedTermsVersion] = useState<string | null>(initialAcceptedTermsVersion ?? null)
  const [paying, setPaying] = useState(false)
  const [termsChecked, setTermsChecked] = useState(false)
  const [acceptingTerms, setAcceptingTerms] = useState(false)
  const [termsPulse, setTermsPulse] = useState(false)
  const termsCardRef = useRef<HTMLElement>(null)
  const termsCheckboxRef = useRef<HTMLInputElement>(null)
  const termsPulseTimerRef = useRef<number | null>(null)
  const { state: enrollment } = useEnrollmentState()
  const capacityFull = Boolean(enrollment && (enrollment.status !== 'open' || enrollment.remaining <= 0))
  const needsTermsAcceptance = !loading && legalLoaded && acceptedTermsVersion !== legalConfig.termsVersion

  const returnChildId = useRef<string | null>(null)

  function scrollToTermsGate(childId: string) {
    if (typeof window === 'undefined') return
    returnChildId.current = childId
    termsCheckboxRef.current?.focus({ preventScroll: true })
    termsCardRef.current?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'center',
    })
    setTermsPulse(false)
    window.requestAnimationFrame(() => setTermsPulse(true))
    if (termsPulseTimerRef.current !== null) {
      window.clearTimeout(termsPulseTimerRef.current)
    }
    termsPulseTimerRef.current = window.setTimeout(() => setTermsPulse(false), 1200)
  }

  useEffect(() => {
    if (!returnChildId.current || acceptedTermsVersion !== legalConfig.termsVersion) return
    const plan = document.getElementById(`billing-child-${returnChildId.current}`)
      ?.querySelector<HTMLInputElement>('.billing-plan-selector input:checked')
    returnChildId.current = null
    plan?.focus({ preventScroll: true })
    plan?.closest('fieldset')?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [acceptedTermsVersion])

  useEffect(() => {
    return () => {
      if (termsPulseTimerRef.current !== null) {
        window.clearTimeout(termsPulseTimerRef.current)
      }
    }
  }, [])

  async function refreshSubscriptions() {
    const nextSubscriptions = await listOwnedSubscriptions(true)
    setSubscriptions(nextSubscriptions)
    return nextSubscriptions
  }

  async function waitForSubscriptionActivation(childId: string, order: string | null) {
    for (let attempt = 0; attempt < 15; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 2000))
      const nextSubscriptions = await refreshSubscriptions()
      const current = nextSubscriptions.find((subscription) => subscription.childId === childId)
      if (order && current?.upcoming?.order_id === order && current.upcoming.stage !== 'pending') {
        setActivatingChildId(null)
        setCheckoutNotice(current.upcoming.stage === 'scheduled' ? '已預約續購，今天不扣款。首期扣款成功後才會接續服務。'
          : current.upcoming.stage === 'paid' ? '續購成功，原方案到期後接續。' : '續購日期需要確認，請聯絡客服，請勿重複付款。')
        return
      }
      if (current?.status === 'active' && (current.provider !== 'newebpay'
        || (order && current.orderId === order && current.currentPeriodEnd && Date.parse(current.currentPeriodEnd) > Date.now()))) {
        setActivatingChildId(null)
        setActivatedChildId(childId)
        setCheckoutNotice('訂閱已啟用！提前續購保留原有天數，首次購買且已交第一份時會自動申請尚未申請的第 2 份。請到孩子總覽查看進度。')
        return
      }
    }
    setActivatingChildId(null)
    setCheckoutNotice('尚未確認付款結果，請勿重複付款。稍後重新整理即可看到最新訂閱狀態。')
  }

  async function pay(childId: string, plan: BillingPlan, date: string, renewal?: Renewal) {
    if (paying || !legalLoaded || acceptedTermsVersion !== legalConfig.termsVersion) return
    setPaying(true)
    setError('')
    setCheckoutNotice('')
    try {
      const form = await prepareCheckout(childId, plan, date, renewal)
      redirectToCheckout(form, childId)
    } catch (cause) {
      setError(cause instanceof BillingNotice ? cause.message : '無法開啟付款，請稍後再試。')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      setPaying(false)
    }
  }

  async function acceptTermsForCheckout() {
    if (!termsChecked) return
    setAcceptingTerms(true)
    setError('')
    try {
      await acceptCurrentTermsVersion()
      setAcceptedTermsVersion(legalConfig.termsVersion)
      setLegalLoaded(true)
      setLegalError('')
      setTermsChecked(false)
      setCheckoutNotice('已記錄新版服務條款與隱私權政策的同意。')
    } catch {
      setError('目前無法記錄服務條款同意，請稍後再試。')
    } finally {
      setAcceptingTerms(false)
    }
  }

  async function cancelChildSubscription(childId: string) {
    setCancelingChildId(childId)
    setError('')
    setCheckoutNotice('')
    try {
      const selected = subscriptions.find((sub) => sub.childId === childId)
      if (selected?.provider !== 'newebpay' || !selected.orderId) throw new BillingNotice('請先重新整理付款狀態。')
      await stopMonthlyPayments(childId, selected.upcoming?.order_id ?? selected.orderId)
      const stopped = selected.upcoming?.stage === 'scheduled' ? '已取消預約扣款。' : '已停止後續扣款。'
      const updated = await refreshSubscriptions().catch(() => null)
      const current = updated?.find(sub => sub.childId === childId)
      const deadline = serviceDeadline(current?.currentPeriodEnd ?? null)
      setCheckoutNotice(stopped + (deadline && current?.currentPeriodEnd
        ? (Date.parse(current.currentPeriodEnd) > Date.now() ? '服務可使用至 ' : '服務已到期，結束時間為 ') + deadline + '。歷史教材會保留。'
        : '請重新整理頁面確認服務到期時間。'))
    } catch (caught) {
      setError(caught instanceof BillingNotice ? caught.message : '尚未確認停止扣款，請聯繫客服確認。')
    } finally {
      setCancelingChildId(null)
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    let order: string | null = null
    let childId = params.get('childId')
    if (params.get('payment') === 'return') {
      try {
        order = sessionStorage.getItem('billing-return-order')
        childId = sessionStorage.getItem('billing-return-child') ?? childId
      } catch { /* load all owned subscriptions */ }
      if (!childId) setCheckoutNotice('請查看下方最新付款狀態。若尚未更新，請勿重複付款，請稍後重新整理。')
    }
    if (childId) {
      setHighlightedChildId(childId)
    }
    if (params.get('payment') === 'return' && childId) {
      setActivatingChildId(childId)
      setCheckoutNotice('正在查詢付款結果。這個頁面會自動更新。')
      void waitForSubscriptionActivation(childId, order).catch(() => {
        setActivatingChildId(null)
        setCheckoutNotice('目前無法查詢付款結果，稍後重新整理即可再次確認。')
      })
    }
  }, [])

  useEffect(() => {
    if (!loading && highlightedChildId && typeof document !== 'undefined') {
      const target = document.getElementById(`billing-child-${highlightedChildId}`)
      target?.scrollIntoView({ behavior: 'instant', block: 'start' })
    }
  }, [loading, highlightedChildId, children.length])

  useEffect(() => {
    const restore = () => setPaying(false)
    window.addEventListener('pageshow', restore)
    let isMounted = true
    const supabase = getSupabaseClient()

    setLoadFailed(false)
    setLoading(true)
    const loadSubscriptionData = Promise.all([
      listChildren(),
      listOwnedSubscriptions(true),
      listOwnedWaitlist(supabase),
    ])
      .then(([nextChildren, nextSubscriptions, nextWaitlist]) => {
        if (!isMounted) return
        setChildren(nextChildren)
        setSubscriptions(nextSubscriptions)
        setWaitlistEntries(nextWaitlist)
      })
      .catch(() => {
        if (!isMounted) return
        setLoadFailed(true)
      })

    const loadLegalData = Promise.resolve(
      supabase
        .from('profiles')
        .select('terms_version, privacy_version, billing_reminders')
        .eq('id', session.user.id)
        .maybeSingle()
    )
      .then(({ data, error: profileError }) => {
        if (!isMounted) return
        if (profileError) {
          setLegalLoaded(false)
          setLegalError('目前無法確認服務條款同意紀錄，暫時無法開啟付款。')
          return
        }
        setReminders(data?.billing_reminders ?? null)
        setAcceptedTermsVersion(data?.privacy_version === legalConfig.privacyVersion ? data.terms_version : null)
        setLegalLoaded(true)
        setLegalError('')
      })
      .catch(() => {
        if (!isMounted) return
        setLegalLoaded(false)
        setLegalError('目前無法確認服務條款同意紀錄，暫時無法開啟付款。')
      })

    void Promise.allSettled([loadSubscriptionData, loadLegalData]).finally(() => {
      if (isMounted) {
        setLoading(false)
      }
    })

    return () => {
      window.removeEventListener('pageshow', restore)
      isMounted = false
    }
  }, [session.user.id, loadAttempt])

  return (
    <AppShell
      header={
        <ParentNavigation
          email={session.user.email}
          onSignOut={() => void getSupabaseClient().auth.signOut()}
        />
      }
    >
      <PageTransition>
        <div className="billing-page-stack">
          <header className="page-heading">
            <p className="eyebrow">帳戶設定</p>
            <h1>每位孩子的訂閱</h1>
            <p>每位孩子的方案與交付週期彼此獨立。兩種方案皆享完整個人化教材與學習記憶功能。</p>
          </header>

          {loadFailed && <div className="notice notice-error" role="alert">
            <p>目前無法讀取訂閱資料。</p>
            <button type="button" className="button button-secondary" disabled={loading} onClick={() => setLoadAttempt(n => n + 1)}>重新載入訂閱</button>
          </div>}
          {loading && (
            <div className="loading-state" role="status">
              <div className="loading-spinner" />
              <p>正在讀取訂閱…</p>
            </div>
          )}

          {error && <p className="notice notice-error" role="alert">{error}</p>}
          {legalError && <p className="notice notice-error" role="alert">{legalError}</p>}
          {checkoutNotice && (
            <div className="notice" role="status">
              <p>{checkoutNotice}</p>
              {activatedChildId && (
                <p style={{ marginTop: '8px' }}>
                  <button
                    className="button button-primary"
                    type="button"
                    onClick={() => navigate(`/dashboard?childId=${activatedChildId}`)}
                  >
                    前往孩子總覽查看進度 →
                  </button>
                </p>
              )}
            </div>
          )}
          {!needsTermsAcceptance && (
            <aside className="billing-info-banner" aria-label="免費體驗與訂閱說明">
              <svg className="billing-info-banner-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <circle cx="12" cy="12" r="9.5" />
                <path d="M12 11v5M12 7.5h.01" strokeLinecap="round" />
              </svg>
              <span>每位孩子的第一份完整教材皆免費、免綁卡且不自動扣款；第二份起需有效訂閱，歷史教材與作答會永久保留。</span>
            </aside>
          )}

          {needsTermsAcceptance && (
            <section
              id="terms-reacceptance-card"
              ref={termsCardRef}
              className={`billing-terms-gate-card${termsPulse ? ' is-attention-pulse' : ''}`}
              aria-labelledby="terms-reacceptance-title"
            >
              <div className="billing-terms-gate-header">
                <span className="billing-terms-badge">付款前請先完成</span>
                <h2 id="terms-reacceptance-title">付款前請確認新版服務條款</h2>
              </div>
              <p className="billing-terms-gate-copy">
                方案價格與金流說明已更新。請先閱讀
                <a href="/terms" target="_blank" rel="noreferrer">目前版本服務條款</a>
                及<a href="/privacy" target="_blank" rel="noreferrer">隱私權政策</a>。
              </p>
              <label className="billing-terms-consent-row">
                <input
                  ref={termsCheckboxRef}
                  type="checkbox"
                  checked={termsChecked}
                  onChange={(event) => setTermsChecked(event.target.checked)}
                />
                <span>我已閱讀並同意 {legalConfig.termsVersion} 服務條款與隱私權政策</span>
              </label>
              <p className="billing-terms-gate-actions">
                <button
                  className="button"
                  type="button"
                  disabled={!termsChecked || acceptingTerms}
                  onClick={() => void acceptTermsForCheckout()}
                >
                  {acceptingTerms ? '正在記錄…' : '同意服務條款與隱私權政策'}
                </button>
              </p>
            </section>
          )}

          {!loading && !loadFailed && children.length === 0 && (
            <div className="empty-state">
              <h2>{capacityFull ? '目前名額已滿，先建立孩子學習資料' : '先新增孩子'}</h2>
              <p>{capacityFull
                ? '先把孩子的學習資料準備好即可，不會收費，也不會先開始訂閱或產生教材。有名額時我們會寄 Email 通知你。'
                : '方案以每位孩子為單位。完成孩子資料後，第一份專屬教材會自動排入製作。完成後直接開放下載。'}</p>
              <button className="button" type="button" onClick={() => navigate('/children/new')}>
                ＋ {capacityFull ? '建立孩子學習資料' : '新增孩子'}
              </button>
            </div>
          )}

          <div className="billing-layout">
            <div className="subscription-list">
              {children.map((child) => (
                <ChildSubscription
                  key={child.id}
                  child={child}
                  subscription={subscriptions.find((item) => item.childId === child.id)}
                  waitlist={waitlistEntries.find((item) => item.childId === child.id)}
                  onSubscribe={legalLoaded && acceptedTermsVersion === legalConfig.termsVersion ? pay : undefined}
                  termsRequired={needsTermsAcceptance}
                  onRequireTerms={() => scrollToTermsGate(child.id)}
                  busy={paying || cancelingChildId === child.id}
                  highlighted={highlightedChildId === child.id}
                  activationPending={activatingChildId === child.id}
                  freePilotActive={enrollment?.freePilotActive}
                  onCancel={(childId) => void cancelChildSubscription(childId)}
                />
              ))}
            </div>

          </div>
          <footer className="billing-support-card">
            <svg className="billing-info-banner-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="4.5" y="10.5" width="15" height="9.5" rx="2" />
              <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" />
            </svg>
            <div>
              {reminders !== null && <label className="billing-support-note billing-reminders">
                <input type="checkbox" checked={reminders} disabled={saving} onChange={e => void toggleReminders(e.target.checked)} />
                <span>接收所有孩子的到期提醒（前 7 天、前一天、當天及到期後 7 天，優先傳到家長 LINE，未綁定則寄 Email）</span>
              </label>}
              <p className="muted billing-support-note">
                藍新金流處理新方案的付款，紙屬英文不會保存完整卡號。如需提前終止、退款或查詢付款狀態，歡迎透過{' '}
                <a href={lineOaConfig.addFriendUrl} target="_blank" rel="noopener noreferrer">官方 LINE</a>
                {' '}或來信{' '}
                <a href={`mailto:${legalConfig.contactEmail}`}>{legalConfig.contactEmail}</a>
                {' '}聯繫我們。
              </p>
            </div>
          </footer>
        </div>
      </PageTransition>
    </AppShell>
  )
}
