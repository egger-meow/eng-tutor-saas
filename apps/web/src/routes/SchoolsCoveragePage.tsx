import { useEffect, useState } from 'react'
import { AppShell } from '../components/layout/AppShell'
import { PublicFooter } from '../components/layout/PublicFooter'
import { PublicHeader } from '../components/layout/PublicHeader'
import { PageTransition } from '../components/motion/PageTransition'
import {
  fetchPublicSchoolCoverageList,
  fetchPublicSchoolCoverageSummary,
  type CoverageRatio,
  type NationwideCoverageSummary,
  type PublicSchoolListResult,
} from '../lib/school-coverage'

const STATUS_LABELS: Record<string, string> = {
  verified: '已核實',
  partial: '部分核實',
  pending: '待查核',
  unreachable: '網站無法存取',
  conflict: '資料衝突',
  missing: '未公告／缺漏',
}

function formatRatio(ratio: CoverageRatio): string {
  if (ratio.denominator === 0) return '0 / 0（尚無分母）'
  const pct = ((ratio.numerator / ratio.denominator) * 100).toFixed(1)
  return `${ratio.numerator} / ${ratio.denominator}（${pct}%）`
}

export function SchoolsCoveragePage() {
  const [summary, setSummary] = useState<NationwideCoverageSummary | null>(null)
  const [list, setList] = useState<PublicSchoolListResult | null>(null)
  const [dataSource, setDataSource] = useState<'supabase' | 'moe_snapshot' | null>(null)
  const [selectedCity, setSelectedCity] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    void fetchPublicSchoolCoverageSummary()
      .then((res) => {
        if (cancelled) return
        setSummary(res.summary)
        setDataSource(res.source)
      })
      .catch(() => {
        if (!cancelled) setError('目前無法載入全台國中資料覆蓋率，請稍後再試。')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchPublicSchoolCoverageList({
      city: selectedCity || undefined,
      status: selectedStatus || undefined,
      search: search || undefined,
      limit: 50,
      offset,
    })
      .then((res) => {
        if (cancelled) return
        setList(res.list)
      })
      .catch(() => {
        if (!cancelled) setError('目前無法載入學校清單，請稍後再試。')
      })
    return () => {
      cancelled = true
    }
  }, [selectedCity, selectedStatus, search, offset])

  const metricCards = summary
    ? [
        { label: '學校查核率', ratio: summary.metrics.schoolVerification, note: '已查核有效學校 / 教育部最新有效名錄' },
        { label: '有效官網率', ratio: summary.metrics.validWebsite, note: '官網可正常連線 / 全部有效學校' },
        { label: '學期行事曆取得率', ratio: summary.metrics.termCalendar, note: '取得學期行事曆 / 全部應查學校' },
        { label: '段考日期覆蓋率', ratio: summary.metrics.examDate, note: '學校 × 適用年級（七、八、九年級）' },
        { label: '英文版本覆蓋率', ratio: summary.metrics.englishTextbook, note: '已核實英文課本版本（學校 × 年級）' },
        { label: '英文確切考試日覆蓋率', ratio: summary.metrics.exactEnglishExamDate, note: '已知確切英文考試日 / 已知適用段考事件' },
        { label: '英文範圍覆蓋率', ratio: summary.metrics.englishExamScope, note: '已核實英文段考範圍 / 已知適用段考事件' },
      ]
    : []

  return (
    <AppShell header={<PublicHeader />}>
      <PageTransition>
        <main className="page-container" style={{ maxWidth: '1080px', margin: '0 auto', padding: '2.5rem 1.25rem 4rem' }}>
          <header style={{ marginBottom: '2rem' }}>
            <p className="overline">全台國中公開資料查核</p>
            <h1>全台國中校曆與英文版本覆蓋率</h1>
            <p className="lede">
              依據教育部最新公開名錄建立逐校查核清單，公開各縣市與學校的實際查核進度與缺漏率。此頁面僅呈現公開學校資訊，不包含任何家庭或孩子個人資料。
            </p>
            {summary && (
              <p style={{ fontSize: '0.92rem', color: 'var(--color-ink-muted, #57534e)', marginTop: '0.5rem' }}>
                名錄基準：{summary.academicYear ? `${summary.academicYear} 學年度` : '最新學年度'}
                {dataSource === 'moe_snapshot' ? '（目前顯示教育部最新公開名錄基準，逐校網站查核持續更新中）' : ''}
              </p>
            )}
          </header>

          {loading && <p role="status">正在載入全台國中資料覆蓋率…</p>}
          {error && <p role="alert">{error}</p>}

          {summary && (
            <>
              <section aria-label="全台覆蓋率指標" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '2.5rem' }}>
                {metricCards.map((card) => (
                  <article key={card.label} className="panel" style={{ padding: '1.1rem 1.25rem' }}>
                    <h2 style={{ fontSize: '0.95rem', margin: '0 0 0.4rem' }}>{card.label}</h2>
                    <p style={{ fontSize: '1.2rem', fontWeight: 700, margin: '0 0 0.35rem' }}>{formatRatio(card.ratio)}</p>
                    <p style={{ fontSize: '0.82rem', color: 'var(--color-ink-muted, #57534e)', margin: 0 }}>{card.note}</p>
                  </article>
                ))}
              </section>

              <section aria-label="篩選與搜尋學校" className="panel" style={{ padding: '1.25rem', marginBottom: '1.5rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <span>縣市</span>
                    <select
                      aria-label="篩選縣市"
                      value={selectedCity}
                      onChange={(e) => {
                        setSelectedCity(e.target.value)
                        setOffset(0)
                      }}
                    >
                      <option value="">全台各縣市（{summary.cities.reduce((sum, c) => sum + c.activeSchools, 0)} 校）</option>
                      {summary.cities.map((c) => (
                        <option key={c.city} value={c.city}>
                          {c.city}（{c.activeSchools} 校）
                        </option>
                      ))}
                    </select>
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <span>查核狀態</span>
                    <select
                      aria-label="篩選查核狀態"
                      value={selectedStatus}
                      onChange={(e) => {
                        setSelectedStatus(e.target.value)
                        setOffset(0)
                      }}
                    >
                      <option value="">全部狀態</option>
                      {Object.entries(STATUS_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <span>搜尋校名、行政區或教育部代碼</span>
                    <input
                      type="search"
                      aria-label="搜尋學校"
                      placeholder="例如：板橋國中、新莊區、014501"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value)
                        setOffset(0)
                      }}
                    />
                  </label>
                </div>
              </section>
            </>
          )}

          {list && (
            <section aria-label="學校查核明細">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <p style={{ margin: 0 }}>
                  共 <strong>{list.total}</strong> 所學校，顯示第 {list.total === 0 ? 0 : list.offset + 1}–{Math.min(list.offset + list.schools.length, list.total)} 筆
                </p>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={offset === 0}
                    onClick={() => setOffset((prev) => Math.max(0, prev - 50))}
                  >
                    上一頁
                  </button>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={offset + 50 >= list.total}
                    onClick={() => setOffset((prev) => prev + 50)}
                  >
                    下一頁
                  </button>
                </div>
              </div>

              <div className="panel" style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.92rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border, #e7e5e4)' }}>
                      <th style={{ padding: '0.75rem' }}>代碼</th>
                      <th style={{ padding: '0.75rem' }}>縣市 / 行政區</th>
                      <th style={{ padding: '0.75rem' }}>學校名稱</th>
                      <th style={{ padding: '0.75rem' }}>類型</th>
                      <th style={{ padding: '0.75rem' }}>狀態</th>
                      <th style={{ padding: '0.75rem' }}>官網</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.schools.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center' }}>
                          沒有符合條件的學校資料。
                        </td>
                      </tr>
                    ) : (
                      list.schools.map((school) => (
                        <tr key={school.moeCode} style={{ borderBottom: '1px solid var(--color-border-subtle, #f5f5f4)' }}>
                          <td style={{ padding: '0.65rem 0.75rem', fontFamily: 'monospace' }}>{school.moeCode}</td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            {school.city}
                            {school.district ? ` ${school.district}` : ''}
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem', fontWeight: 600 }}>{school.name}</td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            {school.schoolType === 'affiliated_junior_high' ? '附設國中部' : '專設國中'}
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            {STATUS_LABELS[school.verificationStatus] ?? school.verificationStatus}
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            {school.officialUrl ? (
                              <a href={school.officialUrl} target="_blank" rel="noopener noreferrer">
                                學校官網
                              </a>
                            ) : (
                              '未登錄'
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </PageTransition>
      <PublicFooter />
    </AppShell>
  )
}
