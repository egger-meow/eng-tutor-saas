import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { handleInternalLink } from '../../app/use-route'
import type { RouteName } from '../../app/routes'
import { legalConfig, lineOaConfig } from '../../lib/config'
import { startLineAuth } from '../../lib/social-auth'
import '../../styles/floating-line.css'

const HIDDEN_CONCIERGE_ROUTES = new Set<RouteName>([
  'pay',
  'auth-callback',
  'material',
  'study',
  'study-material',
  'authenticated-material',
  'child-assessment',
])

/**
 * Determines whether the floating LINE concierge should be visible on the given route.
 * Hidden on distraction-sensitive student reading/assessment views, checkout, and OAuth callback.
 */
export function shouldShowFloatingLineConcierge(routeName: RouteName): boolean {
  return !HIDDEN_CONCIERGE_ROUTES.has(routeName)
}

function LineLogoMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12 3C6.48 3 2 6.58 2 11c0 3.96 3.56 7.27 8.37 7.89.33.07.77.22.88.5.1.25.07.64.03.9l-.14.86c-.04.25-.2.99.87.54 1.07-.45 5.76-3.39 7.86-5.8C21.29 14.37 22 12.76 22 11c0-4.42-4.48-8-10-8zm-4.1 10.65H5.77a.47.47 0 0 1-.47-.47V8.76a.47.47 0 1 1 .94 0v3.95h1.66a.47.47 0 1 1 0 .94zm2.02-.47a.47.47 0 1 1-.94 0V8.76a.47.47 0 1 1 .94 0v4.42zm4.82 0a.47.47 0 0 1-.33.45.46.46 0 0 1-.5-.17l-2.18-2.96v2.68a.47.47 0 1 1-.94 0V8.76a.47.47 0 0 1 .32-.45.46.46 0 0 1 .51.18l2.18 2.95V8.76a.47.47 0 1 1 .94 0v4.42zm3.43-2.68a.47.47 0 1 1 0 .94h-1.66v1.27h1.66a.47.47 0 1 1 0 .94h-2.13a.47.47 0 0 1-.47-.47V8.76c0-.26.21-.47.47-.47h2.13a.47.47 0 1 1 0 .94h-1.66v1.27h1.66z"
      />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  )
}

function ArrowIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

export type FloatingLineConciergeProps = {
  isAuthenticated: boolean
  routeName: RouteName
  defaultOpen?: boolean
}

/**
 * Editorial floating LINE concierge pill + desktop popover / mobile bottom-sheet.
 * Provides one-tap LINE Login / Bind and direct Official Account access without
 * colliding with the authenticated mobile FamilyDock or print/reader surfaces.
 */
export function FloatingLineConcierge({
  isAuthenticated,
  routeName,
  defaultOpen = false,
}: FloatingLineConciergeProps) {
  const [open, setOpen] = useState(defaultOpen)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const reduceMotion = useReducedMotion()

  const visible = shouldShowFloatingLineConcierge(routeName)

  useEffect(() => {
    setOpen(defaultOpen)
    setError(null)
  }, [routeName, defaultOpen])

  useEffect(() => {
    if (!open) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null
      if (rootRef.current && target && !rootRef.current.contains(target)) {
        setOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown, { passive: true })

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
    }
  }, [open])

  if (!visible) return null

  async function handleLineAuth(flow: 'login' | 'bind') {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await startLineAuth({
        flow,
        returnPath: '/dashboard',
      })
    } catch (caught) {
      console.error('Floating LINE auth failed:', caught)
      setBusy(false)
      setError(
        flow === 'login'
          ? '目前無法啟動 LINE 登入，請稍後再試或改用上方登入按鈕。'
          : '目前無法啟動 LINE 綁定，請稍後再試。',
      )
    }
  }

  const triggerLabel = open
    ? '關閉'
    : isAuthenticated
      ? 'LINE 客服・通知'
      : 'LINE 登入・詢問'

  const rootClassName = [
    'floating-line-root',
    isAuthenticated ? 'floating-line-root--with-dock' : '',
    open ? 'is-open' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            className="floating-line-backdrop"
            aria-hidden="true"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setOpen(false)}
          />
        )}
      </AnimatePresence>

      <div ref={rootRef} className={rootClassName}>
        <AnimatePresence>
          {open && (
            <motion.section
              id="floating-line-panel"
              className="floating-line-panel"
              role="dialog"
              aria-modal="false"
              aria-label="LINE 快速登入與詢問"
              initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: 10, scale: 0.97 }}
              transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="floating-line-sheet-handle" aria-hidden="true" />

              <header className="floating-line-header">
                <div className="floating-line-header__meta">
                  <span className="floating-line-kicker">PAPERBOND × LINE</span>
                  <h2 className="floating-line-title">
                    {isAuthenticated ? '官方 LINE 客服與推播' : 'LINE 登入與詢問'}
                  </h2>
                  <p className="floating-line-subtitle">
                    {isAuthenticated
                      ? '隨時開啟官方 LINE 查看選單、問問題，或確認每週教材完成通知。'
                      : '家長用 LINE 登入，孩子免帳號。'}
                  </p>
                </div>
                <button
                  type="button"
                  className="floating-line-close"
                  onClick={() => setOpen(false)}
                  aria-label="關閉 LINE 視窗"
                >
                  <CloseIcon />
                </button>
              </header>

              <div className="floating-line-actions">
                {!isAuthenticated ? (
                  <>
                    <button
                      type="button"
                      className="floating-line-action floating-line-action--primary"
                      disabled={busy}
                      onClick={() => void handleLineAuth('login')}
                    >
                      <span className="floating-line-action__badge floating-line-action__badge--line" aria-hidden="true">
                        <LineLogoMark size={18} />
                      </span>
                      <span className="floating-line-action__body">
                        <strong>{busy ? '正在前往 LINE…' : '用 LINE 一鍵登入／註冊'}</strong>
                        <span>建立孩子資料或查看教材</span>
                      </span>
                      <span className="floating-line-action__arrow" aria-hidden="true">
                        <ArrowIcon />
                      </span>
                    </button>

                    <a
                      className="floating-line-action floating-line-action--secondary"
                      href={lineOaConfig.addFriendUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="floating-line-action__badge floating-line-action__badge--oa" aria-hidden="true">
                        <LineLogoMark size={18} />
                      </span>
                      <span className="floating-line-action__body">
                        <strong>
                          加入官方 LINE 好友
                          <em className="floating-line-oa-tag">{lineOaConfig.officialAccountId}</em>
                        </strong>
                        <span>私訊詢問、免費體檢與教材通知</span>
                      </span>
                      <span className="floating-line-action__arrow" aria-hidden="true">
                        <ArrowIcon />
                      </span>
                    </a>
                  </>
                ) : (
                  <>
                    <a
                      className="floating-line-action floating-line-action--primary"
                      href={lineOaConfig.addFriendUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="floating-line-action__badge floating-line-action__badge--line" aria-hidden="true">
                        <LineLogoMark size={18} />
                      </span>
                      <span className="floating-line-action__body">
                        <strong>
                          開啟紙屬英文官方 LINE
                          <em className="floating-line-oa-tag">{lineOaConfig.officialAccountId}</em>
                        </strong>
                        <span>查看快速選單、常見問題或私訊詢問</span>
                      </span>
                      <span className="floating-line-action__arrow" aria-hidden="true">
                        <ArrowIcon />
                      </span>
                    </a>

                    <button
                      type="button"
                      className="floating-line-action floating-line-action--secondary"
                      disabled={busy}
                      onClick={() => void handleLineAuth('bind')}
                    >
                      <span className="floating-line-action__badge floating-line-action__badge--oa" aria-hidden="true">
                        <LineLogoMark size={18} />
                      </span>
                      <span className="floating-line-action__body">
                        <strong>{busy ? '正在前往 LINE…' : '一鍵綁定／重新連接 LINE 通知'}</strong>
                        <span>每週教材完成後自動推播提醒</span>
                      </span>
                      <span className="floating-line-action__arrow" aria-hidden="true">
                        <ArrowIcon />
                      </span>
                    </button>
                  </>
                )}
              </div>

              {error && (
                <p className="floating-line-error" role="alert">
                  {error}
                </p>
              )}

              <footer className="floating-line-footer">
                <p style={{ margin: '0 0 0.35rem' }}>
                  <a href={isAuthenticated ? '/guide#study-desk' : '/#usage-modes'} onClick={event => {
                    setOpen(false)
                    handleInternalLink(event)
                  }}>
                    孩子怎麼自己寫？看 1 分鐘圖解 →
                  </a>
                </p>
                <span>有課程或帳號問題？也可寄信至 </span>
                <a href={`mailto:${legalConfig.contactEmail}`}>{legalConfig.contactEmail}</a>
              </footer>
            </motion.section>
          )}
        </AnimatePresence>

        <button
          type="button"
          className={`floating-line-trigger ${open ? 'is-open' : ''}`}
          aria-expanded={open}
          aria-controls="floating-line-panel"
          aria-label={open ? '關閉 LINE 選單' : triggerLabel}
          onClick={() => setOpen((prev) => !prev)}
        >
          <span className="floating-line-trigger__badge" aria-hidden="true">
            {open ? <CloseIcon /> : <LineLogoMark size={18} />}
          </span>
          <span className="floating-line-trigger__label">{triggerLabel}</span>
        </button>
      </div>
    </>
  )
}
