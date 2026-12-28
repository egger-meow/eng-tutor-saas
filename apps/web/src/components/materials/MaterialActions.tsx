import { useEffect, useState } from 'react'
import { Disclosure } from '../layout/Disclosure'
import { isMaterialReleased, materialDownloadFilename, openMaterialDownload, type Material } from '../../lib/materials'
import { isLineInAppBrowser } from '../../lib/social-auth'
import { canOpenParentAnswer } from '../../lib/student-material-api'
import { MaterialLearningStatus } from './MaterialLearningStatus'

type MaterialActionsProps = {
  material: Material
  childName: string
  showPreviewLink?: boolean
  compact?: boolean
}

export function MaterialActions({ material, childName, compact, showPreviewLink = false }: MaterialActionsProps) {
  const [busy, setBusy] = useState({ student: false, parent: false })
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [access, setAccess] = useState<{ id: string; state: 'locked' | 'ready' | 'error' } | null>(null)
  const answer = access?.id === material.id ? access.state : 'loading'
  const released = isMaterialReleased(material)
  const inLineWebView = isLineInAppBrowser()

  useEffect(() => {
    let active = true
    setAccess(null)
    if (released) {
      void canOpenParentAnswer(material.id).then((unlocked) => {
        if (active) setAccess({ id: material.id, state: unlocked ? 'ready' : 'locked' })
      }).catch(() => { if (active) setAccess({ id: material.id, state: 'error' }) })
    }
    return () => { active = false }
  }, [material.id, released, attempt])

  async function download(kind: 'student' | 'parent') {
    setBusy(active => ({ ...active, [kind]: true }))
    setError('')
    try {
      await openMaterialDownload(material.id, kind, materialDownloadFilename(childName, material.material_week, kind, material.week_number ?? null))
    } catch (caught) {
      if (!(caught instanceof Error && caught.message === 'PDF_PENDING')) console.error('Material download failed', caught)
      setError(caught instanceof Error && caught.message === 'PDF_PENDING'
        ? 'PDF 正在準備，可能需要數分鐘。請稍後再按下載；重複按下載不會重複產生工作。'
        : inLineWebView
          ? '在 LINE 內建瀏覽器無法下載 PDF，請點右上角「⋯ → 在預設瀏覽器開啟」，或改用電腦下載列印。'
          : '目前無法下載教材，請稍後再按下載重試。')
    } finally {
      setBusy(active => ({ ...active, [kind]: false }))
    }
  }

  const downloads = (
    <>
      <div className="material-actions">
        <button
          className={`button ${showPreviewLink || compact ? 'button-secondary' : ''}`}
          type="button"
          disabled={!released || busy.student}
          aria-busy={busy.student}
          onClick={() => void download('student')}
        >
          {busy.student && <span className="loading-spinner" aria-hidden="true" style={{ display: 'inline-block', width: 16, height: 16, marginRight: 8 }} />}
          {busy.student ? '準備中…' : released ? '下載學生教材' : '尚未開放下載'}
        </button>
        {released && answer === 'ready' && (
          <button className="button button-secondary" type="button" disabled={busy.parent}
            aria-busy={busy.parent} onClick={() => void download('parent')}>
            {busy.parent ? '準備中…' : '下載家長解答'}
          </button>
        )}
      </div>
      <div aria-live="polite">
        {released && answer === 'loading' && <p className="muted">正在確認家長解答下載權限…</p>}
        {released && answer === 'locked' && <p className="muted">
          交卷後即可下載家長解答。若孩子已寫完紙本，請在
          <a className="text-link" href={`/materials/${material.id}`}>線上教材</a>底部確認紙本完成。
        </p>}
        {released && answer === 'error' && <p role="alert">
          暫時無法確認家長解答下載權限。
          <button className="button button-secondary" type="button" onClick={() => setAttempt(n => n + 1)}>重新確認解答權限</button>
        </p>}
      </div>
      {inLineWebView && released && (
        <p className="muted" style={{ fontSize: '0.85rem', marginTop: 8 }}>
          💡 在 LINE 內若無法直接下載 PDF，請點右上角「⋯ → 在預設瀏覽器開啟」，或改用電腦下載列印。
        </p>
      )}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
    </>
  )

  return (
    <div>
      {!released && material.release_at && <p className="muted">教材已準備完成，於 {new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date(material.release_at))} 開放下載。</p>}
      {showPreviewLink && released && <MaterialLearningStatus key={material.id} materialId={material.id} />}
      {compact && released ? <Disclosure title="下載 PDF">{downloads}</Disclosure> : downloads}
    </div>
  )
}
