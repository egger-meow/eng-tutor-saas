import { useContext } from 'react'
import { ParentSession } from './ParentSession'
import { founderContent } from '../../content/site'
import { useNavigationMenu } from '../../hooks/use-navigation-menu'
import { handleInternalLink } from '../../app/use-route'
import { useScrollNavVisibility } from '../../hooks/use-scroll-nav-visibility'
import { getEnrollmentCta, useEnrollmentState, type EnrollmentState } from '../../lib/enrollment'
import { trackSampleClick, trackFreeTrialClick } from '../../lib/analytics'

const links = [
  { href: '/#personalization', label: '如何調整' },
  { href: '/sample', label: '試讀與作答' },
  { href: '/checkup', label: '免費體檢' },
  { href: '/#pricing', label: '方案' },
  { href: '/#faq', label: '常見問題' },
  { href: founderContent.tutoringWebsite, label: 'JJmow 老師 ↗' },
]

export function PublicHeader({ enrollment, enrollmentError, hideTrial }: { enrollment?: EnrollmentState | null; enrollmentError?: boolean; hideTrial?: boolean } = {}) {
  const signedIn = useContext(ParentSession)
  const { mobileMenuOpen, setMobileMenuOpen, toggleRef, handleMenuKeyDown } = useNavigationMenu()
  const navVisible = useScrollNavVisibility()
  const { state, error } = useEnrollmentState(enrollment)
  const cta = getEnrollmentCta(state, enrollmentError || error)

  return (
    <header onKeyDown={handleMenuKeyDown} className={`site-header public-header ${mobileMenuOpen ? 'menu-open' : ''} ${navVisible ? '' : 'site-header-hidden'}`}>
      <div className="header-inner">
        <a className="wordmark" href="/" onClick={handleInternalLink}>
          <img
            src="/icon.png"
            alt=""
            className="brand-icon"
            width={30}
            height={30}
          />
          <span>紙屬英文</span>
        </a>

        <a className="mobile-login" href={signedIn ? '/dashboard' : '/#login'} onClick={event => {
          setMobileMenuOpen(false)
          handleInternalLink(event)
        }}>{signedIn ? '學習總覽' : '家長登入'}</a>
        <button
          className="mobile-menu-toggle"
          ref={toggleRef}
          aria-controls="public-navigation"
          type="button"
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? '關閉導覽選單' : '開啟導覽選單'}
          onClick={() => setMobileMenuOpen((prev) => !prev)}
        >
          <span className={`hamburger-icon ${mobileMenuOpen ? 'open' : ''}`} />
        </button>

        <nav id="public-navigation" className={`site-nav ${mobileMenuOpen ? 'mobile-open' : ''}`} aria-label="主要導覽">
          {(signedIn ? [...links.filter(link => !link.href.includes('#')), { href: '/billing', label: '訂閱方案' }] : links).map((link) => {
            return (
              <a
                key={link.href}
                href={link.href}
                className="nav-link"
                target={link.href.startsWith('https://') ? '_blank' : undefined}
                rel={link.href.startsWith('https://') ? 'noreferrer' : undefined}
                onClick={(e) => {
                  if (link.href === '/sample') {
                    trackSampleClick('nav_header')
                  }
                  setMobileMenuOpen(false)
                  handleInternalLink(e)
                }}
              >
                <span className="nav-link-text">{link.label}</span>
              </a>
            )
          })}
          <a
            className="nav-link nav-login"
            href={signedIn ? '/dashboard' : '/#login'}
            onClick={(event) => {
              setMobileMenuOpen(false)
              handleInternalLink(event)

            }}
          >
            <span className="nav-link-text">{signedIn ? '學習總覽' : '已有帳號？登入'}</span>
          </a>
          {!hideTrial && <a
            className="nav-link nav-primary-cta"
            href={signedIn ? '/children/new' : cta.href.startsWith('/') ? cta.href : `/${cta.href}`}
            onClick={(event) => {
              if (!signedIn) trackFreeTrialClick('nav_header')
              setMobileMenuOpen(false)
              handleInternalLink(event)
            }}
          >
            <span className="nav-link-text">{signedIn ? '新增孩子' : cta.label}</span>
          </a>}
        </nav>
      </div>
    </header>
  )
}
