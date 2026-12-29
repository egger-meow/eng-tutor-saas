import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { handleInternalLink } from '../../app/use-route'
import type { RouteName } from '../../app/routes'
import { useParentLineBinding } from '../../hooks/use-parent-line-binding'
import { useResetOnPageReturn } from '../../hooks/use-reset-on-page-return'
import { legalConfig, lineOaConfig } from '../../lib/config'
import { startLineAuth } from '../../lib/social-auth'
import '../../styles/floating-line.css'

const HIDDEN_CONCIERGE_ROUTES = new Set<RouteName>([
  'pay',
  'billing',
  'auth-callback',
  'material',
  'study',
  'study-material',
  'authenticated-material',
  'child-assessment',
  'child-new',
  'child-edit',
  'checkup',
  'waitlist',
  'child-materials',
  'feedback',
  'parent-guide-feedback',
])

/**
 * Determines whether the floating LINE concierge should be visible.
 * Always hidden on distraction-sensitive student reading/assessment views, checkout, and OAuth callback.
 * For unauthenticated visitors, shown on public routes.
 * For authenticated parents, shown only when NOT yet connected & OA friend, and hidden on dashboard
 * (which already displays the top LineBindingBanner).
 */
export function shouldShowFloatingLineConcierge(
  routeName: RouteName,
  isAuthenticated = false,
  isLineConnectedAndFriend = false,
): boolean {
  if (HIDDEN_CONCIERGE_ROUTES.has(routeName)) return false
  if (!isAuthenticated) return true
  if (isLineConnectedAndFriend) return false
  if (routeName === 'dashboard') return false
  return true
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

const STORAGE_KEY = 'paperbond:line-concierge-hidden'

function readHiddenPreference(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage?.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function writeHiddenPreference(hidden: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (hidden) {
      window.localStorage?.setItem(STORAGE_KEY, '1')
    } else {
      window.localStorage?.removeItem(STORAGE_KEY)
    }
  } catch {
    // Ignore storage quota or privacy-mode failures.
  }
}

function CloseIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" focusable="false">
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
  parentId?: string | null
  routeName: RouteName
  defaultOpen?: boolean
  initialLineBound?: boolean
}

/**
 * Editorial floating LINE concierge pill + desktop popover / mobile bottom-sheet.
 * - Unauthenticated visitors: one-tap LINE Login and Official Account access.
 * - Authenticated unbound parents (non-dashboard parent routes): one-tap LINE bind reminder
 *   that disappears automatically once connected & added as an OA friend.
 */
export function FloatingLineConcierge({
  isAuthenticated,
  parentId,
  routeName,
  defaultOpen = false,
  initialLineBound,
}: FloatingLineConciergeProps) {
  const [open, setOpen] = useState(defaultOpen)
  const [hidden, setHidden] = useState<boolean>(() => readHiddenPreference())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const reduceMotion = useReducedMotion()

  const resetBusy = useCallback(() => setBusy(false), [])
  useResetOnPageReturn(resetBusy)

  const { loading: bindingLoading, failed, isConnectedAndFriend } = useParentLineBinding(
    isAuthenticated ? parentId : null,
    initialLineBound,
  )

  const visible = shouldShowFloatingLineConcierge(routeName, isAuthenticated, isConnectedAndFriend)

  useEffect(() => {
    setOpen(defaultOpen)
    setError(null)
  }, [routeName, defaultOpen])

  useEffect(() => {
    if (!open || hidden) return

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
  }, [open, hidden])

  if (isAuthenticated && initialLineBound === undefined && bindingLoading) return null
  if (failed || !visible) return null

  function handleHide(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation()
    setOpen(false)
    setHidden(true)
    writeHiddenPreference(true)
  }

  function handleRestore() {
    setHidden(false)
    writeHiddenPreference(false)
  }

  const isBindMode = isAuthenticated

  async function handleLineAuth() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await startLineAuth({
        flow: isBindMode ? 'bind' : 'login',
        returnPath: '/dashboard',
      })
    } catch (caught) {
      console.error('Floating LINE auth failed:', caught)
      setBusy(false)
      setError(
        isBindMode
          ? '目前無法啟動 LINE 綁定，請稍後再試或前往學習書桌頂部操作。'
          : '目前無法啟動 LINE 登入，請稍後再試或改用上方登入按鈕。',
      )
    }
  }

  const triggerLabel = open ? '關閉' : (isBindMode ? '綁定 LINE 通知' : 'LINE 登入・詢問')
  const panelAriaLabel = isBindMode ? '綁定 LINE 通知' : 'LINE 快速登入與詢問'
  const rootClassName = [
    'floating-line-root',
    open && !hidden ? 'is-open' : '',
    hidden ? 'is-hidden' : '',
  ].filter(Boolean).join(' ')

  if (hidden) {
    return (
      <div ref={rootRef} className={rootClassName}>
        <button
          type="button"
          className="floating-line-restore"
          aria-label="顯示 LINE 按鈕"
          title="顯示 LINE 按鈕"
          onClick={handleRestore}
        >
          <LineLogoMark size={20} />
        </button>
      </div>
    )
  }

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
              aria-label={panelAriaLabel}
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
                    {isBindMode ? '綁定 LINE 接收教材通知' : 'LINE 登入與詢問'}
                  </h2>
                  <p className="floating-line-subtitle">
                    {isBindMode
                      ? '家長綁定並加入官方帳號好友後，可查進度、收教材通知和交卷摘要。'
                      : '家長可用 LINE 登入。孩子用書桌連結就能寫，不必註冊。'}
                  </p>
                </div>
                <button
                  type="button"
                  className="floating-line-close"
                  onClick={() => setOpen(false)}
                  aria-label="關閉 LINE 視窗"
                >
                  <CloseIcon size={18} />
                </button>
              </header>

              <div className="floating-line-actions">
                <button
                  type="button"
                  className="floating-line-action floating-line-action--primary"
                  disabled={busy}
                  onClick={() => void handleLineAuth()}
                >
                  <span className="floating-line-action__badge floating-line-action__badge--line" aria-hidden="true">
                    <LineLogoMark size={18} />
                  </span>
                  <span className="floating-line-action__body">
                    <strong>
                      {busy
                        ? '正在前往 LINE…'
                        : isBindMode
                          ? '一鍵綁定 LINE 通知'
                          : '用 LINE 一鍵登入／註冊'}
                    </strong>
                    <span>
                      {isBindMode
                        ? '綁定並加好友後，此提醒會自動隱藏'
                        : '建立孩子資料或查看教材'}
                    </span>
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
                    <span>私訊詢問、免費體檢，綁定後可收通知</span>
                  </span>
                  <span className="floating-line-action__arrow" aria-hidden="true">
                    <ArrowIcon />
                  </span>
                </a>
              </div>

              {error && (
                <p className="floating-line-error" role="alert">
                  {error}
                </p>
              )}

              <footer className="floating-line-footer">
                <p style={{ margin: '0 0 0.35rem' }}>
                  <a href="/#usage-modes" onClick={event => {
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

        <div className="floating-line-trigger-wrap">
          {!open && (
            <button
              type="button"
              className="floating-line-hide"
              aria-label="隱藏 LINE 按鈕"
              title="隱藏 LINE 按鈕"
              onClick={handleHide}
            >
              <CloseIcon size={12} />
            </button>
          )}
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
      </div>
    </>
  )
}
