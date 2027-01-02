import { handleInternalLink } from '../app/use-route'
import { pendingHeading } from '../lib/material-heading'
import { StudentLessonRenderer } from '../components/materials/renderer/StudentLessonRenderer'
import { ChapterQuickNav } from '../components/materials/renderer/ChapterQuickNav'
import { WordLookupContext } from '../components/materials/renderer/WordLookupContext'
import type { DraftAnswers, StudentMaterialProjection } from '../types/student-material'
import { useEffect, useRef, useState } from 'react'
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

// Deliberately has no draft, submission, navigation or event data source.
function ParentPreview({ projection, onPdf }: { projection: StudentMaterialProjection; onPdf: () => void }) {
  const [answers, setAnswers] = useState<DraftAnswers>({})
  const [checks, setChecks] = useState<string[]>([])
  const heading = useRef<HTMLElement>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const lesson = projection.student_lesson
  return <div className="paper-reader-container">
    <header className="paper-material-heading coast-cover" ref={heading}>
      <p className="overline">{projection.child_name}　/　家長試做</p>
      <h1>{projection.title || '本週英文教材'}</h1>
    </header>
    <div className="form-actions"><button className="button button-secondary" type="button" onClick={onPdf}>檢視學生教材 PDF</button></div>
    <WordLookupContext.Provider value={{ mode: 'parent' }}>
      <ChapterQuickNav lesson={lesson} toolbarRef={heading} completionRef={bottom} submitted={false}
        answers={answers} onJump={id => document.getElementById('chapter-' + id)?.scrollIntoView()}
        onQuestion={id => document.getElementById('q-card-' + id)?.scrollIntoView()} />
      <StudentLessonRenderer lesson={lesson} answers={answers} selfCheck={checks} readOnly={false}
        onAnswerChange={(key, value) => setAnswers(old => ({ ...old, [key]: value }))}
        onToggleSelfCheck={key => setChecks(old => old.includes(key) ? old.filter(k => k !== key) : [...old, key])} />
    </WordLookupContext.Provider>
    <div ref={bottom} tabIndex={-1} className="paper-sheet">
      試做結束，答案不會儲存。 <a href="/dashboard" onClick={handleInternalLink}>返回學習總覽</a>
    </div>
  </div>
}

export function AuthenticatedMaterialContent({
  preview = false,
  heading,
  onPdf,
  state,
  onRetry,
}: {
  preview?: boolean
  heading?: string
  onPdf?: () => void
  state: MaterialLoadState
  onRetry: () => void
}) {
  const [viewMode, setViewMode] = useState<'interactive' | 'pdf'>('interactive')

  if (state.status === 'loading') {
    return (
      <div className="loading-state scoped-material-loading-state" role="status">
        <h1>{heading || (preview ? '家長預覽教材' : '學習進度')}</h1>
        <p>正在載入教材…</p>
        <div aria-hidden="true" style={{ width: '100%', height: 76, background: 'repeating-linear-gradient(transparent 0 12px, #164d4612 12px 24px)' }} />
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

  const showPdf = () => { setViewMode('pdf'); onPdf?.() }
  if (state.projection && viewMode === 'interactive') {
    const readerWeekNumber = state.material.week_number ?? (typeof state.material.generation_summary?.weekNumber === 'number' ? state.material.generation_summary.weekNumber : null)
    return (
      <div>
        <section className="surface-card" aria-label="家長閱讀模式">
          <strong>{preview ? '家長預覽模式' : '學習進度 · 唯讀'}</strong>
          <p>{preview ? '可以自由試做。離開預覽後答案就會清除，不影響孩子的作答。' : '這裡顯示已同步的作答。要讓孩子繼續寫，請從學習總覽開啟孩子的書桌。'}</p>
          <div className="form-actions">
            <a className="button button-secondary" href={`/materials/${state.material.id}${preview ? '' : '?view=preview'}`} onClick={handleInternalLink}>
              {preview ? '查看學習進度' : '家長預覽教材'}
            </a>
            <a className="text-link" href="/dashboard" onClick={handleInternalLink}>返回學習總覽</a>
          </div>
        </section>
        {preview ? <ParentPreview projection={state.projection} onPdf={showPdf} /> : <PaperReader progressOnly
          studyNote={
            <LearningMemoryReceiptCard
              material={{ generation_summary: state.material.generation_summary, week_number: readerWeekNumber }}
              childName={state.material.child_name}
              compact
            />
          }
          key={state.projection.material_id}
          projection={state.projection}
          studentPdfUrl={state.studentPdfUrl}
          onSwitchToPdf={showPdf}
        />}
      </div>
    )
  }

  // Printable mode also supports historical PDF-only lessons.
  const weekNumber = state.material.week_number ?? (typeof state.material.generation_summary?.weekNumber === 'number' ? state.material.generation_summary.weekNumber : null)
  const headerOverline = weekNumber
    ? `${state.material.child_name} · Week ${weekNumber}`
    : `${state.material.child_name} · ${state.material.material_week}`

  return (
    <section className="surface-card scoped-material-card">
      {state.projectionError && <div className="notice notice-error" role="alert">
        <p>線上教材暫時無法載入。可以先看下方學生教材 PDF，或重試開啟線上教材。</p>
        <button type="button" className="button button-secondary" onClick={onRetry}>重試線上教材</button>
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
              {preview ? '返回家長預覽' : '返回學習進度'}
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
  const preview = new URLSearchParams(window.location.search).get('view') === 'preview'
  return <ParentMaterial key={JSON.stringify([session.user.id, materialId, preview])} session={session} materialId={materialId} preview={preview} />
}

function ParentMaterial({ session, materialId, preview }: { session: Session; materialId: string; preview: boolean }) {
  const [heading] = useState(() => pendingHeading(materialId))
  const [pdf, setPdf] = useState(false)
  const [state, setState] = useState<MaterialLoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setState({ status: 'loading' })
    void loadAuthenticatedMaterial(materialId, session.user.id, session, pdf).then((nextState) => {
      if (active) setState(nextState)
    })
    return () => { active = false }
  }, [attempt, materialId, session, pdf])
  return (
    <AppShell header={<ParentNavigation email={session.user.email} onSignOut={() => void getSupabaseClient().auth.signOut()} />}>
      <PageTransition>
        <div className="container scoped-material-page">
          <AuthenticatedMaterialContent state={state} heading={heading} preview={preview} onPdf={() => { setPdf(true); setAttempt(n => n + 1) }} onRetry={() => setAttempt((current) => current + 1)} />
        </div>
      </PageTransition>
    </AppShell>
  )
}
