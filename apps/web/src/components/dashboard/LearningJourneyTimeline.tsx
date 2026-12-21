import { useState, useMemo, useEffect, useId } from 'react'
import { handleInternalLink } from '../../app/use-route'
import type { LearningTimelineItem } from '../../lib/learning-library'
import { hasForbiddenPersonalizationJargon } from '../../lib/materials'

interface LearningJourneyTimelineProps {
  items: LearningTimelineItem[]
  loadingMore: boolean
  onLoadMore: (needed: number) => Promise<LearningTimelineItem[] | null> | void
  hasMore?: boolean
  pageError?: boolean
  childId?: string
  initialSelectedSequenceNumber?: number
}

const remembered = new Map<string, number>()

function pageSize() {
  return innerWidth >= 1024 ? 8 : innerWidth >= 640 ? 6 : 4
}

function formatDate(isoString: string): string {
  try {
    const date = new Date(isoString)
    if (isNaN(date.getTime())) return isoString
    return date.toLocaleDateString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric' })
  } catch {
    return isoString
  }
}

export function LearningJourneyTimeline({
  items, childId, hasMore, pageError,
  loadingMore,
  onLoadMore,
  initialSelectedSequenceNumber,
}: LearningJourneyTimelineProps) {
  // Anchor pages to the newest week. Only the visible row reads oldest first.
  const sortedItems = useMemo(() => {
    return items.map(item => ({ ...item,
      improvements: item.improvements.filter(text => !hasForbiddenPersonalizationJargon(text)),
      nextReviewReasons: item.nextReviewReasons.filter(text => !hasForbiddenPersonalizationJargon(text)),
      readingTrajectory: hasForbiddenPersonalizationJargon(item.readingTrajectory) ? '' : item.readingTrajectory,
    })).sort((a, b) => b.sequenceNumber - a.sequenceNumber)
  }, [items])

  const id = useId()
  const [selected, setSelected] = useState(initialSelectedSequenceNumber ?? (childId ? remembered.get(childId) : undefined))
  const [size, setSize] = useState(() => typeof window === 'undefined' ? 4 : pageSize())
  useEffect(() => {
    const resize = () => setSize(pageSize())
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const current = Math.max(0, sortedItems.findIndex(item => item.sequenceNumber === selected))
  const selectedItem = sortedItems[current]
  if (!selectedItem) return <section className="constellation-empty"><h3>學習軌跡</h3>完成第一份教材後，這裡會開始累積學習歷程。</section>
  const start = current - current % size
  const visible = sortedItems.slice(start, start + size).reverse()
  function select(seq: number) {
    setSelected(seq)
    if (childId) remembered.set(childId, seq)
  }
  async function earlier() {
    const next = start + size
    const needed = next + size - sortedItems.length
    const extra = needed > 0 && hasMore ? await onLoadMore(needed) : []
    if (extra === null) return
    const target = sortedItems[next] ?? extra?.[next - sortedItems.length]
    if (target) select(target.sequenceNumber)
  }
  return (
    <section className="learning-journey-timeline">
      <h3>學習軌跡</h3>
      <div className="week-pages">
        <button type="button" aria-label="載入更早的學習紀錄" disabled={loadingMore || (!hasMore && start + size >= items.length)} onClick={earlier}>{loadingMore ? '讀取中…' : '看更早的紀錄'}</button>
        <span aria-live="polite">{visible.length > 1 ? `${visible[0].sequenceNumber}–` : '第 '}{visible.at(-1)!.sequenceNumber} 週</span>
        <button type="button" disabled={loadingMore || !start} onClick={() => select(sortedItems[start-size].sequenceNumber)}>較新 →</button>
      </div>
      {pageError && <p role="alert">載入失敗，請再按一次「看更早的紀錄」。</p>}
      <div className="week-track" role="tablist" aria-label="每週學習節點">
        {visible.map((item, i) => <button key={item.sequenceNumber} type="button" role="tab"
          id={id + '-' + item.sequenceNumber} aria-controls={id}
          aria-selected={item === selectedItem} tabIndex={item === selectedItem ? 0 : -1}
          aria-label={`Week ${item.sequenceNumber}，設計記錄日期：${formatDate(item.recordedAt)}`}
          onClick={() => select(item.sequenceNumber)}
          onKeyDown={e => {
            const index = ({ ArrowRight: i+1, ArrowLeft: i-1, Home: 0, End: visible.length-1 } as Record<string, number>)[e.key]
            if (index === undefined) return
            e.preventDefault()
            const target = visible[(index + visible.length) % visible.length]
            select(target.sequenceNumber)
            document.getElementById(id + '-' + target.sequenceNumber)?.focus()
          }}>
          W{item.sequenceNumber}
          <small>{formatDate(item.recordedAt).split('/').slice(1).join('/')}</small>
        </button>)}
      </div>
      {selectedItem && (
        <div
          id={id} tabIndex={0}
          role="tabpanel"
          aria-labelledby={id + '-' + selectedItem.sequenceNumber}
          className="constellation-detail-card"
        >
          <div className="detail-card-header">
            <div className="detail-header-left">
              <span className="detail-week-pill">Week {selectedItem.sequenceNumber}</span>
              <time className="detail-date" dateTime={selectedItem.recordedAt}>
                設計記錄日期：{formatDate(selectedItem.recordedAt)}
              </time>
            </div>
            <div className="detail-reading-status">
              <span className="detail-reading-label">閱讀狀態</span>
              <span className="detail-reading-badge">
                {selectedItem.readingTrajectory || '尚待觀察'}
              </span>
            </div>
          </div>

          <div className="detail-card-body">
            <div className="detail-vocab-summary">
              <span>
                新接觸 <strong>{selectedItem.introducedCount}</strong> 個單字，複習{' '}
                <strong>{selectedItem.reviewedCount}</strong> 個單字
              </span>
            </div>

            {selectedItem.improvements && selectedItem.improvements.length > 0 && (
              <div className="detail-section detail-improvements">
                <div className="detail-section-title">
                  <strong>本份教材調整：</strong>
                </div>
                <p className="detail-section-content">{selectedItem.improvements.join('、')}</p>
              </div>
            )}

            {selectedItem.nextReviewReasons && selectedItem.nextReviewReasons.length > 0 && (
              <div className="detail-section detail-next-review">
                <div className="detail-section-title">
                  <strong>接下來再練：</strong>
                </div>
                <p className="detail-section-content">{selectedItem.nextReviewReasons.join('、')}</p>
              </div>
            )}
          </div>
        </div>
      )}
      {childId && <a className="text-link week-library" href={`/children/${childId}/materials`} onClick={handleInternalLink}>查看歷次教材與作答紀錄 →</a>}
    </section>
  )
}
