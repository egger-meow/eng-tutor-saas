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
  const [busy, setBusy] = useState<'student' | 'parent' | null>(null)
  const [error, setError] = useState('')
  const [answerUnlocked, setAnswerUnlocked] = useState(false)
  const released = isMaterialReleased(material)
  const inLineWebView = isLineInAppBrowser()

  useEffect(() => {
    let active = true
    setAnswerUnlocked(false)
    if (released) {
      void canOpenParentAnswer(material.id).then((unlocked) => {
        if (active) setAnswerUnlocked(unlocked)
      }).catch(() => { if (active) setAnswerUnlocked(false) })
    }
    return () => { active = false }
  }, [material.id, released])

  async function download(kind: 'student' | 'parent') {
    setBusy(kind)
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
      setBusy(null)
    }
  }

  const downloads = (
    <>
      <div className="material-actions">
        <button
          className={`button ${showPreviewLink ? 'button-secondary' : ''}`}
          type="button"
          disabled={!released || busy !== null}
          aria-busy={busy === 'student'}
          onClick={() => void download('student')}
        >
          {busy === 'student' && <span className="loading-spinner" aria-hidden="true" style={{ display: 'inline-block', width: 16, height: 16, marginRight: 8 }} />}
          {busy === 'student' ? '準備中…' : released ? '下載學生教材' : '尚未開放下載'}
        </button>
        <button
          className="button button-secondary"
          type="button"
          disabled={!released || !answerUnlocked || busy !== null}
          aria-busy={busy === 'parent'}
          onClick={() => void download('parent')}
        >
          {busy === 'parent' && <span className="loading-spinner" aria-hidden="true" style={{ display: 'inline-block', width: 16, height: 16, marginRight: 8 }} />}
          {busy === 'parent' ? '準備中…' : released && answerUnlocked ? '下載家長解答' : released ? '提交教材後開放解答' : '尚未開放下載'}
        </button>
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
