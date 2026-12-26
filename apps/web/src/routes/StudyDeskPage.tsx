import { useEffect, useState } from 'react'
import { navigate } from '../app/use-route'
import {
  captureStudyDeskToken,
  clearStudyDeskToken,
  exitSharedDeviceDeskMode,
  fetchDeskOverview,
  isSharedDeviceDeskMode,
  recordDeskEvent,
  StudyDeskLinkInvalidError,
  type StudyDeskMaterialSummary,
  type StudyDeskOverviewResponse,
} from '../lib/study-desk-api'

const ONBOARDING_DISMISSED_KEY = 'paperbond:study-desk-onboarded'
const A2HS_DISMISSED_KEY = 'paperbond:study-desk-a2hs-dismissed'

function readLocalFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function writeLocalFlag(key: string): void {
  try {
    window.localStorage.setItem(key, '1')
  } catch {
    // ignore
  }
}

export function StudyDeskPage() {
  const [token] = useState<string | null>(() => captureStudyDeskToken())
  const [loading, setLoading] = useState(Boolean(token))
  const [invalidLink, setInvalidLink] = useState(!token)
  const [error, setError] = useState('')
  const [overview, setOverview] = useState<StudyDeskOverviewResponse | null>(null)
  const [sharedDeviceMode] = useState(() => isSharedDeviceDeskMode())
  const [showOnboarding, setShowOnboarding] = useState(() => !readLocalFlag(ONBOARDING_DISMISSED_KEY))
  const [showA2hs, setShowA2hs] = useState(() => !readLocalFlag(A2HS_DISMISSED_KEY))

  useEffect(() => {
    if (!token) {
      setInvalidLink(true)
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setError('')
    void fetchDeskOverview(token)
      .then((data) => {
        if (!active) return
        setOverview(data)
        setInvalidLink(false)
        const latest = data.materials[0]
        if (latest) void recordDeskEvent(token, latest.material_id, 'desk_opened')
      })
      .catch((caught) => {
        if (!active) return
        if (caught instanceof StudyDeskLinkInvalidError) {
          clearStudyDeskToken()
          setInvalidLink(true)
        } else {
          setError('書桌暫時載入失敗，請稍後再試一次。')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [token])

  if (invalidLink) {
    return (
      <main className="study-desk-shell">
        <section className="study-desk-card study-desk-invalid" role="alert">
          <p className="overline">紙屬英文 · 專屬書桌</p>
          <h1>這個書桌連結已失效</h1>
          <p>請打開「紙屬英文」LINE 官方帳號 <strong>@931kxayl</strong>，點底部選單「本週教材」取得最新連結。還是打不開的話，請爸媽確認孩子 LINE 綁定是否有效或重新產生 6 碼綁定碼，已儲存的進度都會保留。</p>
        </section>
      </main>
    )
  }

  if (loading) {
    return (
      <main className="study-desk-shell" role="status">
        <section className="study-desk-card">
          <div className="loading-spinner" aria-hidden="true" />
          <p>正在打開你的書桌…</p>
        </section>
      </main>
    )
  }

  if (error || !overview) {
    return (
      <main className="study-desk-shell" role="alert">
        <section className="study-desk-card">
          <h1>書桌暫時打不開</h1>
          <p>{error || '請稍後再試一次。'}</p>
          <button type="button" className="button button-primary" onClick={() => window.location.reload()}>
            重新載入
          </button>
        </section>
      </main>
    )
  }

  const [currentWeek, ...pastWeeks] = overview.materials

  function renderMaterialCtaLabel(item: StudyDeskMaterialSummary): string {
    if (item.submitted_at) return '查看作答'
    if (item.draft_answered_count > 0) return '繼續寫這週教材'
    return '開始寫這週教材'
  }

  function renderProgressPct(item: StudyDeskMaterialSummary): number {
    if (item.submitted_at) return 100
    if (item.total_question_count <= 0) return 0
    return Math.min(100, Math.round((item.draft_answered_count / item.total_question_count) * 100))
  }

  return (
    <main className="study-desk-shell">
      <header className="study-desk-header">
        <div>
          <p className="overline">紙屬英文 PaperBond</p>
          <h1>{overview.child.displayName} 的專屬書桌</h1>
        </div>
        {sharedDeviceMode && (
          <button
            type="button"
            className="button button-quiet button-sm"
            onClick={() => {
              exitSharedDeviceDeskMode()
              navigate('/dashboard')
            }}
          >
            ← 離開孩子模式（回爸媽總覽）
          </button>
        )}
      </header>

      {showOnboarding && (
        <section className="study-desk-onboarding" aria-label="書桌使用小提醒">
          <div className="study-desk-onboarding-head">
            <strong>歡迎來到你的專屬書桌 ✨</strong>
            <button
              type="button"
              className="text-link"
              onClick={() => {
                writeLocalFlag(ONBOARDING_DISMISSED_KEY)
                setShowOnboarding(false)
              }}
            >
              知道了
            </button>
          </div>
          <div className="study-desk-onboarding-grid">
            <div className="study-desk-tip">
              <span>1. 自動存檔</span>
              <p>寫到一半隨時可以關掉，下次打開會自動接續。</p>
            </div>
            <div className="study-desk-tip">
              <span>2. 寫完再交卷</span>
              <p>每題都要填寫，按住交卷鈕 1 秒就不會誤觸。</p>
            </div>
            <div className="study-desk-tip">
              <span>3. 自動通知爸媽</span>
              <p>交卷後爸媽會收到完成通知，不用另外回報。</p>
            </div>
          </div>
        </section>
      )}

      {!currentWeek ? (
        <section className="study-desk-card">
          <h2>目前還沒有已發佈的教材</h2>
          <p>第一份每週教材準備好之後，就會出現在這裡喔！</p>
        </section>
      ) : (
        <>
          <section className="study-desk-hero" aria-label="本週教材">
            <div className="study-desk-hero-meta">
              <span className="study-desk-week-pill">Week {currentWeek.week_number}</span>
              <span className={`study-desk-status-pill ${currentWeek.submitted_at ? 'done' : ''}`}>
                {currentWeek.submitted_at ? '已交卷 ✓' : currentWeek.draft_answered_count > 0 ? '作答中' : '尚未開始'}
              </span>
            </div>
            <h2>{currentWeek.title}</h2>
            {currentWeek.total_question_count > 0 && (
              <div className="study-desk-progress">
                <div className="study-desk-progress-label">
                  <span>作答進度</span>
                  <strong>
                    {currentWeek.submitted_at
                      ? `${currentWeek.total_question_count} / ${currentWeek.total_question_count} 題已完成`
                      : `已寫 ${currentWeek.draft_answered_count} / ${currentWeek.total_question_count} 題`}
                  </strong>
                </div>
                <div className="study-desk-progress-track" aria-hidden="true">
                  <div className="study-desk-progress-fill" style={{ width: `${renderProgressPct(currentWeek)}%` }} />
                </div>
              </div>
            )}
            <div className="study-desk-hero-actions">
              <button
                type="button"
                className="button button-primary"
                onClick={() => navigate(`/study/${encodeURIComponent(currentWeek.material_id)}`)}
              >
                {renderMaterialCtaLabel(currentWeek)} →
              </button>
            </div>
          </section>

          {pastWeeks.length > 0 && (
            <section className="study-desk-history" aria-label="過去教材">
              <h3>過去的每週教材</h3>
              <ul className="study-desk-list">
                {pastWeeks.map((item) => (
                  <li key={item.material_id} className="study-desk-list-item">
                    <div>
                      <span className="study-desk-list-week">Week {item.week_number}</span>
                      <strong>{item.title}</strong>
                      <p className="muted">
                        {item.submitted_at
                          ? '已交卷 ✓'
                          : item.draft_answered_count > 0
                            ? `作答中 ${item.draft_answered_count}/${item.total_question_count} 題`
                            : '尚未開始'}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      onClick={() => navigate(`/study/${encodeURIComponent(item.material_id)}`)}
                    >
                      {item.submitted_at ? '查看' : '打開'}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {showA2hs && (
        <aside className="study-desk-a2hs" aria-label="加到主畫面小提示">
          <div>
            <strong>💡 把書桌釘在手機主畫面</strong>
            <p>iPhone 用 Safari 點「分享 → 加入主畫面」；Android 用 Chrome 點右上角「⋮ → 加到主畫面」，下次一鍵打開！</p>
          </div>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              writeLocalFlag(A2HS_DISMISSED_KEY)
              setShowA2hs(false)
            }}
          >
            隱藏
          </button>
        </aside>
      )}
    </main>
  )
}
