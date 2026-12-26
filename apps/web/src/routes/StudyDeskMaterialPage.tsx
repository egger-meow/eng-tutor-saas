import { useEffect, useMemo, useState } from 'react'
import { navigate } from '../app/use-route'
import { PaperReader } from '../components/materials/renderer/PaperReader'
import { createDeskStudyDataSource } from '../lib/study-data-source'
import {
  captureStudyDeskToken,
  clearStudyDeskToken,
  exitSharedDeviceDeskMode,
  fetchDeskMaterial,
  isSharedDeviceDeskMode,
  recordDeskEvent,
  StudyDeskLinkInvalidError,
  type StudyDeskMaterialResponse,
} from '../lib/study-desk-api'

export function StudyDeskMaterialPage({ materialId }: { materialId: string }) {
  const [token] = useState<string | null>(() => captureStudyDeskToken())
  const [sharedDeviceMode] = useState(() => isSharedDeviceDeskMode())
  const [loading, setLoading] = useState(Boolean(token))
  const [invalidLink, setInvalidLink] = useState(!token)
  const [error, setError] = useState('')
  const [data, setData] = useState<StudyDeskMaterialResponse | null>(null)

  useEffect(() => {
    if (!token) {
      setInvalidLink(true)
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setError('')
    void fetchDeskMaterial(token, materialId)
      .then((res) => {
        if (!active) return
        setData(res)
        setInvalidLink(false)
        void recordDeskEvent(token, materialId, 'desk_opened')
      })
      .catch((caught) => {
        if (!active) return
        if (caught instanceof StudyDeskLinkInvalidError) {
          clearStudyDeskToken()
          setInvalidLink(true)
        } else {
          setError('這份教材暫時無法打開，請回到書桌再試一次。')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [token, materialId])

  const dataSource = useMemo(() => {
    if (!token || !data) return undefined
    return createDeskStudyDataSource(token, {
      draft: data.draft,
      homeworkDraft: data.homeworkDraft,
      submission: data.submission,
      homeworkSubmission: data.homeworkSubmission,
      navigation: data.navigation,
      reflection: data.reflection,
    })
  }, [token, data])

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
          <p>正在載入教材…</p>
        </section>
      </main>
    )
  }

  if (error || !data || !dataSource) {
    return (
      <main className="study-desk-shell" role="alert">
        <section className="study-desk-card">
          <h1>教材暫時打不開</h1>
          <p>{error || '請稍後再試一次。'}</p>
          <button type="button" className="button button-primary" onClick={() => navigate('/study')}>
            回到我的書桌
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="study-desk-reader-wrap">
      <div className="study-desk-topbar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <button type="button" className="text-link" onClick={() => navigate('/study')}>
          ← 回到 {data.child.displayName} 的書桌
        </button>
        {sharedDeviceMode && (
          <button
            type="button"
            className="button button-quiet button-sm"
            onClick={() => {
              exitSharedDeviceDeskMode()
              navigate('/dashboard')
            }}
          >
            離開孩子模式（回爸媽總覽）
          </button>
        )}
      </div>
      <PaperReader
        projection={data.projection}
        mode="desk"
        deskToken={token ?? undefined}
        dataSource={dataSource}
        revealResults={data.child.revealResults}
        onBackToDesk={() => navigate('/study')}
      />
    </main>
  )
}
