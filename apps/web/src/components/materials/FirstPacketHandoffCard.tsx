import { useEffect, useRef, useState } from 'react'
import { handleInternalLink, navigate } from '../../app/use-route'
import { recordMaterialLearningEvent } from '../../lib/material-learning-analytics'
import type { Material } from '../../lib/materials'
import {
  createOrRotateStudyDeskLink,
  getStudyDeskLinkStatus,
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
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const copied = copyState === 'copied'
  const [error, setError] = useState('')
  const sharedRecordedRef = useRef<string | null>(null)

  const [priorLink, setPriorLink] = useState<StudyDeskLinkStatus | null>(null)
  useEffect(() => {
    if (started) return
    let active = true
    void getStudyDeskLinkStatus(material.child_id).then(status => {
      if (active && status?.enabled) setPriorLink(status)
    }).catch(() => undefined)
    return () => { active = false }
  }, [material.child_id, started])
  const reshare = !started && !linkStatus && priorLink?.createdAt &&
    Date.parse(priorLink.createdAt) >= Date.parse(material.release_at ?? material.created_at)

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
      setCopyState('copied')
      recordSharedOnce()
      return true
    } catch {
      setCopyState('manual')
      return false
    }
  }

  async function handleShareToChild(mode: 'create' | 'rotate' = 'create') {
    if (mode === 'rotate' && !window.confirm('重新產生後，這個孩子原有的書桌連結都會失效。請把新連結傳給孩子。確定重新產生？')) return
    setBusy('share')
    setError('')
    setCopyState('idle')
    try {
      const issued = await createOrRotateStudyDeskLink(material.child_id, mode)
      setLinkStatus(issued)
      if (!issued.enabled || !issued.url) {
        setError('暫時無法產生孩子專屬連結，請稍後再試。')
      } else {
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
      setCopyState('idle')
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
      {!(linkStatus?.enabled && linkStatus.url) && <div className="handoff-primary-action">
        <button
          type="button"
          className={started ? 'button button-secondary' : 'button button-primary'}
          disabled={busy !== null}
          onClick={() => { void handleShareToChild('create') }}
        >
          {busy === 'share' ? '產生專屬連結中…' : reshare ? '再次分享書桌' : '分享書桌連結給孩子'}
        </button>
        <p className="muted" style={{ fontSize: '0.85rem' }}>
          {reshare && (priorLink.lastUsedAt ? '上次的連結已開啟。' : '上次的連結還沒有開啟紀錄。')}
          {childName} 可免登入開啟書桌。不用加 LINE 好友，複製後請傳給孩子。
        </p>
      </div>}

      {linkStatus?.enabled && linkStatus.url && (
        <div className="handoff-share-result" role="status">
          <p style={{ margin: '0 0 0.4rem', fontWeight: 600 }}>
            {copied ? '✓ 已複製邀請訊息，請貼到孩子的聊天室。' : '✓ 孩子專屬書桌連結已準備好'}
            {expiresLabel ? `（有效至 ${expiresLabel}）` : ''}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
            {lineShareUrl && (
              <a
                className={started ? 'button button-secondary button-sm' : 'button button-primary button-sm'}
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
          {copyState === 'manual' && (
            <label>
              無法自動複製，請用 LINE 傳送或手動複製下方連結。
              <input aria-label="書桌分享連結" readOnly value={linkStatus.url} onFocus={event => event.target.select()} />
            </label>
          )}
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
          {busy === 'device' ? '切換中…' : started ? '在這台裝置繼續（孩子模式）' : '在這台裝置開始（孩子模式）'}
        </button>
        {!started && <a className="text-link" href={`/materials/${material.id}`} onClick={handleInternalLink}>家長開啟教材</a>}
      </div>

      {linkStatus && !linkStatus.enabled && !error && <p className="notice notice-success" role="status">已停用所有書桌分享連結。</p>}
      {error && <p className="notice notice-error" role="alert" style={{ marginTop: '0.5rem' }}>{error}</p>}
    </section>
  )
}
