import { useEffect, useState } from 'react'
import {
  getChildSerialStatus,
  saveSerialEpisodeChoice,
  setChildReadingMode,
  startNewSerialArc,
  type SerialEpisodeData,
} from '../../../lib/serial-mode'

export function SerialEpisodeBanner({ episode }: { episode: SerialEpisodeData | null }) {
  const [recapOpen, setRecapOpen] = useState(true)
  if (!episode) return null

  return (
    <section
      aria-label="連載集數導覽"
      style={{
        margin: '0 0 1.25rem',
        padding: '0.85rem 1rem',
        borderLeft: '4px solid #c96c43',
        borderRadius: 'var(--radius-control, 10px)',
        background: '#fbf7ee',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#9c4827', fontSize: '0.92rem' }}>
          <span>連載 EP.0{episode.episodeNumber} / 0{episode.totalEpisodes}</span>
          <span style={{ color: 'var(--color-ink, #173f35)' }}>· {episode.arcTitleZh}</span>
        </div>
        {episode.recapZh && (
          <button
            type="button"
            onClick={() => setRecapOpen((open) => !open)}
            style={{
              background: 'none',
              border: 'none',
              color: '#5b6760',
              fontSize: '0.82rem',
              cursor: 'pointer',
              padding: 0,
              textDecoration: 'underline',
            }}
          >
            {recapOpen ? '收合前情提要' : '展開前情提要'}
          </button>
        )}
      </div>
      {episode.recapZh && recapOpen && (
        <p style={{ margin: '0.55rem 0 0', fontSize: '0.9rem', lineHeight: 1.6, color: '#394841' }}>
          <strong>前情提要：</strong>{episode.recapZh}
        </p>
      )}
    </section>
  )
}

export function SerialEpisodeChoiceCard({
  materialId,
  childId,
  episode,
}: {
  materialId: string
  childId: string
  episode: SerialEpisodeData | null
}) {
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null)
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [finaleStatus, setFinaleStatus] = useState<'idle' | 'new-arc' | 'explore'>('idle')

  useEffect(() => {
    if (!episode || episode.episodeNumber === 3) return
    let active = true
    void getChildSerialStatus(childId)
      .then((status) => {
        if (!active) return
        if (
          status.activeArc?.pendingChoiceSourceMaterialId === materialId &&
          status.activeArc.pendingChoiceId
        ) {
          setSelectedChoiceId(status.activeArc.pendingChoiceId)
          setSelectedLabel(status.activeArc.pendingChoiceLabelZh)
        }
      })
      .catch(() => {
        // Non-blocking: allow user to pick even if status fetch fails.
      })
    return () => {
      active = false
    }
  }, [childId, episode, materialId])

  if (!episode) return null

  const handleChoose = async (choiceId: string, labelZh: string) => {
    setBusy(true)
    setError(null)
    try {
      const saved = await saveSerialEpisodeChoice(materialId, choiceId)
      setSelectedChoiceId(saved.selectedChoiceId)
      setSelectedLabel(saved.selectedChoiceLabelZh || labelZh)
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存選擇失敗，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  const handleStartNewArc = async () => {
    setBusy(true)
    setError(null)
    try {
      await startNewSerialArc(childId)
      setFinaleStatus('new-arc')
    } catch (err) {
      setError(err instanceof Error ? err.message : '切換失敗，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  const handleSwitchExplore = async () => {
    setBusy(true)
    setError(null)
    try {
      await setChildReadingMode(childId, 'explore')
      setFinaleStatus('explore')
    } catch (err) {
      setError(err instanceof Error ? err.message : '切換失敗，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  if (episode.episodeNumber === 3) {
    return (
      <section
        aria-label="三集連載完結"
        style={{
          margin: '1.25rem 0',
          padding: '1.15rem 1.25rem',
          borderRadius: 'var(--radius-control, 12px)',
          border: '1.5px solid #c96c43',
          background: '#fffdf7',
        }}
      >
        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#9c4827', marginBottom: '0.35rem' }}>
          🎉 三集連載完結 · {episode.arcTitleZh}
        </div>
        {episode.finaleNoteZh && (
          <p style={{ margin: '0 0 0.9rem', fontSize: '0.94rem', lineHeight: 1.65, color: '#24382f' }}>
            {episode.finaleNoteZh}
          </p>
        )}
        {finaleStatus === 'idle' ? (
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button type="button" className="button" disabled={busy} onClick={() => void handleStartNewArc()}>
              開啟新的 3 集主題連載
            </button>
            <button type="button" className="button button-secondary" disabled={busy} onClick={() => void handleSwitchExplore()}>
              改回自由探索模式
            </button>
          </div>
        ) : (
          <p role="status" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, color: '#173f35' }}>
            {finaleStatus === 'new-arc'
              ? '已準備好新的 3 集連載！下次申請教材時就會從 EP.01 開始。'
              : '已切回自由探索模式！下次申請教材時會為孩子挑選全新的主題。'}
          </p>
        )}
        {error && <p role="alert" style={{ margin: '0.5rem 0 0', fontSize: '0.85rem', color: '#9c2d1f' }}>{error}</p>}
      </section>
    )
  }

  return (
    <section
      aria-label="選擇下一集劇情線"
      style={{
        margin: '1.25rem 0',
        padding: '1.15rem 1.25rem',
        borderRadius: 'var(--radius-control, 12px)',
        border: '1.5px solid #c96c43',
        background: '#fbf7ee',
      }}
    >
      <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#9c4827', marginBottom: '0.35rem' }}>
        ⏭ 下一集由你決定 · EP.0{episode.episodeNumber} → EP.0{episode.episodeNumber + 1}
      </div>
      {episode.cliffhangerZh && (
        <p style={{ margin: '0 0 0.9rem', fontSize: '0.94rem', lineHeight: 1.65, color: '#24382f' }}>
          {episode.cliffhangerZh}
        </p>
      )}
      {episode.nextChoices && (
        <div style={{ display: 'grid', gap: '0.65rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          {episode.nextChoices.map((choice) => {
            const isSelected = selectedChoiceId === choice.id
            return (
              <button
                key={choice.id}
                type="button"
                disabled={busy}
                onClick={() => void handleChoose(choice.id, choice.labelZh)}
                style={{
                  textAlign: 'left',
                  padding: '0.85rem 0.95rem',
                  borderRadius: '10px',
                  border: isSelected ? '2px solid #173f35' : '1.5px solid #d5cbb8',
                  background: isSelected ? '#eef4f0' : '#ffffff',
                  cursor: busy ? 'wait' : 'pointer',
                  transition: 'border-color 140ms ease, background 140ms ease',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#173f35', marginBottom: '0.2rem' }}>
                  {isSelected ? '✓ ' : ''}{choice.labelZh}
                </div>
                <div style={{ fontSize: '0.84rem', color: '#53625b', lineHeight: 1.45 }}>{choice.teaserZh}</div>
              </button>
            )
          })}
        </div>
      )}
      {selectedChoiceId && (
        <p role="status" style={{ margin: '0.75rem 0 0', fontSize: '0.88rem', fontWeight: 600, color: '#173f35' }}>
          已鎖定「{selectedLabel ?? selectedChoiceId}」！下一份教材申請後將展開這條劇情線（不會自動扣點或產生新教材）。
        </p>
      )}
      {error && <p role="alert" style={{ margin: '0.5rem 0 0', fontSize: '0.85rem', color: '#9c2d1f' }}>{error}</p>}
    </section>
  )
}
