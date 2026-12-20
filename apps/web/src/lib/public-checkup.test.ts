import { describe, expect, it } from 'vitest'
import {
  buildCheckupShareText,
  buildCheckupShareUrl,
  buildLineShareUrl,
  buildProfileDraftFromCheckup,
  type CheckupResultSummary,
} from './public-checkup'
import { validateProfileStep } from './profile-form'

const sampleResult: CheckupResultSummary = {
  gradeStage: 'grade_8',
  gradeStageLabelZh: '國二',
  totalItems: 8,
  correctCount: 5,
  skippedCount: 1,
  overallHeadlineZh: '有抓到方向了，先從最容易見效的觀念開始',
  overallSummaryZh: '這 8 題答對 5 題。',
  domainSummaries: [
    { domain: 'vocabulary', labelZh: '單字', correct: 2, total: 2, skipped: 0, status: 'secure', statusLabelZh: '基礎穩固' },
    { domain: 'grammar', labelZh: '文法', correct: 1, total: 3, skipped: 1, status: 'needs_support', statusLabelZh: '優先補強' },
    { domain: 'reading', labelZh: '閱讀', correct: 2, total: 3, skipped: 0, status: 'developing', statusLabelZh: '正在建立' },
  ],
  focusSkills: [
    {
      skill: 'verb_tense_agreement',
      skillLabelZh: '時態與主詞動詞一致',
      domain: 'grammar',
      domainLabelZh: '文法',
      tipZh: '看到時間關鍵字就先圈起來。',
    },
  ],
  itemReviews: [],
  suggestedProfilePatch: {
    grade: 8,
    gradeStage: 'grade_8',
    baselineLevel: 'developing',
    vocabularyLevel: 'on-level',
    grammarLevel: 'needs-support',
    readingLevel: 'developing',
    knownWeaknesses: '3 分鐘弱點體檢建議優先練習：文法（時態與主詞動詞一致）。',
  },
}

describe('public-checkup client helpers', () => {
  it('builds a valid onboarding ProfileDraft from checkup results', () => {
    const draft = buildProfileDraftFromCheckup(sampleResult, '小安', ['籃球 / NBA', '  ', '籃球 / NBA'])
    expect(draft.displayName).toBe('小安')
    expect(draft.grade).toBe(8)
    expect(draft.gradeStage).toBe('grade_8')
    expect(draft.baselineLevel).toBe('developing')
    expect(draft.vocabularyLevel).toBe('on-level')
    expect(draft.grammarLevel).toBe('needs-support')
    expect(draft.readingLevel).toBe('developing')
    expect(draft.interests).toEqual(['籃球 / NBA'])
    expect(validateProfileStep(1, draft)).toEqual({})
  })

  it('builds non-PII share copy and LINE share URL with UTM tracking', () => {
    const url = buildCheckupShareUrl('https://paperbond.jjmowlab.com')
    expect(url).toBe('https://paperbond.jjmowlab.com/checkup?utm_source=checkup_share&utm_medium=referral')

    const text = buildCheckupShareText(url)
    expect(text).toContain('3 分鐘國中英文弱點體檢')
    expect(text).not.toContain('5/8')
    expect(text).not.toContain('國二')
    expect(text).not.toContain('時態與主詞動詞一致')
    expect(text).not.toContain('小安')
    expect(text).toContain(url)

    const lineUrl = buildLineShareUrl(text)
    expect(lineUrl.startsWith('https://line.me/R/msg/text/?')).toBe(true)
  })
})
