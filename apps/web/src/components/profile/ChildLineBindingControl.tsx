import { useEffect, useId, useState } from 'react'
import { Disclosure } from '../layout/Disclosure'
import {
  createChildLineBindCode,
  getChildLineBindingStatus,
  revokeStudyDeskLink,
  setChildStudyDeskReveal,
  unbindChildLine,
  type ChildLineBindCodeResult,
  type ChildLineBindingStatus,
} from '../../lib/child-line-binding-api'

type BusyAction = 'refresh' | 'generate' | 'unbind' | 'reveal' | 'revoke' | null
type PendingConfirm = 'rebind' | 'regenerate' | 'unbind' | 'revokeLegacy' | null

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      className={`child-desk-refresh-icon${spinning ? ' is-spinning' : ''}`}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M16.25 10a6.25 6.25 0 1 1-1.6-4.18M16.25 4.25v3.1h-3.1"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function ChildLineBindingControl({
  childId,
  childName,
}: {
  childId: string
  childName: string
}) {
  const revealSwitchId = useId()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [busyAction, setBusyAction] = useState<BusyAction>(null)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [status, setStatus] = useState<ChildLineBindingStatus | null>(null)
  const [bindCode, setBindCode] = useState<ChildLineBindCodeResult | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const isBusy = busyAction !== null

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
  }, [open, status, childId])

  useEffect(() => {
    if (!bindCode) return
    const timer = window.setTimeout(() => {
      setBindCode(null)
      setPendingConfirm((curr) => (curr === 'regenerate' ? null : curr))
      setNotice('綁定碼已過期。如尚未完成綁定，請重新產生。')
    }, Math.max(0, Date.parse(bindCode.expiresAt) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [bindCode])

  useEffect(() => {
    if (!open || !bindCode || !status || isBusy) return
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
          setPendingConfirm(null)
          setNotice('孩子 LINE 綁定完成。')
          setError('')
        }
      } catch {
        if (active) setError('無法自動確認綁定結果，請點右上角「重新確認」。')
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
  }, [childId, open, bindCode, status, isBusy])

  async function handleRefresh() {
    if (isBusy) return
    setBusyAction('refresh')
    setError('')
    try {
      const next = await getChildLineBindingStatus(childId)
      const completedBinding =
        bindCode !== null &&
        next.bound &&
        (!status || !status.bound || next.linkedAt !== status.linkedAt)
      setStatus(next)
      if (completedBinding) {
        setBindCode(null)
        setPendingConfirm(null)
        setNotice('孩子 LINE 綁定完成。')
      } else if (status !== null) {
        setNotice('已更新最新綁定狀態。')
      }
    } catch {
      setError('無法載入孩子 LINE 綁定狀態，請稍後再試。')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleGenerateCode() {
    if (isBusy) return
    setBusyAction('generate')
    setPendingConfirm(null)
    setError('')
    setNotice('')
    try {
      const res = await createChildLineBindCode(childId)
      setBindCode(res)
      setNotice('已產生 6 碼綁定碼（15 分鐘內有效），請傳給孩子輸入。')
    } catch {
      setError('目前無法產生綁定碼，請稍後再試。')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleCopyShareText() {
    if (!bindCode) return
    try {
      setError('')
      await navigator.clipboard.writeText(bindCode.shareText)
      setNotice('已複製綁定訊息，請傳給孩子並讓孩子依指示輸入綁定碼。')
    } catch {
      setError('無法自動複製，請手動複製上方 6 碼綁定碼。')
    }
  }

  async function handleUnbind() {
    if (isBusy) return
    setBusyAction('unbind')
    setPendingConfirm(null)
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
      setBusyAction(null)
    }
  }

  async function handleToggleReveal(nextReveal: boolean) {
    if (isBusy) return
    setBusyAction('reveal')
    setError('')
    setNotice('')
    try {
      await setChildStudyDeskReveal(childId, nextReveal)
      setStatus((prev) => (prev ? { ...prev, revealResults: nextReveal } : prev))
      setNotice(
        nextReveal
          ? '已開啟：孩子交卷後可看對錯與參考答案。'
          : '已關閉：孩子交卷後先不顯示對錯，等您一起檢討。',
      )
    } catch {
      setError('更新設定失敗，請稍後再試。')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleRevokeLegacy() {
    if (isBusy) return
    setBusyAction('revoke')
    setPendingConfirm(null)
    setError('')
    setNotice('')
    try {
      await revokeStudyDeskLink(childId)
      setStatus((prev) => (prev ? { ...prev, legacyStudyDeskEnabled: false } : prev))
      setNotice('已停用所有書桌分享連結。')
    } catch {
      setError('停用所有書桌分享連結失敗，請稍後再試。')
    } finally {
      setBusyAction(null)
    }
  }

  const isBoundFriend = Boolean(status?.bound && status.isFriend && !status.unfollowedAt)
  const statusBadge = !status
    ? null
    : !status.bound
      ? { className: 'is-unbound', label: '尚未綁定' }
      : isBoundFriend
        ? { className: 'is-bound', label: '已綁定 · 可收通知' }
        : { className: 'is-warning', label: '已綁定 · 尚未加好友' }

  const revealResults = Boolean(status?.revealResults)

  return (
    <Disclosure
      className="study-desk-control-card child-desk-settings"
      triggerClassName="study-desk-control-summary"
      title="孩子 LINE 綁定與書桌設定"
      hint="讓孩子用自己的 LINE 收教材，或設定交卷後能否看答案。"
      open={open}
      onOpenChange={setOpen}
    >
      <div className="child-desk-panel">
        {error && (
          <p className="notice notice-error child-desk-alert" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="notice notice-success child-desk-alert" role="status">
            {notice}
          </p>
        )}

        {loading && !status && (
          <p className="muted child-desk-loading" role="status">
            <span className="loading-spinner child-desk-spinner" aria-hidden="true" />
            正在載入綁定狀態…
          </p>
        )}

        {!loading && !status && error && (
          <button
            type="button"
            className="button button-secondary child-desk-retry-btn"
            disabled={isBusy}
            onClick={() => void handleRefresh()}
          >
            {busyAction === 'refresh' ? '載入中…' : '重新載入狀態'}
          </button>
        )}

        {status && (
          <>
            <section className="child-desk-section" aria-label="孩子專用 LINE">
              <div className="child-desk-section-head">
                <div className="child-desk-title-group">
                  <h4 className="child-desk-section-title">孩子專用 LINE</h4>
                  {statusBadge && (
                    <span className={`child-desk-status-badge ${statusBadge.className}`}>
                      <span className="child-desk-status-dot" aria-hidden="true" />
                      {statusBadge.label}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="child-desk-refresh-btn"
                  disabled={isBusy}
                  onClick={() => void handleRefresh()}
                >
                  <RefreshIcon spinning={busyAction === 'refresh'} />
                  <span>{busyAction === 'refresh' ? '確認中…' : '重新確認'}</span>
                </button>
              </div>

              {!status.bound ? (
                !bindCode && (
                  <>
                    <p className="child-desk-desc">
                      {childName} 目前尚未綁定專用 LINE。綁定後孩子可用自己的 LINE 收教材；不綁定也不影響家長接收通知，仍可用書桌連結學習。
                    </p>
                    <button
                      type="button"
                      className="button child-desk-primary-btn"
                      disabled={isBusy}
                      onClick={() => void handleGenerateCode()}
                    >
                      {busyAction === 'generate' ? '產生中…' : `產生 ${childName} 的 6 碼綁定碼`}
                    </button>
                  </>
                )
              ) : (
                <>
                  <p className="child-desk-bound-meta">
                    已連結帳號：<strong>{status.lineDisplayName ?? '孩子專用 LINE'}</strong>
                  </p>

                  {!isBoundFriend && (
                    <p className="child-desk-warning-box" role="note">
                      孩子目前未加好友或已封鎖官方帳號，暫時無法收到新教材通知。請提醒孩子加入或解除封鎖{' '}
                      <code className="child-desk-oa-id">@931kxayl</code>。
                    </p>
                  )}

                  {pendingConfirm === 'rebind' ? (
                    <div className="child-desk-inline-confirm" role="region" aria-label="確認換綁手機">
                      <p>產生新綁定碼會使先前未使用的綁定碼失效。確定要為 {childName} 產生新綁定碼嗎？</p>
                      <div className="child-desk-inline-confirm-actions">
                        <button
                          type="button"
                          className="button child-desk-action-btn"
                          disabled={isBusy}
                          onClick={() => void handleGenerateCode()}
                        >
                          {busyAction === 'generate' ? '產生中…' : '確認產生新綁定碼'}
                        </button>
                        <button
                          type="button"
                          className="button button-secondary child-desk-action-btn"
                          disabled={isBusy}
                          onClick={() => setPendingConfirm(null)}
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  ) : pendingConfirm === 'unbind' ? (
                    <div className="child-desk-inline-confirm is-danger" role="region" aria-label="確認解除綁定">
                      <p>確定要解除 {childName} 的 LINE 綁定嗎？解除後孩子將無法再從 LINE 連結打開書桌。</p>
                      <div className="child-desk-inline-confirm-actions">
                        <button
                          type="button"
                          className="child-desk-danger-solid-btn"
                          disabled={isBusy}
                          onClick={() => void handleUnbind()}
                        >
                          {busyAction === 'unbind' ? '解除中…' : '確認解除綁定'}
                        </button>
                        <button
                          type="button"
                          className="button button-secondary child-desk-action-btn"
                          disabled={isBusy}
                          onClick={() => setPendingConfirm(null)}
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="child-desk-action-row">
                      <button
                        type="button"
                        className="button button-secondary child-desk-action-btn"
                        disabled={isBusy}
                        onClick={() => setPendingConfirm('rebind')}
                      >
                        換綁手機
                      </button>
                      <button
                        type="button"
                        className="child-desk-danger-btn"
                        disabled={isBusy}
                        onClick={() => setPendingConfirm('unbind')}
                      >
                        解除綁定
                      </button>
                    </div>
                  )}
                </>
              )}

              {bindCode && (
                <div className="child-desk-code-card" role="region" aria-label="6 碼綁定碼">
                  <div className="child-desk-code-meta">
                    <p className="child-desk-code-eyebrow">6 碼綁定碼</p>
                    <span className="child-desk-code-expiry">
                      有效至{' '}
                      {new Date(bindCode.expiresAt).toLocaleTimeString('zh-TW', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                      })}{' '}
                      · 單次使用
                    </span>
                  </div>

                  <p className="child-desk-code-value">{bindCode.code}</p>

                  <p className="child-desk-code-waiting">
                    <span className="child-desk-pulse-dot" aria-hidden="true" />
                    孩子輸入後，此處會自動更新綁定狀態。
                  </p>

                  <ol className="child-desk-steps">
                    <li>
                      <span>
                        加入官方 LINE <code className="child-desk-oa-id">@931kxayl</code> 好友
                      </span>
                    </li>
                    <li>
                      <span>
                        傳送「<strong>我是小孩，要綁定帳號</strong>」
                      </span>
                    </li>
                    <li>
                      <span>輸入上方 6 碼完成綁定</span>
                    </li>
                  </ol>

                  <div className="child-desk-code-actions">
                    <a
                      className="button child-desk-code-primary"
                      href={bindCode.lineShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      用 LINE 傳給孩子
                    </a>
                    <button
                      type="button"
                      className="button button-secondary child-desk-code-secondary"
                      onClick={() => void handleCopyShareText()}
                    >
                      複製綁定教學訊息
                    </button>
                  </div>

                  <div className="child-desk-code-footer">
                    {pendingConfirm === 'regenerate' ? (
                      <div className="child-desk-inline-confirm" role="region" aria-label="確認重新產生綁定碼">
                        <p>重新產生會使上方尚未使用的綁定碼立即失效。確定要重新產生嗎？</p>
                        <div className="child-desk-inline-confirm-actions">
                          <button
                            type="button"
                            className="button child-desk-action-btn"
                            disabled={isBusy}
                            onClick={() => void handleGenerateCode()}
                          >
                            {busyAction === 'generate' ? '產生中…' : '確認重新產生'}
                          </button>
                          <button
                            type="button"
                            className="button button-secondary child-desk-action-btn"
                            disabled={isBusy}
                            onClick={() => setPendingConfirm(null)}
                          >
                            取消
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="child-desk-text-action"
                        disabled={isBusy}
                        onClick={() => setPendingConfirm('regenerate')}
                      >
                        重新產生綁定碼
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>

            <section className="child-desk-section child-desk-section--settings" aria-label="線上書桌設定">
              <h4 className="child-desk-section-title">線上書桌設定</h4>

              <label className="child-desk-setting-row" htmlFor={revealSwitchId}>
                <span className="child-desk-setting-copy">
                  <span className="child-desk-setting-title">交卷後讓孩子看對錯與參考答案</span>
                  <span className="child-desk-setting-desc">
                    {revealResults
                      ? '目前開啟：孩子交卷後可看對錯與參考答案；家長解答本任何時候都只在家長端。'
                      : '目前關閉：孩子交卷後只會看到完成畫面，等您一起檢討；家長解答本任何時候都只在家長端。'}
                  </span>
                </span>
                <span className="child-desk-switch">
                  <input
                    id={revealSwitchId}
                    type="checkbox"
                    role="switch"
                    className="child-desk-switch-input"
                    checked={revealResults}
                    disabled={isBusy}
                    onChange={(e) => void handleToggleReveal(e.target.checked)}
                  />
                  <span className="child-desk-switch-track" aria-hidden="true">
                    <span className="child-desk-switch-thumb" />
                  </span>
                </span>
              </label>

              {status.legacyStudyDeskEnabled && (
                <div className={`child-desk-legacy-card${pendingConfirm === 'revokeLegacy' ? ' is-confirming' : ''}`}>
                  <div className="child-desk-legacy-row">
                    <div className="child-desk-legacy-copy">
                      <span className="child-desk-legacy-title">書桌分享連結</span>
                      <span className="child-desk-legacy-desc">
                        {pendingConfirm === 'revokeLegacy'
                          ? `確定停用 ${childName} 的所有書桌分享連結嗎？先前傳出的連結都會立即失效。`
                          : '目前有可用的書桌分享連結。停用後，先前傳出的連結都會立即失效。'}
                      </span>
                    </div>
                    {pendingConfirm !== 'revokeLegacy' && (
                      <button
                        type="button"
                        className="child-desk-danger-btn"
                        disabled={isBusy}
                        onClick={() => setPendingConfirm('revokeLegacy')}
                      >
                        停用所有書桌分享連結
                      </button>
                    )}
                  </div>

                  {pendingConfirm === 'revokeLegacy' && (
                    <div className="child-desk-legacy-confirm-actions" role="region" aria-label="確認停用所有書桌分享連結">
                      <button
                        type="button"
                        className="child-desk-danger-solid-btn"
                        disabled={isBusy}
                        onClick={() => void handleRevokeLegacy()}
                      >
                        {busyAction === 'revoke' ? '停用中…' : '確認停用連結'}
                      </button>
                      <button
                        type="button"
                        className="button button-secondary child-desk-action-btn"
                        disabled={isBusy}
                        onClick={() => setPendingConfirm(null)}
                      >
                        取消
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </Disclosure>
  )
}
