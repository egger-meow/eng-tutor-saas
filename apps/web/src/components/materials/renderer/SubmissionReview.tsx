import { useEffect, useState } from 'react'
import { fetchSubmissionReview } from '../../../lib/study-desk-api'

export function SubmissionReview({ materialId, token }: { materialId: string; token?: string }) {
  const [result, setResult] = useState<{ text?: string; pending?: boolean } | null>(null)
  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>
    const start = Date.now()
    async function refresh() {
      try {
        const data = await fetchSubmissionReview(materialId, token)
        if (!active) return
        setResult(data)
        if (data.pending && !data.text) {
          const elapsed = Date.now() - start
          if (elapsed < 1200000) timer = setTimeout(refresh, elapsed < 30000 ? 4000 : 30000)
          else setResult(null)
        }
      } catch {
        if (active) setResult(null)
      }
    }
    void refresh()
    return () => { active = false; clearTimeout(timer) }
  }, [materialId, token])

  if (!result?.text) return result?.pending
    ? <p className="muted" role="status">正在整理這次的學習建議，可以稍後回來看。</p> : null
  return (
    <aside className="submission-review" aria-live="polite">
      <strong>{token ? '下次可以這樣試' : '陪孩子練習的一小步'}</strong>
      <p>{result.text}</p>
      <small>AI 學習建議，僅供參考，不影響評分。</small>
    </aside>
  )
}
