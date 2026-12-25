import { describe, expect, it } from 'vitest'
import { computeNationwideCoverage } from './coverage.js'
import { buildCandidateHomeUrls, extractMetaRefreshUrl } from './crawler.js'
import { buildMoeDirectorySnapshot, normalizeCityName, normalizeOfficialUrl } from './moe-importer.js'
import {
  computeContentHash,
  decodeHtmlBytes,
  extractAcademicTerm,
  extractExamEvents,
  extractExamScopes,
  extractTextbookAdoptions,
  reconcileExamEvents,
  reconcileTextbookAdoptions,
} from './parsers.js'

describe('moe-importer', () => {
  it('preserves leading zeros, normalizes cities, and filters to latest academic year', () => {
    const snapshot = buildMoeDirectorySnapshot(
      [
        {
          學年度: '114',
          代碼: '014501',
          學校名稱: '市立板橋國中',
          '公/私立': '公立',
          縣市名稱: '[01]新北市',
          地址: '[220]新北市板橋區中正路437號',
          網址: 'http://www.pcjh.ntpc.edu.tw',
        },
        {
          學年度: '115',
          代碼: '014501',
          學校名稱: '市立板橋國中',
          '公/私立': '公立',
          縣市名稱: '[01]新北市',
          地址: '[220]新北市板橋區中正路437號',
          網址: 'http://www.pcjh.ntpc.edu.tw',
        },
        {
          學年度: '115',
          代碼: '034501',
          學校名稱: '市立中正國中',
          '公/私立': '公立',
          縣市名稱: '[30]台北市',
          地址: '[100]台北市中正區愛國東路158號',
          網址: 'www.ccjhs.tp.edu.tw',
        },
      ],
      [
        {
          學年度: '115',
          代碼: '010301',
          學校名稱: '國立華僑高級中等學校附設國中',
          '公/私立': '公立',
          縣市名稱: '[01]新北市',
          地址: '[220]新北市板橋區大觀路一段32號',
          網址: 'https://www.nocsh.ntpc.edu.tw',
        },
      ],
    )

    expect(snapshot.academicYear).toBe(115)
    expect(snapshot.counts).toEqual({ total: 3, juniorHigh: 2, affiliatedJuniorHigh: 1 })
    const banqiao = snapshot.schools.find((s) => s.moeCode === '014501')
    expect(banqiao?.moeCode).toBe('014501')
    expect(banqiao?.city).toBe('新北市')
    expect(banqiao?.district).toBe('板橋區')
    const zhongzheng = snapshot.schools.find((s) => s.moeCode === '034501')
    expect(zhongzheng?.city).toBe('臺北市')
    expect(zhongzheng?.officialUrl).toBe('http://www.ccjhs.tp.edu.tw')
  })

  it('normalizes city names and invalid URLs safely', () => {
    expect(normalizeCityName('[06]台中縣')).toBe('臺中縣')
    expect(normalizeCityName('桃園縣')).toBe('桃園市')
    expect(normalizeOfficialUrl('-')).toBeNull()
  })
})

describe('parsers', () => {
  it('extracts per-grade differing textbook publishers without assuming uniformity', () => {
    const text = `
      115學年度英語科教科書版本一覽
      七年級英語：翰林版
      八年級英語：康軒版
      九年級英語：佳音版
    `
    const adoptions = extractTextbookAdoptions(text, 115, 1, {
      moeCode: '074501',
      sourceKind: 'textbook_adoption',
      sourceUrl: 'https://example.edu.tw/books',
    })
    expect(adoptions).toHaveLength(3)
    expect(adoptions.find((a) => a.grade === 7)?.publisher).toBe('翰林')
    expect(adoptions.find((a) => a.grade === 8)?.publisher).toBe('康軒')
    expect(adoptions.find((a) => a.grade === 9)?.publisher).toBe('佳音')
  })

  it('ignores non-English subject rows and parses multi-column English rows', () => {
    const text = `
      115學年度教科書選用版本
      科目 七年級 八年級 九年級
      國文 康軒 康軒 翰林
      數學 南一 南一 康軒
      英語 康軒 翰林 佳音
    `
    const adoptions = extractTextbookAdoptions(text, 115, 1, {
      moeCode: '034599',
      sourceKind: 'textbook_adoption',
      sourceUrl: 'https://example.edu.tw/textbooks',
    })
    expect(adoptions).toHaveLength(3)
    expect(adoptions.find((a) => a.grade === 7)?.publisher).toBe('康軒')
    expect(adoptions.find((a) => a.grade === 8)?.publisher).toBe('翰林')
    expect(adoptions.find((a) => a.grade === 9)?.publisher).toBe('佳音')

    const nonEnglishOnly = `
      115學年度教科書選用版本
      七年級國文：康軒版
      八年級數學：南一版
    `
    expect(
      extractTextbookAdoptions(nonEnglishOnly, 115, 1, {
        moeCode: '034599',
        sourceKind: 'textbook_adoption',
        sourceUrl: 'https://example.edu.tw/textbooks',
      }),
    ).toHaveLength(0)
  })

  it('reconciles conflicting textbook adoptions and decodes UTF-8/Big5 metadata', () => {
    const reconciled = reconcileTextbookAdoptions([
      {
        moeCode: '034599',
        academicYear: 115,
        semester: 1,
        grade: 7,
        subject: 'english',
        publisher: '康軒',
        edition: null,
        status: 'verified',
        sourceKind: 'textbook_adoption',
        sourceUrl: 'https://example.edu.tw/a',
      },
      {
        moeCode: '034599',
        academicYear: 115,
        semester: 1,
        grade: 7,
        subject: 'english',
        publisher: '翰林',
        edition: null,
        status: 'verified',
        sourceKind: 'textbook_adoption',
        sourceUrl: 'https://example.edu.tw/b',
      },
    ])
    expect(reconciled).toHaveLength(1)
    expect(reconciled[0].status).toBe('conflict')

    // Big5 bytes for "國中" = A4 B8 B0 EA -> A4 B8 (國? wait: 國=B0 EA, 中=A4 A4)
    const big5Bytes = new Uint8Array([
      ...Buffer.from('<meta charset="big5">', 'ascii'),
      0xb0, 0xea, 0xa4, 0xa4,
    ])
    expect(decodeHtmlBytes(big5Bytes, 'text/html; charset=big5')).toContain('國中')
  })

  it('does not guess exact English exam date when only range is published', () => {
    const text = `
      115學年度第一學期行事曆
      第一次定期評量 10/13-10/14
      第二次定期評量 11/26~11/27 英文科：11/27
    `
    expect(extractAcademicTerm(text)).toEqual({ academicYear: 115, semester: 1 })
    const events = extractExamEvents(text, 115, 1, {
      moeCode: '014569',
      sourceKind: 'calendar',
      sourceUrl: 'https://example.edu.tw/cal',
    })
    expect(events).toHaveLength(2)
    expect(events[0].startDate).toBe('2026-10-13')
    expect(events[0].endDate).toBe('2026-10-14')
    expect(events[0].englishExamDate).toBeNull()
    expect(events[1].englishExamDate).toBe('2026-11-27')
  })

  it('extracts explicit unit ranges and reconciles priority & conflicts', () => {
    expect(extractExamScopes('英文科範圍：Unit 1 ~ Unit 3')).toEqual(['U1', 'U2', 'U3'])
    expect(extractExamScopes('尚未公布範圍')).toEqual([])

    const resolved = reconcileExamEvents([
      {
        moeCode: '014569',
        academicYear: 115,
        semester: 1,
        examCode: 'exam_1',
        examLabel: '第一次段考',
        applicableGrades: [7, 8, 9],
        startDate: '2026-10-13',
        endDate: '2026-10-14',
        englishExamDate: null,
        status: 'verified',
        revision: 1,
        sourceKind: 'calendar',
        sourceUrl: 'https://example.edu.tw/cal',
        publishedDate: '2026-08-20',
      },
      {
        moeCode: '014569',
        academicYear: 115,
        semester: 1,
        examCode: 'exam_1',
        examLabel: '第一次段考',
        applicableGrades: [7, 8, 9],
        startDate: '2026-10-15',
        endDate: '2026-10-16',
        englishExamDate: '2026-10-16',
        status: 'verified',
        revision: 2,
        sourceKind: 'correction_notice',
        sourceUrl: 'https://example.edu.tw/notice',
        publishedDate: '2026-09-10',
      },
    ])
    expect(resolved).toHaveLength(1)
    expect(resolved[0].startDate).toBe('2026-10-15')
    expect(resolved[0].englishExamDate).toBe('2026-10-16')
    expect(computeContentHash('abc')).toHaveLength(64)
  })
})

describe('coverage', () => {
  it('computes all 7 coverage denominators accurately', () => {
    const summary = computeNationwideCoverage({
      academicYear: 115,
      semester: 1,
      schools: [
        {
          moeCode: '014569',
          name: '新北市立新莊國民中學',
          shortName: '新莊國中',
          schoolType: 'junior_high',
          ownership: 'public',
          city: '新北市',
          district: '新莊區',
          address: null,
          phone: null,
          officialUrl: 'https://www.hcjh.ntpc.edu.tw',
          urlStatus: 'valid',
          operatingStatus: 'active',
          moeAcademicYear: 115,
          verificationStatus: 'verified',
          lastVerifiedAt: '2026-09-01T00:00:00Z',
        },
        {
          moeCode: '014570',
          name: '新北市立頭前國民中學',
          shortName: '頭前國中',
          schoolType: 'junior_high',
          ownership: 'public',
          city: '新北市',
          district: '新莊區',
          address: null,
          phone: null,
          officialUrl: null,
          urlStatus: 'missing',
          operatingStatus: 'active',
          moeAcademicYear: 115,
          verificationStatus: 'pending',
          lastVerifiedAt: null,
        },
      ],
      terms: [
        {
          moeCode: '014569',
          academicYear: 115,
          semester: 1,
          calendarStatus: 'verified',
          calendarVersion: 1,
          termStartDate: null,
          termEndDate: null,
          lastCheckedAt: '2026-09-01T00:00:00Z',
        },
      ],
      examEvents: [
        {
          moeCode: '014569',
          academicYear: 115,
          semester: 1,
          examCode: 'exam_1',
          examLabel: '第一次段考',
          applicableGrades: [7, 8, 9],
          startDate: '2026-10-13',
          endDate: '2026-10-14',
          englishExamDate: '2026-10-14',
          status: 'verified',
          revision: 1,
          sourceKind: 'exam_schedule',
          sourceUrl: 'https://www.hcjh.ntpc.edu.tw/exam',
          publishedDate: null,
        },
      ],
      examScopes: [
        {
          moeCode: '014569',
          examCode: 'exam_1',
          grade: 7,
          subject: 'english',
          unitCodes: ['U1', 'U2'],
          rawScopeText: 'U1-U2',
          pageRange: null,
          supplementalNotes: null,
          status: 'verified',
          revision: 1,
          sourceKind: 'exam_scope',
          sourceUrl: 'https://www.hcjh.ntpc.edu.tw/scope',
        },
      ],
      textbookAdoptions: [
        {
          moeCode: '014569',
          academicYear: 115,
          semester: 1,
          grade: 7,
          subject: 'english',
          publisher: '康軒',
          edition: null,
          status: 'verified',
          sourceKind: 'textbook_adoption',
          sourceUrl: 'https://www.hcjh.ntpc.edu.tw/books',
        },
      ],
    })

    expect(summary.metrics.schoolVerification).toEqual({ numerator: 1, denominator: 2 })
    expect(summary.metrics.validWebsite).toEqual({ numerator: 1, denominator: 2 })
    expect(summary.metrics.termCalendar).toEqual({ numerator: 1, denominator: 2 })
    expect(summary.metrics.examDate).toEqual({ numerator: 3, denominator: 6 })
    expect(summary.metrics.englishTextbook).toEqual({ numerator: 1, denominator: 6 })
    expect(summary.metrics.exactEnglishExamDate).toEqual({ numerator: 1, denominator: 1 })
    expect(summary.metrics.englishExamScope).toEqual({ numerator: 1, denominator: 3 })
  })
})

describe('crawler helpers', () => {
  it('builds https upgrade and bare-domain fallback candidates for www URLs', () => {
    expect(buildCandidateHomeUrls('http://www.dlsh.tc.edu.tw')).toEqual([
      'http://www.dlsh.tc.edu.tw',
      'https://www.dlsh.tc.edu.tw',
      'https://dlsh.tc.edu.tw/',
    ])
    expect(buildCandidateHomeUrls('https://gljh.tyc.edu.tw')).toEqual([
      'https://gljh.tyc.edu.tw',
    ])
  })

  it('extracts meta refresh redirect URLs safely', () => {
    expect(
      extractMetaRefreshUrl('<meta http-equiv=refresh content="0;url=bin/home.php">', 'https://www.swsh.ntpc.edu.tw/'),
    ).toBe('https://www.swsh.ntpc.edu.tw/bin/home.php')
    expect(
      extractMetaRefreshUrl('<META HTTP-EQUIV="refresh" CONTENT="0;URL=/home">', 'https://www.gjsh.ntpc.edu.tw/'),
    ).toBe('https://www.gjsh.ntpc.edu.tw/home')
    expect(
      extractMetaRefreshUrl('<meta http-equiv="refresh" content="0;url=javascript:alert(1)">', 'https://example.edu.tw/'),
    ).toBeNull()
  })
})
