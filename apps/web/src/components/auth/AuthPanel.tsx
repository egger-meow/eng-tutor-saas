import { useState, useEffect } from 'react'
import { EmailAuthPanel } from './EmailAuthPanel'
import { LandingOnboardingPanel } from './LandingOnboardingPanel'

export function AuthPanel({ isPublicLanding = false, waitlist = false }: { isPublicLanding?: boolean; waitlist?: boolean } = {}) {
  const [mode, setMode] = useState<'onboarding' | 'login'>(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#login') {
      return 'login'
    }
    return 'onboarding'
  })

  const [navigationRequest, setNavigationRequest] = useState(0)
  const switchMode = (next: 'onboarding' | 'login') => {
    setMode(next)
    setNavigationRequest(value => value + 1)
  }

  useEffect(() => {
    if (!isPublicLanding) return
    const handleHash = () => {
      if (typeof window !== 'undefined' && window.location.hash === '#login') {
        switchMode('login')
      } else if (typeof window !== 'undefined' && window.location.hash === '#onboarding') {
        switchMode('onboarding')
      }
    }
    handleHash()
    window.addEventListener('hashchange', handleHash)
    window.addEventListener('paper-english:route-change', handleHash)
    return () => {
      window.removeEventListener('hashchange', handleHash)
      window.removeEventListener('paper-english:route-change', handleHash)
    }
  }, [isPublicLanding])

  useEffect(() => {
    if (!isPublicLanding || navigationRequest === 0) return
    // Keep the entry aligned through font/image/enrollment layout changes on
    // cross-route entry. Stop as soon as the user interacts or scrolls.
    let active = true
    let frame = 0
    const align = () => {
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => {
        if (!active) return
        const card = document.getElementById(waitlist ? 'login' : mode)
        card?.scrollIntoView({ behavior: 'instant', block: 'start' })
        card?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
      })
    }
    const observer = new ResizeObserver(align)
    const main = document.getElementById('main-content')
    if (main) observer.observe(main)
    const stop = () => { active = false; observer.disconnect(); window.cancelAnimationFrame(frame) }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach(event => window.addEventListener(event, stop, { passive: true, once: true }))
    align()
    void document.fonts.ready.then(() => { if (active) align() })
    return () => {
      stop()
      events.forEach(event => window.removeEventListener(event, stop))
    }
  }, [isPublicLanding, mode, navigationRequest, waitlist])

  if (!isPublicLanding) {
    return <EmailAuthPanel />
  }

  return (
    <div className="landing-auth-single-track">
      {!waitlist && mode === 'onboarding' ? (
        <div className="landing-auth-card landing-onboarding-card" id="onboarding">
          <LandingOnboardingPanel onSwitchToLogin={() => switchMode('login')} />
        </div>
      ) : (
        <div className="landing-auth-card landing-login-card" id="login">
          <EmailAuthPanel
            inputId="login-email"
            overline="舊生家長專區"
            title="已有帳號？直接登入"
            description="用上次的方式回到學習書桌。選 Email 登入，我們會寄給你一封登入信。"
            buttonText="寄送登入連結"
          />
          {!waitlist && <div style={{ marginTop: 'var(--space-3)', textAlign: 'center' }}>
            <button
              type="button"
              className="button-link text-link"
              onClick={() => switchMode('onboarding')}
            >
              ← 首次使用？點此返回為孩子建立檔案並領取免費教材
            </button>
          </div>}
          <details className="auth-child-note" style={{ marginTop: 'var(--space-3)', fontSize: '0.86rem', color: 'var(--color-muted)' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>孩子需要註冊帳號嗎？</summary>
            <p style={{ margin: '0.4rem 0 0', lineHeight: 1.55 }}>
              不用！只需要家長登入。平常直接用家長手機或電腦打開教材即可作答（也可印出紙本）；如果孩子有自己的裝置，進後台開啟「孩子專屬書桌」連結給他就能直接寫，看不到家長解答本。
            </p>
          </details>
        </div>
      )}
    </div>
  )
}

