import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { fetchMaterialDraft, fetchStudentSubmission, type SubmissionResult } from '../../lib/student-material-api'

type Progress = { materialId: string; loading: boolean; failed: boolean; started: boolean; submission: SubmissionResult | null; retry: () => void }
const Context = createContext<Progress | null>(null)
function useProgress(materialId: string, enabled: boolean, refreshOnReturn = false): Progress {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ materialId, loading: true, failed: false, started: false, submission: null as SubmissionResult | null })
  useEffect(() => {
    if (!enabled) return
    let active = true
    let reading = false
    setState({ materialId, loading: true, failed: false, started: false, submission: null })
    async function refresh() {
      if (reading) return
      reading = true
      try {
        const submission = await fetchStudentSubmission(materialId)
        const draft = submission ? null : await fetchMaterialDraft(materialId)
        if (draft?.error) throw draft.error
        if (active) setState({ materialId, loading: false, failed: false, started: Boolean(submission || draft?.data?.updated_at), submission })
      } catch {
        if (active) setState({ materialId, loading: false, failed: true, started: false, submission: null })
      } finally {
        reading = false
      }
    }
    function onVisibilityChange() {
      if (document.visibilityState === 'visible') void refresh()
    }
    void refresh()
    if (refreshOnReturn) document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      active = false
      if (refreshOnReturn) document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [materialId, enabled, attempt, refreshOnReturn])
  const current = state.materialId === materialId ? state : { materialId, loading: true, failed: false, started: false, submission: null }
  return { ...current, retry: () => setAttempt((n) => n + 1) }
}
export function MaterialProgressProvider({ materialId, children, refreshOnReturn }: { materialId: string; children: ReactNode; refreshOnReturn?: boolean }) {
  const progress = useProgress(materialId, true, refreshOnReturn)
  return <Context.Provider value={progress}>{children}</Context.Provider>
}
// Shared with standalone progress consumers as well as the provider.
// oxlint-disable-next-line react/only-export-components
export function useMaterialProgress(materialId: string) {
  const shared = useContext(Context)
  const local = useProgress(materialId, shared?.materialId !== materialId)
  return shared?.materialId === materialId ? shared : local
}
