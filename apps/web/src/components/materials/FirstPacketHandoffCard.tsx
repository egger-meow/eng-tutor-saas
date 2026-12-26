import { useRef, useState } from 'react'
import { navigate } from '../../app/use-route'
import { recordMaterialLearningEvent } from '../../lib/material-learning-analytics'
import { materialDownloadFilename, openMaterialDownload, type Material } from '../../lib/materials'
import {
  createOrRotateStudyDeskLink,
  revokeStudyDeskLink,
  type StudyDeskLinkStatus,
} from '../../lib/study-desk-api'

export interface FirstPacketHandoffCardProps {
  material: Material
  childName: string
  title: string
}

export function FirstPacketHandoffCard({ material, childName, title }: FirstPacketHandoffCardProps) {
  const [busy, setBusy] = useState<'share' | 'device' | 'pdf' | 'revoke' | null>(null)
  const [linkStatus, setLinkStatus] = useState<StudyDeskLinkStatus | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const sharedRecordedRef = useRef<string | null>(null)

  function recordSharedOnce() {
    if (sharedRecordedRef.current === material.id) return
    sharedRecordedRef.current = material.id
    void recordMaterialLearningEvent(material.id, 'desk_link_shared')
  }

  const shareText = linkStatus?.url
    ? `我幫你準備了一篇《${title}》英文閱讀，今天先試試前兩題就好！\n${linkStatus.url}`
    : ''
  const lineShareUrl = shareText
    ? `https://line.me/R/share?text=${encodeURIComponent(shareText)}`
    : ''

  async function handleCopyShareText(text: string) {
    if (!navigator.clipboard?.writeText) return false
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      recordSharedOnce()
      return true
    } catch {
      return false
    }
  }

  async function handleShareToChild(mode: 'create' | 'rotate' = 'create') {
    setBusy('share')
    setError('')
    setCopied(false)
    try {
      const issued = await createOrRotateStudyDeskLink(material.child_id, mode)
      setLinkStatus(issued)
      if (issued.url) {
        const text = `我幫你準備了一篇《${title}》英文閱讀，今天先試試前兩題就好！\n${issued.url}`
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

  async function handleDownloadPdf() {
    setBusy('pdf')
    setError('')
    try {
      await openMaterialDownload(
        material.id,
        'student',
        materialDownloadFilename(childName, material.material_week, 'student', material.week_number ?? null),
      )
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message === 'PDF_PENDING'
          ? 'PDF 正在準備，請稍後再按下載。'
          : '目前無法下載 PDF，請稍後重試。',
      )
    } finally {
      setBusy(null)
    }
  }

  async function handleRevokeLink() {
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
      <div className="handoff-card-head">
        <p className="overline">教材準備好了 · 今天先花約 10 分鐘</p>
        <h3>希望 {childName} 怎麼開始？</h3>
      </div>

      <div className="handoff-primary-action">
        <button
          type="button"
          className="button button-primary"
          disabled={busy !== null}
          onClick={() => { void handleShareToChild('create') }}
        >
          {busy === 'share' ? '產生專屬連結中…' : '傳給孩子開始學習（推薦）'}
        </button>
        <p className="muted" style={{ fontSize: '0.85rem', margin: '0.35rem 0 0' }}>
          孩子用自己的手機或平板免登入就能直接寫；先體驗第一段，再引導綁定 LINE。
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
            {!copied && shareText && (
              <button
                type="button"
                className="button button-quiet button-sm"
                disabled={busy !== null}
                onClick={() => { void handleCopyShareText(shareText) }}
              >
                複製邀請連結
              </button>
            )}
            <button
              type="button"
              className="text-link"
              disabled={busy !== null}
              onClick={() => { void handleShareToChild('rotate') }}
            >
              重新產生並使舊連結失效
            </button>
            <button
              type="button"
              className="text-link"
              disabled={busy !== null}
              onClick={() => { void handleRevokeLink() }}
            >
              撤銷連結
            </button>
          </div>
        </div>
      )}

      <div className="handoff-secondary-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' }}>
        <button
          type="button"
          className="button button-secondary button-sm"
          disabled={busy !== null}
          onClick={() => { void handleStartOnThisDevice() }}
        >
          {busy === 'device' ? '切換中…' : '在這台裝置開始'}
        </button>
        <button
          type="button"
          className="button button-quiet button-sm"
          disabled={busy !== null}
          onClick={() => { void handleDownloadPdf() }}
        >
          {busy === 'pdf' ? '準備 PDF 中…' : '下載列印'}
        </button>
      </div>

      {error && <p className="notice notice-error" role="alert" style={{ marginTop: '0.5rem' }}>{error}</p>}
    </section>
  )
}
