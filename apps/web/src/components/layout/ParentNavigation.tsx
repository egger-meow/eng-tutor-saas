import { useRef } from 'react'
import { useNavigationMenu } from '../../hooks/use-navigation-menu'
import { motion } from 'framer-motion'
import { allowNavigation, handleInternalLink, useRoute } from '../../app/use-route'
import { useScrollNavVisibility } from '../../hooks/use-scroll-nav-visibility'
import { lineOaConfig } from '../../lib/config'

type ParentNavigationProps = {
  email?: string
  childHref?: string
  onSignOut: () => void
}

export function ParentNavigation({ email, childHref = '/children', onSignOut }: ParentNavigationProps) {
  const signOutDialog = useRef<HTMLDialogElement>(null)
  const route = useRoute()
  const { mobileMenuOpen, setMobileMenuOpen, toggleRef, handleMenuKeyDown } = useNavigationMenu()
  const navVisible = useScrollNavVisibility()

  const onDesk = route.name === 'dashboard' || route.name === 'landing'
  const navItems = [
    { href: '/dashboard', label: '本週教材', isActive: onDesk },
    { href: childHref, label: '孩子資料', isActive: route.name === 'child-overview' || route.name === 'child-edit' },
    { href: '/assessment', label: '程度診斷', isActive: route.name === 'assessment' || route.name === 'child-assessment' },
    { href: '/announcements', label: '最新消息', isActive: route.name === 'announcements' || route.name === 'announcement-detail' },
    { href: '/parent-guide-feedback', label: '使用說明與回饋', isActive: route.name === 'parent-guide-feedback' },
    { href: '/billing', label: '訂閱', isActive: route.name === 'billing' },
  ]

  return (
    <>
    <header onKeyDown={handleMenuKeyDown} className={`site-header parent-header ${mobileMenuOpen ? 'menu-open' : ''} ${navVisible ? '' : 'site-header-hidden'}`}>
      <div className="header-inner">
        <a className="wordmark" href="/dashboard" onClick={handleInternalLink}>
          <img
            src="/icon.png"
            alt=""
            className="brand-icon"
            width={30}
            height={30}
          />
          <span>紙屬英文</span>
        </a>

        <button
          className="mobile-menu-toggle"
          ref={toggleRef}
          aria-controls="parent-navigation"
          type="button"
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? '關閉家長選單' : '開啟家長選單'}
          onClick={() => setMobileMenuOpen((prev) => !prev)}
        >
          <span className={`hamburger-icon ${mobileMenuOpen ? 'open' : ''}`} />
        </button>

        <div id="parent-navigation" className={`parent-nav-container ${mobileMenuOpen ? 'mobile-open' : ''}`}>
          <nav aria-label="家長功能" className="site-nav">
            {navItems.map((item) => (
              <a
                key={item.label}
                href={item.href}
                aria-current={item.isActive ? 'page' : undefined}
                className={`nav-link ${item.isActive ? 'active' : ''}`}
                onClick={(e) => {
                  setMobileMenuOpen(false)
                  handleInternalLink(e)
                }}
              >
                {item.isActive && (
                  <motion.span
                    layoutId="parentNavActive"
                    className="nav-active-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  />
                )}
                <span className="nav-link-text">{item.label}</span>
              </a>
            ))}
          </nav>

          <a className="nav-action" href="/children/new" onClick={(e) => { setMobileMenuOpen(false); handleInternalLink(e) }}><span aria-hidden="true">＋</span> 新增孩子</a>

          <div className="account-menu">
            <a
              className="button button-quiet parent-line-link"
              href={lineOaConfig.addFriendUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileMenuOpen(false)}
            >
              官方 LINE
            </a>
            {email && <span className="user-email" title={email}>{email}</span>}
            <button className="button button-quiet" type="button" aria-haspopup="dialog" onClick={event => {
              event.currentTarget.focus({ preventScroll: true })
              signOutDialog.current?.showModal()
            }}>
              登出
            </button>
          </div>
        </div>
      </div>
    </header>
    <dialog ref={signOutDialog} className="reader-sheet submit-sheet" aria-labelledby="sign-out-title">
      <div>
        <h3 id="sign-out-title">要登出家長帳號嗎？</h3>
        <p>下次查看孩子的教材與學習記錄時，需要重新登入。尚未儲存的變更可能會遺失。</p>
        <footer>
          <button type="button" className="button button-secondary" onClick={() => signOutDialog.current?.close()}>取消</button>
          <button type="button" className="button" onClick={() => {
            signOutDialog.current?.close()
            setMobileMenuOpen(false)
            if (allowNavigation()) onSignOut()
          }}>確認登出</button>
        </footer>
      </div>
    </dialog>
    {(onDesk || ['child-overview', 'child-materials', 'assessment', 'announcements', 'announcement-detail', 'billing', 'parent-guide-feedback'].includes(route.name)) && (
      <nav className="family-dock" aria-label="家長常用功能">
        {[
          { href: '/dashboard', label: '書桌', active: onDesk, path: 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14' },
          { href: childHref, label: '孩子', active: route.name === 'child-overview' || route.name === 'child-materials', path: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 6 0 0 1 16 0' },
          { href: '/assessment', label: '診斷', active: route.name === 'assessment', path: 'M3 18V5M3 19h18M7 14l4-5 4 3 6-8M17 4h4v4' },
          { href: '/billing', label: '訂閱', active: route.name === 'billing', path: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 10h20M6 15h4' },
        ].map(item => (
          <a key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined} onClick={handleInternalLink}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
              <path d={item.path} />
            </svg>
            {item.label}
          </a>
        ))}
      </nav>
    )}
    </>
  )
}
