import type { SubmissionResultItem } from '../../../lib/student-material-api'
import { createContext, useEffect, useState } from 'react'
import { fetchSubmissionReview, StudyDeskLinkInvalidError, type ReviewCard } from '../../../lib/study-desk-api'

export const ItemReviewContext = createContext<{
  card: ReviewCard
  child: boolean
  results: readonly SubmissionResultItem[]
} | null>(null)

export function useSubmissionReview(materialId: string, token: string | undefined, enabled: boolean) {
  const [response, setResponse] = useState<{ materialId: string; token?: string; card: ReviewCard } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let active = true
    let failures = 0
    let timer: ReturnType<typeof setTimeout>
    let request: AbortController
    const deadline = Date.now() + 1200000
    async function refresh() {
      request = new AbortController()
      const timeout = setTimeout(() => request.abort(), 10000)
      try {
        const data = await fetchSubmissionReview(materialId, token, request.signal)
        if (!active) return
        failures = 0
        setOffline(false)
        setResponse({ materialId, token, card: data })
        if (data.pending && !data.text) {
          const remaining = deadline - Date.now()
          if (remaining > 0) timer = setTimeout(refresh, remaining > 1170000 ? 4000 : 30000)
          else setResponse(null)
        }
      } catch (error) {
        if (!active) return
        if (error instanceof StudyDeskLinkInvalidError) {
          setResponse(null)
          return
        }
        if (++failures <= 3 && Date.now() < deadline) timer = setTimeout(refresh, 1000 * 2 ** failures)
        else setOffline(true)
      } finally {
        clearTimeout(timeout)
      }
    }
    void refresh()
    return () => { active = false; request?.abort(); clearTimeout(timer) }
  }, [materialId, token, attempt, enabled])

  const current = enabled && response?.materialId === materialId && response.token === token
  return { result: current && !offline ? response.card : null, child: Boolean(token), offline,
    retry: () => { setOffline(false); setAttempt(n => n + 1) } }
}
