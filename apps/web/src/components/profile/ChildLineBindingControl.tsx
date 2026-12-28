import { useEffect, useState } from 'react'
import {
  createChildLineBindCode,
  getChildLineBindingStatus,
  revokeStudyDeskLink,
  setChildStudyDeskReveal,
  unbindChildLine,
  type ChildLineBindCodeResult,
  type ChildLineBindingStatus,
} from '../../lib/child-line-binding-api'

export function ChildLineBindingControl({
  childId,
  childName,
}: {
  childId: string
  childName: string
}) {
  const [attempt, setAttempt] = useState(0)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<ChildLineBindingStatus | null>(null)
  const [bindCode, setBindCode] = useState<ChildLineBindCodeResult | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || status !== null) return
    let active = true
    setLoading(true)
    setError('')
    void getChildLineBindingStatus(childId)
      .then((res) => {
        if (active) setStatus(res)
      })
      .catch(() => {
        if (active) setError('無法載入孩子 LINE 綁定狀態，請稍後再試。')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [open, status, childId, attempt])

  useEffect(() => {
    if (!bindCode) return
    const timer = window.setTimeout(() => {
      setBindCode(null)
      setNotice('綁定碼已過期。如尚未完成綁定，請重新產生。')
    }, Math.max(0, Date.parse(bindCode.expiresAt) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [bindCode])

  useEffect(() => {
    if (!open || !bindCode || !status || busy) return
    let active = true
    let pending = false
    async function refresh() {
      if (!active || pending || document.hidden || !status) return
      pending = true
      try {
        const next = await getChildLineBindingStatus(childId)
        if (active && next.bound && (!status.bound || next.linkedAt !== status.linkedAt)) {
          setStatus(next)
          setBindCode(null)
          setNotice('孩子 LINE 綁定完成。')
          setError('')
        }
      } catch {
        if (active) setError('無法自動確認綁定結果，請重新確認綁定狀態。')
      } finally {
        pending = false
      }
    }
    const timer = window.setInterval(refresh, 8000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    void refresh()
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [childId, open, bindCode, status, busy])

  async function handleGenerateCode() {
    if (busy || !window.confirm('產生新綁定碼會使先前未使用的綁定碼失效。確定產生？')) return
    setBusy(true)
    setError('')
    setNotice('')
    setBindCode(null)
    try {
      const res = await createChildLineBindCode(childId)
      setBindCode(res)
      setNotice('已產生 6 碼綁定碼（15 分鐘內有效），請傳給孩子輸入！')
    } catch {
      setError('目前無法產生綁定碼，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  async function handleCopyShareText() {
    if (!bindCode) return
    try {
      setError('')
      await navigator.clipboard.writeText(bindCode.shareText)
      setNotice('已複製綁定訊息，請傳給孩子並讓孩子依指示輸入綁定碼。')
    } catch {
      setError('無法自動複製，請手動複製下方綁定碼。')
    }
  }

  async function handleUnbind() {
    if (busy) return
    if (!window.confirm(`確定要解除 ${childName} 的 LINE 綁定？解除後孩子將無法從 LINE 連結打開書桌。`)) {
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await unbindChildLine(childId)
      setStatus(res)
      setBindCode(null)
      setNotice('已解除孩子 LINE 綁定。')
    } catch {
      setError('解除綁定失敗，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleReveal(nextReveal: boolean) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await setChildStudyDeskReveal(childId, nextReveal)
      setStatus((prev) => (prev ? { ...prev, revealResults: nextReveal } : prev))
      setNotice(nextReveal ? '已開啟：孩子交卷後可看對錯與參考答案。' : '已關閉：孩子交卷後先不顯示對錯，等爸媽一起對。')
    } catch {
      setError('更新設定失敗，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  async function handleRevokeLegacy() {
    if (busy || !window.confirm('確定停用這個孩子的所有書桌分享連結？先前傳出的連結都會失效。')) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await revokeStudyDeskLink(childId)
      setStatus((prev) => (prev ? { ...prev, legacyStudyDeskEnabled: false } : prev))
      setNotice('已停用所有書桌分享連結。')
    } catch {
      setError('停用所有書桌分享連結失敗，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <details
      className="study-desk-control-card"
      open={open}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="study-desk-control-summary">
        <div>
          <strong>孩子 LINE 綁定與書桌設定</strong>
          <p className="muted">讓孩子用自己的 LINE 收教材，或設定交卷後能否看答案。</p>
        </div>
        <span aria-hidden="true">{open ? '收起 ⌃' : '設定 ⌄'}</span>
      </summary>

      <div className="study-desk-control-body">
        {!loading && <button type="button" className="button button-quiet" disabled={busy}
          onClick={() => { setStatus(null); setBindCode(null); setNotice(''); setAttempt(n => n + 1) }}>重新確認綁定狀態</button>}
        {loading && <p className="muted" role="status">正在載入綁定狀態…</p>}
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}

        {status && (
          <>
            {!status.bound ? (
              <div className="study-desk-control-empty">
                <p>
                  {childName} 尚未綁定孩子專用的 LINE。這不影響家長接收通知。孩子也可以直接用書桌連結學習。
                </p>
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={busy}
                  onClick={() => void handleGenerateCode()}
                >
                  {busy ? '產生中…' : `產生 ${childName} 的 6 碼綁定碼`}
                </button>
              </div>
            ) : (
              <div className="study-desk-control-active">
                <p className="muted">
                  狀態：<strong>已綁定孩子 LINE</strong>
                  {status.lineDisplayName ? `（${status.lineDisplayName}）` : ''}
                  {status.isFriend && !status.unfollowedAt
                    ? ' · 好友中，可接收新教材通知'
                    : ' · ⚠️ 孩子目前未加好友或已封鎖官方帳號，請提醒孩子解除封鎖 @931kxayl'}
                </p>

                <div className="study-desk-manage-actions">
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    disabled={busy}
                    onClick={() => void handleGenerateCode()}
                  >
                    換綁手機（產生新綁定碼）
                  </button>
                  <button
                    type="button"
                    className="button button-quiet button-sm"
                    disabled={busy}
                    onClick={() => void handleUnbind()}
                  >
                    解除孩子 LINE 綁定
                  </button>
                </div>
              </div>
            )}

            {bindCode && (
              <div className="study-desk-url-box" style={{ marginTop: '0.75rem' }}>
                <p className="overline" style={{ marginBottom: '0.25rem' }}>
                  有效至 {new Date(bindCode.expiresAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })} · 單次使用
                </p>
                <p style={{ fontSize: '1.75rem', fontWeight: 800, letterSpacing: '0.18em', margin: '0.25rem 0 0.5rem' }}>
                  {bindCode.code}
                </p>
                <p className="muted" style={{ fontSize: '0.82rem', marginBottom: '0.75rem' }}>
                  請孩子加入 <code>@931kxayl</code> 好友，傳送「我是小孩，要綁定帳號」，再輸入上方 6 碼。完成後此處會自動更新。
                </p>
                <div className="study-desk-url-actions">
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    onClick={() => void handleCopyShareText()}
                  >
                    複製綁定教學訊息
                  </button>
                  <a
                    className="button button-secondary button-sm"
                    href={bindCode.lineShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    用 LINE 傳給孩子
                  </a>
                </div>
              </div>
            )}

                <label className="study-desk-toggle-row">
                  <input
                    type="checkbox"
                    checked={status.revealResults}
                    disabled={busy}
                    onChange={(e) => void handleToggleReveal(e.target.checked)}
                  />
                  <span>
                    <strong>交卷後讓孩子看對錯與參考答案</strong>
                    <small className="muted">（關閉時，孩子交卷只會看到完成畫面，等您一起檢討；家長解答本任何時候都只在家長端。）</small>
                  </span>
                </label>

            {status.legacyStudyDeskEnabled && (
              <p className="muted" style={{ marginTop: '0.75rem', fontSize: '0.85rem' }}>
                目前有可用的書桌分享連結。
                {' '}
                <button
                  type="button"
                  className="text-link"
                  disabled={busy}
                  onClick={() => void handleRevokeLegacy()}
                >
                  停用所有書桌分享連結
                </button>
              </p>
            )}
          </>
        )}
      </div>
    </details>
  )
}
