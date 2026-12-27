import { useRef, useState } from 'react'
import { navigate } from '../../app/use-route'
import { recordMaterialLearningEvent } from '../../lib/material-learning-analytics'
import type { Material } from '../../lib/materials'
import {
  createOrRotateStudyDeskLink,
  revokeStudyDeskLink,
  type StudyDeskLinkStatus,
} from '../../lib/study-desk-api'

export interface FirstPacketHandoffCardProps {
  material: Material
  childName: string
  started?: boolean
  title: string
}

export function FirstPacketHandoffCard({ material, childName, title, started = false }: FirstPacketHandoffCardProps) {
  const [busy, setBusy] = useState<'share' | 'device' | 'revoke' | null>(null)
  const [linkStatus, setLinkStatus] = useState<StudyDeskLinkStatus | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const sharedRecordedRef = useRef<string | null>(null)

  function recordSharedOnce() {
    if (sharedRecordedRef.current === material.id) return
    sharedRecordedRef.current = material.id
    void recordMaterialLearningEvent(material.id, 'desk_link_shared')
  }

  const invitation = started ? `《${title}》可以接著上次的進度繼續寫。` : `我幫你準備了一篇《${title}》英文閱讀，今天先試試前兩題就好！`
  const shareText = linkStatus?.url
    ? `${invitation}\n${linkStatus.url}`
    : ''
  const lineShareUrl = shareText
    ? `https://line.me/R/share?text=${encodeURIComponent(shareText)}`
    : ''

  async function handleCopyShareText(text: string) {
    setError('')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      recordSharedOnce()
      return true
    } catch {
      setError('無法自動複製，請用 LINE 傳送或長按下方連結自行複製。')
      return false
    }
  }

  async function handleShareToChild(mode: 'create' | 'rotate' = 'create') {
    if (mode === 'rotate' && !window.confirm('重新產生後，這個孩子原有的書桌連結都會失效。請把新連結傳給孩子。確定重新產生？')) return
    setBusy('share')
    setError('')
    setCopied(false)
    try {
      const issued = await createOrRotateStudyDeskLink(material.child_id, mode)
      setLinkStatus(issued)
      if (issued.url) {
        const text = `${invitation}\n${issued.url}`
        await handleCopyShareText(text)
      }
    } catch {
      setError('暫時無法產生孩子專屬連結，請稍後再試。')
    } finally {
      setBusy(null)
    }
  }

  async function handleStartOnThisDevice() {
    setBusy('device')
    setError('')
    try {
      const issued = await createOrRotateStudyDeskLink(material.child_id, 'create_shared_device')
      if (!issued.rawToken) {
        setError('暫時無法切換到這台裝置，請稍後再試。')
        return
      }
      navigate(`/study/${material.id}?t=${encodeURIComponent(issued.rawToken)}&mode=shared_device`)
    } catch {
      setError('暫時無法開啟這台裝置的孩子模式，請稍後再試。')
    } finally {
      setBusy(null)
    }
  }

  async function handleRevokeLink() {
    if (!window.confirm('確定撤銷這個孩子的所有書桌分享連結？孩子將無法再用原連結進入書桌。')) return
    setBusy('revoke')
    setError('')
    try {
      const revoked = await revokeStudyDeskLink(material.child_id)
      setLinkStatus(revoked)
      setCopied(false)
    } catch {
      setError('目前無法撤銷連結，請稍後再試。')
    } finally {
      setBusy(null)
    }
  }

  const expiresLabel = linkStatus?.expiresAt
    ? new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric' }).format(
        new Date(linkStatus.expiresAt),
      )
    : null

  return (
    <section className="first-packet-handoff-card" aria-label="交給孩子開始學習">
      {!started && <div className="handoff-card-head">
        <p className="overline">教材準備好了 · 今天先花約 10 分鐘</p>
        <h3>希望 {childName} 怎麼開始？</h3>
      </div>}

      <div className="handoff-primary-action">
        <button
          type="button"
          className={started ? 'button button-secondary' : 'button button-primary'}
          disabled={busy !== null}
          onClick={() => { void handleShareToChild('create') }}
        >
          {busy === 'share' ? '產生專屬連結中…' : started ? '分享書桌連結給孩子' : '傳給孩子開始學習（推薦）'}
        </button>
        <p className="muted" style={{ fontSize: '0.85rem' }}>
          孩子可用自己的手機或平板開啟連結，不需登入或綁定 LINE。
        </p>
      </div>

      {linkStatus?.enabled && linkStatus.url && (
        <div className="handoff-share-result" role="status">
          <p style={{ margin: '0 0 0.4rem', fontWeight: 600 }}>
            {copied ? '✓ 已複製給孩子的邀請訊息！' : '✓ 孩子專屬書桌連結已準備好'}
            {expiresLabel ? `（有效至 ${expiresLabel}）` : ''}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
            {lineShareUrl && (
              <a
                className="button button-secondary button-sm"
                href={lineShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => recordSharedOnce()}
              >
                用 LINE 傳給孩子 →
              </a>
            )}
            {shareText && (
              <button
                type="button"
                className="button button-quiet button-sm"
                disabled={busy !== null}
                onClick={() => { void handleCopyShareText(shareText) }}
              >
                {copied ? '再次複製' : '複製邀請連結'}
              </button>
            )}
          </div>
          {!copied && error && <input aria-label="書桌分享連結" readOnly value={linkStatus.url} onFocus={event => event.target.select()} />}
          <details className="share-management">
            <summary>管理分享連結</summary>
            <p>以下操作會讓這個孩子所有舊的書桌分享連結失效。</p>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy !== null}
              onClick={() => { void handleShareToChild('rotate') }}
            >
              重新產生連結
            </button>
            <button
              type="button"
              className="button button-secondary revoke-link"
              disabled={busy !== null}
              onClick={() => { void handleRevokeLink() }}
            >
              撤銷所有分享連結
            </button>
          </details>
        </div>
      )}

      <div className="handoff-secondary-actions">
        <button
          type="button"
          className="button button-secondary button-sm"
          disabled={busy !== null}
          onClick={() => { void handleStartOnThisDevice() }}
        >
          {busy === 'device' ? '切換中…' : started ? '在這台裝置繼續（孩子模式）' : '在這台裝置開始'}
        </button>
      </div>

      {error && <p className="notice notice-error" role="alert" style={{ marginTop: '0.5rem' }}>{error}</p>}
    </section>
  )
}
