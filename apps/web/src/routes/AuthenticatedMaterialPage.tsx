import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AppShell } from '../components/layout/AppShell'
import { ParentNavigation } from '../components/layout/ParentNavigation'
import { MaterialActions } from '../components/materials/MaterialActions'
import { MaterialPreview } from '../components/materials/MaterialPreview'
import { PaperReader } from '../components/materials/renderer/PaperReader'
import { LearningMemoryReceiptCard } from '../components/dashboard/LearningMemoryReceiptCard'
import { PageTransition } from '../components/motion/PageTransition'
import { getSupabaseClient } from '../lib/supabase'
import { loadAuthenticatedMaterial, type MaterialLoadState } from '../lib/authenticated-material-loader'

export function AuthenticatedMaterialContent({
  state,
  onRetry,
}: {
  state: MaterialLoadState
  onRetry: () => void
}) {
  const [viewMode, setViewMode] = useState<'interactive' | 'pdf'>('interactive')

  if (state.status === 'loading') {
    return (
      <div className="loading-state scoped-material-loading-state" role="status">
        <div className="loading-spinner" />
        <p>正在載入教材…</p>
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <section className="surface-card" role="alert">
        <p className="overline">教材載入</p>
        <h1>教材暫時無法載入</h1>
        <p className="muted">請稍後再試一次。</p>
        <div className="form-actions" style={{ marginTop: 'var(--space-2)' }}>
          <button className="button" type="button" onClick={onRetry}>再試一次</button>
          <a className="button button-secondary" href="/dashboard">返回 Dashboard</a>
        </div>
      </section>
    )
  }
  if (state.status === 'not-found') {
    return (
      <section className="surface-card">
        <p className="overline">教材查詢</p>
        <h1>找不到這份教材</h1>
        <p className="muted">教材尚未開放，或不屬於這個帳戶。</p>
        <div className="form-actions" style={{ marginTop: 'var(--space-2)' }}>
          <a className="button" href="/dashboard">返回 Dashboard</a>
        </div>
      </section>
    )
  }

  // 1. Interactive Online Reader Mode (Student primary interface)
  if (state.projection && viewMode === 'interactive') {
    const readerWeekNumber = state.material.week_number ?? (typeof state.material.generation_summary?.weekNumber === 'number' ? state.material.generation_summary.weekNumber : null)
    return (
      <div>
        <div className="reader-receipt-wrapper">
          <LearningMemoryReceiptCard
            material={{ generation_summary: state.material.generation_summary, week_number: readerWeekNumber }}
            childName={state.material.child_name}
            compact
          />
        </div>
        <PaperReader
          key={state.projection.material_id}
          projection={state.projection}
          studentPdfUrl={state.studentPdfUrl}
          onSwitchToPdf={() => { setViewMode('pdf'); onRetry() }}
        />
      </div>
    )
  }

  // 2. Printable Paper PDF Mode (Preserved printable paper)
  const weekNumber = state.material.week_number ?? (typeof state.material.generation_summary?.weekNumber === 'number' ? state.material.generation_summary.weekNumber : null)
  const headerOverline = weekNumber
    ? `${state.material.child_name} · Week ${weekNumber}`
    : `${state.material.child_name} · ${state.material.material_week}`

  return (
    <section className="surface-card scoped-material-card">
      {state.projectionError && <div className="notice notice-error" role="alert">
        <p>線上作答暫時無法載入。可以先看下方學生教材 PDF，或重試開啟線上作答。</p>
        <button type="button" className="button button-secondary" onClick={onRetry}>重試線上作答</button>
      </div>}
      <div className="scoped-material-header">
        <div className="scoped-material-mode-header">
          <div>
            <p className="overline">{headerOverline}</p>
            <h1>本週教材</h1>
          </div>
          {state.projection && (
            <button
              type="button"
              className="button button-primary"
              style={{ fontSize: '0.875rem' }}
              onClick={() => setViewMode('interactive')}
            >
              📖 切換線上互動學習
            </button>
          )}
        </div>
        <p className="scoped-material-subtitle">每週一份專屬英文教材已備妥，可直接在下方預覽學生教材，或下載列印。</p>
      </div>
      <MaterialPreview
        pdfUrl={state.studentPdfUrl}
        hasError={state.previewError}
        onRetry={onRetry}
      />
      <MaterialActions material={state.material} childName={state.material.child_name} />
      <div className="scoped-material-footer">
        <a className="text-link button-link scoped-material-nav-link" href="/dashboard">← 查看所有教材與學習紀錄</a>
      </div>
    </section>
  )
}

export function AuthenticatedMaterialPage({ session, materialId }: { session: Session; materialId: string }) {
  const [state, setState] = useState<MaterialLoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setState({ status: 'loading' })
    void loadAuthenticatedMaterial(materialId, session.user.id).then((nextState) => {
      if (active) setState(nextState)
    })
    return () => { active = false }
  }, [attempt, materialId, session.user.id])
  return (
    <AppShell header={<ParentNavigation email={session.user.email} onSignOut={() => void getSupabaseClient().auth.signOut()} />}>
      <PageTransition>
        <div className="container scoped-material-page">
          <AuthenticatedMaterialContent state={state} onRetry={() => setAttempt((current) => current + 1)} />
        </div>
      </PageTransition>
    </AppShell>
  )
}
