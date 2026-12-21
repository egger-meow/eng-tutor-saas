import { useCallback, useState } from 'react'
import { useResetOnPageReturn } from '../../hooks/use-reset-on-page-return'
import { isLineInAppBrowser, startGoogleAuth, startLineAuth } from '../../lib/social-auth'
import type { ProfileDraft } from '../../lib/profile-form'

export type SocialAuthButtonsProps = {
  mode: 'login' | 'landing_onboarding'
  draft?: ProfileDraft
  returnPath?: string
  lineLabel?: string
  googleLabel?: string
  dividerLabel?: string
  disabled?: boolean
  onError?: (message: string) => void
}

function LineLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12 3C6.48 3 2 6.58 2 11c0 3.96 3.56 7.27 8.37 7.89.33.07.77.22.88.5.1.25.07.64.03.9l-.14.86c-.04.25-.2.99.87.54 1.07-.45 5.76-3.39 7.86-5.8C21.29 14.37 22 12.76 22 11c0-4.42-4.48-8-10-8zm-4.1 10.65H5.77a.47.47 0 0 1-.47-.47V8.76a.47.47 0 1 1 .94 0v3.95h1.66a.47.47 0 1 1 0 .94zm2.02-.47a.47.47 0 1 1-.94 0V8.76a.47.47 0 1 1 .94 0v4.42zm4.82 0a.47.47 0 0 1-.33.45.46.46 0 0 1-.5-.17l-2.18-2.96v2.68a.47.47 0 1 1-.94 0V8.76a.47.47 0 0 1 .32-.45.46.46 0 0 1 .51.18l2.18 2.95V8.76a.47.47 0 1 1 .94 0v4.42zm3.43-2.68a.47.47 0 1 1 0 .94h-1.66v1.27h1.66a.47.47 0 1 1 0 .94h-2.13a.47.47 0 0 1-.47-.47V8.76c0-.26.21-.47.47-.47h2.13a.47.47 0 1 1 0 .94h-1.66v1.27h1.66z"
      />
    </svg>
  )
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
    </svg>
  )
}

export function SocialAuthButtons({
  mode,
  draft,
  returnPath = '/dashboard',
  lineLabel,
  googleLabel = '使用 Google 帳號繼續',
  dividerLabel = '或使用 Email 無密碼登入',
  disabled = false,
  onError,
}: SocialAuthButtonsProps) {
  const [busyProvider, setBusyProvider] = useState<'line' | 'google' | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)
  const inLineWebView = isLineInAppBrowser()

  const resetBusyProvider = useCallback(() => setBusyProvider(null), [])
  useResetOnPageReturn(resetBusyProvider)

  const resolvedLineLabel = lineLabel ?? (
    mode === 'landing_onboarding'
      ? '用 LINE 一鍵登入並開始製作第一週教材'
      : '使用 LINE 快速登入'
  )

  function reportError(message: string) {
    setLocalError(message)
    onError?.(message)
  }

  async function handleLine() {
    if (disabled || busyProvider) return
    setBusyProvider('line')
    setLocalError(null)
    try {
      await startLineAuth({
        flow: mode,
        returnPath,
        draft: mode === 'landing_onboarding' ? draft : undefined,
      })
    } catch (error) {
      console.error('LINE login start failed:', error)
      setBusyProvider(null)
      reportError('目前無法啟動 LINE 登入，請稍後再試或改用 Email 登入。')
    }
  }

  async function handleGoogle() {
    if (disabled || busyProvider) return
    setBusyProvider('google')
    setLocalError(null)
    try {
      await startGoogleAuth(returnPath)
    } catch (error) {
      console.error('Google login start failed:', error)
      setBusyProvider(null)
      reportError(
        inLineWebView
          ? '在 LINE 內建瀏覽器無法啟動 Google 登入，請改用「LINE 登入」，或點右上角「⋯ → 在預設瀏覽器開啟」再試。'
          : '目前無法啟動 Google 登入，請稍後再試或改用 LINE／Email 登入。',
      )
    }
  }

  return (
    <div className="social-auth-group">
      <button
        type="button"
        className="social-auth-btn social-auth-btn--line"
        disabled={disabled || busyProvider !== null}
        onClick={() => void handleLine()}
      >
        <LineLogo />
        <span>{busyProvider === 'line' ? '正在前往 LINE…' : resolvedLineLabel}</span>
      </button>

      <button
        type="button"
        className="social-auth-btn social-auth-btn--google"
        disabled={disabled || busyProvider !== null}
        onClick={() => void handleGoogle()}
      >
        <GoogleLogo />
        <span>{busyProvider === 'google' ? '正在前往 Google…' : googleLabel}</span>
      </button>

      {inLineWebView && (
        <p className="social-auth-webview-hint">
          💡 你目前在 LINE 內建瀏覽器中。建議優先使用上方「LINE 登入」（免輸密碼）；若要改用 Google 登入，請點右上角「⋯ → 在預設瀏覽器開啟」。
        </p>
      )}

      <p className="social-auth-consent">
        繼續即代表同意紙屬英文的{' '}
        <a href="/terms" target="_blank" rel="noreferrer">服務條款</a>
        {' '}與{' '}
        <a href="/privacy" target="_blank" rel="noreferrer">隱私權政策</a>
        ；取得之 Email 僅用於帳號識別、既有帳號合併與每週教材通知。
      </p>

      {localError && (
        <p className="notice notice-error social-auth-error" role="alert">
          {localError}
        </p>
      )}

      {dividerLabel && (
        <div className="social-auth-divider" role="separator">
          <span>{dividerLabel}</span>
        </div>
      )}
    </div>
  )
}
