import { useEffect, useState } from 'react'
import {
  getChildSerialStatus,
  setChildReadingMode,
  startNewSerialArc,
  type ChildSerialStatus,
  type ReadingMode,
} from '../../lib/serial-mode'

export function ChildSerialModeCard({ childId, childName }: { childId: string; childName: string }) {
  const [status, setStatus] = useState<ChildSerialStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void getChildSerialStatus(childId)
      .then((res) => {
        if (active) setStatus(res)
      })
      .catch(() => {
        // Keep silent if migration isn't applied yet in the connected environment.
      })
    return () => {
      active = false
    }
  }, [childId])

  if (!status) return null

  const switchMode = async (mode: ReadingMode) => {
    if (mode === status.readingMode) return
    setBusy(true)
    setError(null)
    try {
      const updated = await setChildReadingMode(childId, mode)
      setStatus(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新閱讀模式失敗，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  const handleResetArc = async () => {
    setBusy(true)
    setError(null)
    try {
      const updated = await startNewSerialArc(childId)
      setStatus(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : '重設連載失敗，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-label={`${childName} 的閱讀模式`}
      style={{
        margin: '0.85rem 0',
        padding: '0.9rem 1rem',
        borderRadius: '12px',
        border: '1px solid #dfd7c7',
        background: '#fffdf7',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div>
          <strong style={{ fontSize: '0.92rem', color: '#173f35' }}>閱讀模式（{childName}）</strong>
          <div style={{ fontSize: '0.8rem', color: '#5c6962', marginTop: '0.15rem' }}>
            {status.readingMode === 'serial'
              ? status.examSprintPaused
                ? '段考衝刺期間自動暫停連載，考完會從原本集數繼續。'
                : status.activeArc
                  ? `進行中 EP.0${status.activeArc.currentEpisode} / 03 · ${status.activeArc.titleZh}`
                  : '下一份教材將開啟全新的 3 集真實知識連載（EP.01）。'
              : '每份教材探索一個獨立的真實興趣主題。'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button
            type="button"
            disabled={busy}
            className={`button ${status.readingMode === 'explore' ? 'button-primary' : 'button-secondary'}`}
            style={{ fontSize: '0.8rem', padding: '0.35rem 0.7rem' }}
            onClick={() => void switchMode('explore')}
          >
            自由探索
          </button>
          <button
            type="button"
            disabled={busy}
            className={`button ${status.readingMode === 'serial' ? 'button-primary' : 'button-secondary'}`}
            style={{ fontSize: '0.8rem', padding: '0.35rem 0.7rem' }}
            onClick={() => void switchMode('serial')}
          >
            3 集主題連載
          </button>
        </div>
      </div>
      {status.readingMode === 'serial' && status.activeArc && !status.examSprintPaused && (
        <div style={{ marginTop: '0.55rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.8rem', color: '#4d5b54' }}>
          <span>
            {status.activeArc.pendingChoiceLabelZh
              ? `已鎖定下一集路線：${status.activeArc.pendingChoiceLabelZh}`
              : '完成當前集數並提交後，孩子可選擇下一集的探索路線。'}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResetArc()}
            style={{ background: 'none', border: 'none', color: '#9c4827', cursor: 'pointer', textDecoration: 'underline', fontSize: '0.78rem', padding: 0 }}
          >
            重新開一組連載
          </button>
        </div>
      )}
      {error && <p role="alert" style={{ margin: '0.45rem 0 0', fontSize: '0.8rem', color: '#9c2d1f' }}>{error}</p>}
    </section>
  )
}
