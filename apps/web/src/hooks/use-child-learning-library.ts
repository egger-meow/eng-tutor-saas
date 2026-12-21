import { useCallback, useEffect, useState } from 'react'
import { fetchLearningSummary, fetchLearningTimeline, type LearningLibrarySummary, type LearningTimelineItem } from '../lib/learning-library'

const cache = new Map<string, { summary: LearningLibrarySummary; hasMore: boolean; timeline: LearningTimelineItem[] }>()

export function useChildLearningLibrary(childId: string, enabled = true) {
  const cached = cache.get(childId)
  const [summary, setSummary] = useState<LearningLibrarySummary | null>(cached?.summary ?? null)
  const [timeline, setTimeline] = useState<LearningTimelineItem[]>(cached?.timeline ?? [])
  const [loading, setLoading] = useState(enabled && !cached)
  const [hasMore, setHasMore] = useState(cached?.hasMore ?? false)
  const [pageError, setPageError] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!enabled) return
    setLoading(true); setError('')
    try {
      const [nextSummary, nextTimeline] = await Promise.all([fetchLearningSummary(childId), fetchLearningTimeline(childId)])
      const more = nextTimeline.length === 10 && nextTimeline.at(-1)!.sequenceNumber > 1
      cache.set(childId, { summary: nextSummary, timeline: nextTimeline, hasMore: more })
      setHasMore(more)
      setSummary(nextSummary); setTimeline(nextTimeline)
    } catch (caught) { setError(caught instanceof Error ? caught.message : '無法讀取學習歷程。') }
    finally { setLoading(false) }
  }, [childId, enabled])

  useEffect(() => { if (enabled && !cache.has(childId)) void load() }, [childId, enabled, load])

  const loadMore = async (needed = 1) => {
    if (!summary || loadingMore || !hasMore) return []
    setLoadingMore(true)
    setPageError(false)
    const extra: LearningTimelineItem[] = []
    let cursor = timeline.at(-1)?.sequenceNumber
    try {
      let more = true
      while (cursor && more && extra.length < needed) {
        const previousCursor: number = cursor
        const page = await fetchLearningTimeline(childId, cursor)
        for (const item of page) {
          if (item.sequenceNumber < cursor) {
            extra.push(item)
            cursor = item.sequenceNumber
          }
        }
        more = page.length === 10 && cursor > 1 && cursor < previousCursor
      }
      const combined = [...timeline, ...extra]
      cache.set(childId, { summary, timeline: combined, hasMore: more })
      setTimeline(combined)
      setHasMore(more)
      return extra
    } catch {
      setPageError(true)
      return null
    } finally { setLoadingMore(false) }
  }

  return { hasMore, pageError, summary, timeline, loading, loadingMore, error, reload: load, loadMore }
}
