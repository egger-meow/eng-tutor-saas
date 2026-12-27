import { lineOaConfig } from '../lib/config'
import { useEffect, useState } from 'react'
import { navigate } from '../app/use-route'
import { StudyDeskHeroCard } from '../components/study/StudyDeskHeroCard'
import {
  captureStudyDeskToken,
  clearStudyDeskToken,
  exitSharedDeviceDeskMode,
  fetchDeskOverview,
  isSharedDeviceDeskMode,
  recordDeskEvent,
  StudyDeskLinkInvalidError,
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
          <p>用爸媽傳的連結嗎？請爸媽重新分享書桌，已儲存的進度會保留。</p>
          <p>已綁定孩子 LINE 的話，請到官方帳號傳「本週教材」取得新連結。仍有問題可傳「找真人」。</p>
          <a className="button button-primary" href={lineOaConfig.addFriendUrl} referrerPolicy="no-referrer">開啟紙屬英文 LINE</a>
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

      {!currentWeek ? (
        <section className="study-desk-card">
          <h2>目前還沒有已發佈的教材</h2>
          <p>第一份每週教材準備好之後，就會出現在這裡喔！</p>
        </section>
      ) : (
        <>
          <StudyDeskHeroCard
            childDisplayName={overview.child.displayName}
            currentWeek={currentWeek}
            hasPastWeeks={pastWeeks.length > 0}
            revealResults={overview.child.revealResults}
            homeworkSubmitted={Boolean(currentWeek.homework_submitted_at)}
            onOpenMaterial={(materialId, hash) => navigate(`/study/${encodeURIComponent(materialId)}${hash ?? ''}`)}
            onOpenPastMaterials={() => {
              document.getElementById('study-desk-history')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
          />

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
                  <p>看到「已儲存」再離開，下次打開就能接著寫。</p>
                </div>
                <div className="study-desk-tip">
                  <span>2. 寫完必做題再交卷</span>
                  <p>完成主課必做題即可交卷（延伸挑戰與隔天複習都另外計算），按住交卷鈕 1 秒就不會誤觸。</p>
                </div>
                <div className="study-desk-tip">
                  <span>3. 爸媽看得到進度</span>
                  <p>交卷後爸媽可以查看成果。已綁定 LINE 並加入好友的爸媽也會收到通知。</p>
                </div>
              </div>
            </section>
          )}

          {pastWeeks.length > 0 && (
            <section id="study-desk-history" className="study-desk-history" aria-label="過去教材">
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
