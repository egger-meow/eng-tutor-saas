import type { Session } from '@supabase/supabase-js'
import { navigate } from '../app/use-route'
import { ChildCard } from '../components/dashboard/ChildCard'
import { ChildExamCountdownCard } from '../components/dashboard/ChildExamCountdownCard'
import { LineBindingBanner } from '../components/dashboard/LineBindingBanner'
import { ChildSerialModeCard } from '../components/dashboard/ChildSerialModeCard'
import { AppShell } from '../components/layout/AppShell'
import { ParentNavigation } from '../components/layout/ParentNavigation'
import { useState } from 'react'
import { StaggerItem } from '../components/motion/StaggerContainer'
import { PageTransition } from '../components/motion/PageTransition'
import { useParentData } from '../hooks/use-parent-data'
import { useEnrollmentState } from '../lib/enrollment'
import { readDraft } from '../lib/profile-form'
import { getSupabaseClient } from '../lib/supabase'

export function DashboardPage({ session }: { session: Session }) {
  const data = useParentData(session.user.id)
  // Lazily mount each child's desk and keep local feedback edits across switches.
  const [selection, setSelection] = useState<{ id: string; visited: string[] }>(() => ({
    id: typeof window === 'undefined' ? '' : (window.history.state?.deskChild ?? new URLSearchParams(window.location.search).get('childId') ?? ''),
    visited: [],
  }))
  const current = data.children.find(child => child.id === selection.id) ?? data.children[0]
  const { state: enrollment } = useEnrollmentState()
  const capacityFull = Boolean(enrollment && (enrollment.status !== 'open' || enrollment.remaining <= 0))

  return (
    <AppShell
      header={
        <ParentNavigation
          email={session.user.email}
          childHref={current ? `/children/${current.id}` : '/children/new'}
          onSignOut={() => void getSupabaseClient().auth.signOut()}
        />
      }
    >
      <PageTransition>
        {data.loading ? (
          <div className="loading-state" role="status">
            <div className="loading-spinner" />
            <p>正在整理孩子的本週學習…</p>
          </div>
        ) : data.error && data.children.length === 0 ? (
          <section className="error-state">
            <h1>目前無法載入</h1>
            <p>{data.error}</p>
            <button className="button" type="button" onClick={() => void data.refresh()}>
              再試一次
            </button>
          </section>
        ) : data.children.length === 0 ? (
          <section className="zero-state onboarding-card-hero">
            <LineBindingBanner parentId={session.user.id} userEmail={session.user.email} />
            {(() => {
              const savedLandingDraft = typeof window !== 'undefined'
                ? (readDraft('paper-english:profile-draft:new') ?? readDraft('paper-english:landing-profile-draft'))
                : null
              if (!savedLandingDraft?.displayName) return null
              return (
                <div
                  className="orphan-recovery-banner"
                  style={{
                    background: 'var(--color-success-soft)',
                    padding: '0.75rem 1rem',
                    borderRadius: 'var(--radius-control)',
                    marginBottom: '1.25rem',
                    border: '1px solid var(--color-action)',
                  }}
                >
                  <p style={{ margin: 0, fontSize: '0.9375rem', color: 'var(--color-action)', fontWeight: 600 }}>
                    ✨ 系統已為你暫存之前填寫的孩子資料（<strong>{savedLandingDraft.displayName}</strong>），點擊下方按鈕即可直接載入接續完成！
                  </p>
                </div>
              )
            })()}
            <div className="onboarding-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
              <span>✅ 家長帳號已認證成功</span>
              <span>·</span>
              <span>
                {capacityFull
                  ? '名額候補'
                  : '免費體驗第一週'}
              </span>
            </div>
            <h1>
              {capacityFull
                ? '目前名額已滿，完成基本資料保留候補席次'
                : '只差最後一步：告訴我們孩子的基本資料，就能免費取得第一週教材'}
            </h1>
            <p>
              {capacityFull
                ? '建立資料不會收費，也不需綁定信用卡。有名額釋出時我們會寄 Email 通知你，再決定是否開始。'
                : '第一份完整教材免費，免綁卡。教材完成後可直接在這裡閱讀，提交作答後開放家長解答。'}
            </p>

            <div
              className="orphan-recovery-highlights"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '1rem',
                margin: '1.5rem 0',
                padding: '1rem',
                background: 'rgba(40, 79, 62, 0.04)',
                borderRadius: 'var(--radius-control)',
                border: '1px solid var(--color-rule-strong)',
                textAlign: 'left',
              }}
            >
              <div>
                <strong style={{ display: 'block', fontSize: '0.9375rem', marginBottom: '0.25rem', color: 'var(--color-ink)' }}>
                  🎯 100% 量身打造
                </strong>
                <span style={{ fontSize: '0.84rem', color: 'var(--color-muted)' }}>
                  依孩子年級與熱門興趣（動漫、籃球、電玩等）客製真實文章。
                </span>
              </div>
              <div>
                <strong style={{ display: 'block', fontSize: '0.9375rem', marginBottom: '0.25rem', color: 'var(--color-ink)' }}>
                  💻 線上作答 ＋ 紙本 PDF
                </strong>
                <span style={{ fontSize: '0.84rem', color: 'var(--color-muted)' }}>
                  網頁就能閱讀作答與朗讀，也能下載列印空白學生卷。
                </span>
              </div>
              <div>
                <strong style={{ display: 'block', fontSize: '0.9375rem', marginBottom: '0.25rem', color: 'var(--color-ink)' }}>
                  ⚡ 專屬製作完成即通知
                </strong>
                <span style={{ fontSize: '0.84rem', color: 'var(--color-muted)' }}>
                  名額開放時，送出後排入製作。設定好 LINE 或 Email 就能收到完成通知。
                </span>
              </div>
            </div>

            <button className="button button-large" type="button" onClick={() => navigate('/children/new')}>
              {capacityFull
                ? '開始填寫候補資料'
                : '立即為孩子準備第一週教材'}
            </button>
            <p className="zero-state-footnote">所有填寫資料日後都可以修改，不確定的欄位先選大概就好。</p>
          </section>

        ) : (
          <div className="dashboard-container">
            {data.error && <div className="notice notice-error" role="alert"><p>{data.error}</p><button className="button button-secondary" type="button" onClick={() => void data.refresh()}>重試更新</button></div>}
            <LineBindingBanner parentId={session.user.id} userEmail={session.user.email} />
            <header className="dashboard-top-header">
              <div>
                <p className="eyebrow" lang="en">PaperBond <i>Weekly</i></p>
                <h1>學習書桌</h1>
              </div>
              <button className="button button-secondary" type="button" onClick={() => navigate('/children/new')}>
                ＋ 新增孩子
              </button>
            </header>
            {data.children.length > 1 && (
              <div className="desk-switch" role="group" aria-label="切換孩子">
                {data.children.map(child => (
                  <button key={child.id} type="button" aria-pressed={current.id === child.id}
                    onClick={() => {
                      window.history.replaceState({ ...window.history.state, deskChild: child.id }, '')
                      setSelection(({ visited }) => ({
                        id: child.id, visited: visited.includes(current.id) ? visited : [...visited, current.id],
                      }))
                    }}>
                    {child.display_name}
                  </button>
                ))}
              </div>
            )}
            <div className="children-cards-list" id="children">
              {data.children.map(child => current.id === child.id || selection.visited.includes(child.id) ? (
                <StaggerItem key={child.id} initial={false} data-revealed="true" hidden={current.id !== child.id}>
                  <ChildCard
                    child={child}
                    materials={data.getMaterialsForChild(child.id)}
                    onRefresh={() => void data.refresh()}
                    onLoadMoreMaterials={() => void data.loadMoreMaterials(child.id)}
                    hasMoreMaterials={Boolean(data.materialHasMore[child.id])}
                    releasedMaterialCount={data.releasedMaterialCounts[child.id] ?? 0}
                    loadingMoreMaterials={Boolean(data.loadingMoreMaterials[child.id])}
                  />
                  <ChildExamCountdownCard child={child} onRefresh={() => void data.refresh()} />
                  <ChildSerialModeCard childId={child.id} childName={child.display_name} />
                </StaggerItem>
              ) : null)}
            </div>
          </div>
        )}
      </PageTransition>
    </AppShell>
  )
}
