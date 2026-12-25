import { useEffect, useState } from 'react'
import type { Child } from '../../lib/children'
import {
  confirmSemesterSuggestions,
  loadChildSchoolState,
  saveChildSchoolSelection,
  searchSchoolsForSelection,
  submitMissingSchoolReport,
  type ChildSchoolLoadedState,
  type SchoolOption,
} from '../../lib/child-school'

const TAIWAN_CITIES = [
  '臺北市', '新北市', '桃園市', '臺中市', '臺南市', '高雄市',
  '基隆市', '新竹市', '嘉義市', '新竹縣', '苗栗縣', '彰化縣',
  '南投縣', '雲林縣', '嘉義縣', '屏東縣', '宜蘭縣', '花蓮縣',
  '臺東縣', '澎湖縣', '金門縣', '連江縣',
]

export function ChildSchoolControl({
  child,
  onUpdated,
}: {
  child: Child
  onUpdated?: () => void
}) {
  const [state, setState] = useState<ChildSchoolLoadedState | null>(null)
  const [city, setCity] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SchoolOption[]>([])
  const [selectedChecks, setSelectedChecks] = useState<Record<string, boolean>>({})
  const [showMissingForm, setShowMissingForm] = useState(false)
  const [missingCity, setMissingCity] = useState('臺北市')
  const [missingName, setMissingName] = useState('')
  const [missingDistrict, setMissingDistrict] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void loadChildSchoolState(child.id, child.grade).then((loaded) => {
      if (cancelled) return
      setState(loaded)
      const initial: Record<string, boolean> = {}
      for (const item of loaded.suggestions) {
        initial[`${item.itemKind}:${item.targetId}`] = item.state !== 'dismissed' && item.state !== 'cancelled'
      }
      setSelectedChecks(initial)
    })
    return () => {
      cancelled = true
    }
  }, [child.id, child.grade])

  useEffect(() => {
    if (!city && !query.trim()) {
      setResults([])
      return
    }
    let cancelled = false
    void searchSchoolsForSelection({ city: city || undefined, query: query.trim() || undefined, limit: 15 }).then(
      (rows) => {
        if (!cancelled) setResults(rows)
      },
    )
    return () => {
      cancelled = true
    }
  }, [city, query])

  async function handleSelectSchool(school: SchoolOption) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await saveChildSchoolSelection(child.id, {
        schoolId: school.id,
        selectionStatus: 'selected',
      })
      const reloaded = await loadChildSchoolState(child.id, child.grade)
      setState(reloaded)
      setResults([])
      setQuery('')
      const initial: Record<string, boolean> = {}
      for (const item of reloaded.suggestions) {
        initial[`${item.itemKind}:${item.targetId}`] = item.state !== 'dismissed' && item.state !== 'cancelled'
      }
      setSelectedChecks(initial)
      setMessage(`已選擇 ${school.city} ${school.name}，請確認下方本學期建議資訊後套用。`)
      onUpdated?.()
    } catch {
      setError('目前無法儲存學校選擇（若資料庫尚未更新，可先手動設定版本與段考日期）。')
    } finally {
      setBusy(false)
    }
  }

  async function handleSkipSchool() {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await saveChildSchoolSelection(child.id, {
        schoolId: null,
        selectionStatus: 'skipped',
      })
      const reloaded = await loadChildSchoolState(child.id, child.grade)
      setState(reloaded)
      setMessage('已設為暫時不填學校，維持現有個人化流程。')
      onUpdated?.()
    } catch {
      setError('目前無法更新學校設定，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  async function handleMissingReportSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!missingName.trim() || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await submitMissingSchoolReport({
        reportedCity: missingCity,
        reportedSchoolName: missingName,
        reportedDistrict: missingDistrict,
      })
      await saveChildSchoolSelection(child.id, {
        schoolId: null,
        selectionStatus: 'not_found',
      })
      setShowMissingForm(false)
      setMissingName('')
      setMissingDistrict('')
      setMessage('已收到回報！我們會盡快核實並補上學校資料，在此之前你仍可手動填寫版本與段考時間。')
      onUpdated?.()
    } catch {
      setError('送出學校回報失敗，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmSemester() {
    if (!state || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await confirmSemesterSuggestions(
        child,
        state.suggestions.map((item) => {
          const key = `${item.itemKind}:${item.targetId}`
          const checked = Boolean(selectedChecks[key])
          return {
            item,
            decision: checked ? 'confirmed' : 'dismissed',
          }
        }),
      )
      const reloaded = await loadChildSchoolState(child.id, child.grade)
      setState(reloaded)
      setMessage('已確認並套用這學期的學校資訊！')
      onUpdated?.()
    } catch {
      setError('確認學校資訊時發生錯誤，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  const hasChangedItems = Boolean(state?.suggestions.some((s) => s.state === 'revision_changed'))

  return (
    <section className="panel" aria-label={`${child.display_name} 就讀學校設定`} style={{ marginTop: '1rem', padding: '1.25rem' }}>
      <p className="overline">孩子就讀的學校（選填）</p>
      <p style={{ marginTop: 0, color: 'var(--color-ink-muted, #57534e)' }}>
        選擇學校後，我們會先顯示查核到的英文課本版本、段考時間與範圍，經你確認後才套用。
      </p>

      {state?.school && (
        <div style={{ padding: '0.85rem 1rem', background: 'rgba(40, 79, 62, 0.05)', borderRadius: '8px', marginBottom: '1rem' }}>
          <strong>
            目前學校：{state.school.city} {state.school.district ?? ''} {state.school.name}
          </strong>
          {state.school.officialUrl && (
            <span style={{ marginLeft: '0.75rem' }}>
              <a href={state.school.officialUrl} target="_blank" rel="noopener noreferrer">
                查看學校公告
              </a>
            </span>
          )}
        </div>
      )}

      {hasChangedItems && (
        <div className="notice" role="status" style={{ marginBottom: '1rem' }}>
          學校公告有修訂項目，僅需重新確認變動項目即可。
        </div>
      )}

      {state?.suggestions && state.suggestions.length > 0 && (
        <div style={{ marginBottom: '1.25rem', border: '1px solid var(--color-border, #e7e5e4)', borderRadius: '8px', padding: '1rem' }}>
          <h3 style={{ marginTop: 0, fontSize: '1rem' }}>
            我們找到這學期的學校資訊（{child.grade} 年級）
          </h3>
          <ul style={{ listStyle: 'none', padding: 0, margin: '0.75rem 0', display: 'grid', gap: '0.6rem' }}>
            {state.suggestions.map((item) => {
              const key = `${item.itemKind}:${item.targetId}`
              const checked = Boolean(selectedChecks[key])
              return (
                <li key={key} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
                  <input
                    id={`school-item-${child.id}-${key}`}
                    type="checkbox"
                    checked={checked}
                    disabled={item.state === 'cancelled'}
                    onChange={(e) => setSelectedChecks((prev) => ({ ...prev, [key]: e.target.checked }))}
                  />
                  <label htmlFor={`school-item-${child.id}-${key}`} style={{ cursor: 'pointer' }}>
                    <strong>{item.label}</strong>
                    {item.state === 'revision_changed' && <span style={{ marginLeft: '0.5rem', color: '#b45309' }}>（公告已更新，請重新確認）</span>}
                    {item.state === 'cancelled' && <span style={{ marginLeft: '0.5rem', color: '#b91c1c' }}>（學校已撤銷或改期）</span>}
                    {item.state === 'overridden' && <span style={{ marginLeft: '0.5rem', color: '#0369a1' }}>（家長手動優先）</span>}
                    <div style={{ fontSize: '0.88rem', color: 'var(--color-ink-muted, #57534e)' }}>{item.detail}</div>
                  </label>
                </li>
              )
            })}
          </ul>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => void handleConfirmSemester()}
          >
            確認並套用這學期的資訊
          </button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '0.75rem' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span>縣市</span>
          <select aria-label="選擇縣市" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">全部縣市</option>
            {TAIWAN_CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span>搜尋國中名稱</span>
          <input
            type="search"
            aria-label="搜尋國中名稱"
            placeholder="例如：板橋國中、新莊"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      {results.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '0.5rem 0 1rem', border: '1px solid var(--color-border, #e7e5e4)', borderRadius: '8px', maxHeight: '220px', overflowY: 'auto' }}>
          {results.map((school) => (
            <li key={school.moeCode} style={{ borderBottom: '1px solid var(--color-border-subtle, #f5f5f4)' }}>
              <button
                type="button"
                className="button button-secondary"
                style={{ width: '100%', textAlign: 'left', justifyContent: 'space-between', borderRadius: 0 }}
                disabled={busy}
                onClick={() => void handleSelectSchool(school)}
              >
                <span>
                  {school.name} · {school.city}{school.district ? ` ${school.district}` : ''}
                </span>
                <span style={{ fontSize: '0.82rem', opacity: 0.75 }}>
                  {school.schoolType === 'affiliated_junior_high' ? '附設國中部' : '專設國中'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
        <button
          type="button"
          className="button button-secondary"
          disabled={busy}
          onClick={() => setShowMissingForm((prev) => !prev)}
        >
          找不到學校
        </button>
        <button
          type="button"
          className="button button-secondary"
          disabled={busy}
          onClick={() => void handleSkipSchool()}
        >
          暫時不填
        </button>
      </div>

      {showMissingForm && (
        <form onSubmit={(e) => void handleMissingReportSubmit(e)} style={{ marginTop: '1rem', padding: '1rem', border: '1px solid var(--color-border, #e7e5e4)', borderRadius: '8px', display: 'grid', gap: '0.65rem' }}>
          <strong>回報找不到的學校</strong>
          <select aria-label="回報縣市" value={missingCity} onChange={(e) => setMissingCity(e.target.value)}>
            {TAIWAN_CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            aria-label="回報學校名稱"
            placeholder="請輸入完整國中名稱"
            value={missingName}
            onChange={(e) => setMissingName(e.target.value)}
            required
          />
          <input
            aria-label="回報行政區（選填）"
            placeholder="行政區（選填）"
            value={missingDistrict}
            onChange={(e) => setMissingDistrict(e.target.value)}
          />
          <button type="submit" className="button" disabled={busy}>
            送出回報
          </button>
        </form>
      )}

      {message && <p role="status" style={{ marginTop: '0.75rem', color: 'var(--color-action, #166534)' }}>{message}</p>}
      {error && <p role="alert" style={{ marginTop: '0.75rem', color: '#b91c1c' }}>{error}</p>}
    </section>
  )
}
