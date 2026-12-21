import { useEffect, useState } from 'react'
import {
  createOrRotateStudyDeskLink,
  getStudyDeskLinkStatus,
  revokeStudyDeskLink,
  setChildStudyDeskReveal,
  type StudyDeskLinkStatus,
} from '../../lib/study-desk-api'

export function StudyDeskControl({
  childId,
  childName,
}: {
  childId: string
  childName: string
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<StudyDeskLinkStatus | null>(null)
  const [latestUrl, setLatestUrl] = useState<string>('')
  const [notice, setNotice] = useState<string>('')
  const [error, setError] = useState<string>('')

  useEffect(() => {
    if (!open || status !== null) return
    let active = true
    setLoading(true)
    setError('')
    void getStudyDeskLinkStatus(childId)
      .then((res) => {
        if (active) setStatus(res)
      })
      .catch(() => {
        if (active) setError('無法載入專屬書桌狀態，請稍後再試。')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [open, status, childId])

  async function handleEnableOrRotate(mode: 'create' | 'rotate') {
    if (busy) return
    if (mode === 'rotate' && !window.confirm(`確定要重新產生 ${childName} 的書桌連結？舊連結會立刻失效。`)) {
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await createOrRotateStudyDeskLink(childId, mode)
      setStatus(res)
      if (res.url) {
        setLatestUrl(res.url)
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(res.url)
          setNotice(mode === 'create' ? '已開啟書桌並複製連結！' : '已換新連結並複製，舊連結已失效。')
        } else {
          setNotice(mode === 'create' ? '已開啟書桌連結。' : '已換新書桌連結。')
        }
      }
    } catch {
      setError('目前無法產生書桌連結，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  async function handleRevoke() {
    if (busy) return
    if (!window.confirm(`確定要停用 ${childName} 的書桌連結？停用後孩子將無法從連結進入。`)) {
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await revokeStudyDeskLink(childId)
      setStatus(res)
      setLatestUrl('')
      setNotice('已停用專屬書桌連結。')
    } catch {
      setError('停用失敗，請稍後再試。')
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

  const lineShareUrl = latestUrl
    ? `https://line.me/R/msg/text/?${encodeURIComponent(`${childName} 的英文專屬書桌連結：\n${latestUrl}`)}`
    : ''

  return (
    <details
      className="study-desk-control-card"
      open={open}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="study-desk-control-summary">
        <div>
          <strong>孩子專屬書桌（選配）</strong>
          <p className="muted">如果孩子有自己的手機或平板，可以開一條免註冊連結給他自己寫</p>
        </div>
        <span aria-hidden="true">{open ? '收起 ⌃' : '設定 ⌄'}</span>
      </summary>

      <div className="study-desk-control-body">
        {loading && <p className="muted" role="status">正在載入書桌狀態…</p>}
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}

        {status && (
          <>
            {!status.enabled ? (
              <div className="study-desk-control-empty">
                <p>目前尚未開啟。開啟後會產生一條 {childName} 專用的書桌連結（看得到教材與進度，看不到家長解答本、回饋或帳務）。</p>
                <button
                  type="button"
                  className="button button-primary"
                  disabled={busy}
                  onClick={() => void handleEnableOrRotate('create')}
                >
                  {busy ? '開啟中…' : `開啟 ${childName} 的專屬書桌連結`}
                </button>
              </div>
            ) : (
              <div className="study-desk-control-active">
                <p className="muted">
                  狀態：<strong>已啟用</strong>
                  {status.lastUsedAt
                    ? ` · 最近使用：${new Date(status.lastUsedAt).toLocaleString('zh-TW')}`
                    : ' · 尚未從孩子裝置開啟過'}
                </p>

                <p className="muted">
                  {latestUrl ? '離開這頁後就無法再複製這條連結，請先傳給孩子。' : '找不到之前的連結？重新產生後，請用 LINE 傳給孩子或複製給他。'}
                  重新產生後，舊連結會立即失效，已儲存的進度會保留。
                </p>
                {latestUrl && (
                  <div className="study-desk-url-box">
                    <code className="study-desk-url-code">{latestUrl}</code>
                    <div className="study-desk-url-actions">
                      <button
                        type="button"
                        className="button button-secondary button-sm"
                        onClick={() => {
                          if (navigator.clipboard?.writeText) {
                            void navigator.clipboard.writeText(latestUrl).then(() => setNotice('已複製連結！'))
                          }
                        }}
                      >
                        複製連結
                      </button>
                      <a
                        className="button button-secondary button-sm"
                        href={lineShareUrl}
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

                <div className="study-desk-manage-actions">
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    disabled={busy}
                    onClick={() => void handleEnableOrRotate('rotate')}
                  >
                    重新產生並傳給孩子
                  </button>
                  <button
                    type="button"
                    className="button button-quiet button-sm"
                    disabled={busy}
                    onClick={() => void handleRevoke()}
                  >
                    停用書桌連結
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </details>
  )
}
