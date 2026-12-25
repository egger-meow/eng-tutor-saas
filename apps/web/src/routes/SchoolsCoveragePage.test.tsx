import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { SchoolsCoveragePage } from './SchoolsCoveragePage'
import {
  computeSnapshotCoverageSummary,
  fetchPublicSchoolCoverageList,
  fetchPublicSchoolCoverageSummary,
} from '../lib/school-coverage'
import { parseRoute } from '../app/routes'

describe('SchoolsCoveragePage (/schools)', () => {
  it('parses /schools as a public route', () => {
    expect(parseRoute('/schools')).toEqual({ name: 'schools', params: {}, path: '/schools' })
  })

  it('renders public coverage heading and privacy notice', () => {
    const html = renderToStaticMarkup(<SchoolsCoveragePage />)
    expect(html).toContain('全台國中公開資料查核')
    expect(html).toContain('全台國中校曆與英文版本覆蓋率')
    expect(html).toContain('不包含任何家庭或孩子個人資料')
  })

  it('computes real nationwide MOE snapshot coverage and supports city/search filtering', async () => {
    const { summary, source } = await fetchPublicSchoolCoverageSummary()
    expect(source).toBe('moe_snapshot')
    expect(summary.metrics.schoolVerification.denominator).toBeGreaterThanOrEqual(900)
    expect(summary.cities.length).toBeGreaterThanOrEqual(20)

    const { list } = await fetchPublicSchoolCoverageList({ city: '新北市', search: '板橋', limit: 20, offset: 0 })
    expect(list.total).toBeGreaterThanOrEqual(1)
    expect(list.schools.some((s) => s.city === '新北市' && s.name.includes('板橋'))).toBe(true)

    const computed = computeSnapshotCoverageSummary({
      generatedAt: '2026-12-25T00:00:00Z',
      academicYear: 115,
      schools: [
        {
          moeCode: '014501',
          name: '市立板橋國中',
          shortName: '板橋國中',
          schoolType: 'junior_high',
          city: '新北市',
          district: '板橋區',
          officialUrl: 'http://www.pcjh.ntpc.edu.tw',
          urlStatus: 'valid',
          operatingStatus: 'active',
          moeAcademicYear: 115,
          verificationStatus: 'verified',
          lastVerifiedAt: '2026-12-25T00:00:00Z',
        },
      ],
    })
    expect(computed.metrics.schoolVerification).toEqual({ numerator: 1, denominator: 1 })
    expect(computed.metrics.validWebsite).toEqual({ numerator: 1, denominator: 1 })
  })
})
