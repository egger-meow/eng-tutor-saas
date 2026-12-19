import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MonthlyGrowthSnapshotCard } from './MonthlyGrowthSnapshotCard'
import type { LearningLibrarySummary } from '../../lib/learning-library'

describe('MonthlyGrowthSnapshotCard', () => {
  it('renders real aggregated counts and 4-packet cycle progress', () => {
    const summary: LearningLibrarySummary = {
      totalWeeks: 3,
      vocabulary: { exposed: 12, learning: 5, evidenceMastered: 4, reviewing: 1 },
      grammar: { exposed: 4, learning: 2, evidenceMastered: 2, reviewing: 1 },
      communication: { exposed: 3, learning: 1, evidenceMastered: 1, reviewing: 0 },
      readingTrajectory: { label: '穩定提升中', summary: '文章長度穩步增加' },
      masteryEvidenceExplanation: '依作答記錄整理',
      persistentWeakAreas: [],
      recentImprovements: [],
    } as unknown as LearningLibrarySummary

    const html = renderToStaticMarkup(<MonthlyGrowthSnapshotCard summary={summary} />)
    expect(html).toContain('本週期進度 3 / 4 份')
    expect(html).toContain('>7<') // 4 + 2 + 1 mastered
    expect(html).toContain('>19<') // 12 + 4 + 3 exposed
    expect(html).toContain('>2<') // 1 + 1 + 0 reviewing
    expect(html).toContain('穩定提升中')
  })

  it('celebrates completed 4-packet cycle accurately', () => {
    const summary: LearningLibrarySummary = {
      totalWeeks: 4,
      vocabulary: { exposed: 16, learning: 4, evidenceMastered: 8, reviewing: 0 },
      grammar: { exposed: 4, learning: 1, evidenceMastered: 3, reviewing: 0 },
      communication: { exposed: 4, learning: 1, evidenceMastered: 3, reviewing: 0 },
      readingTrajectory: null,
      masteryEvidenceExplanation: '依作答記錄整理',
      persistentWeakAreas: [],
      recentImprovements: [],
    } as unknown as LearningLibrarySummary

    const html = renderToStaticMarkup(<MonthlyGrowthSnapshotCard summary={summary} />)
    expect(html).toContain('已完成第 1 個學習週期（4 份）')
    expect(html).toContain('width:100%')
  })
})
