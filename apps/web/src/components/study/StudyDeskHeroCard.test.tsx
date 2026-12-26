import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { StudyDeskHeroCard } from './StudyDeskHeroCard'
import type { StudyDeskMaterialSummary } from '../../lib/study-desk-api'

const baseMaterial: StudyDeskMaterialSummary = {
  material_id: 'mat-1',
  week_number: 1,
  title: 'Minecraft 的紅石，為什麼可以做出電腦？',
  material_week: '2026-W52',
  created_at: '2026-12-26T00:00:00Z',
  release_at: '2026-12-26T00:00:00Z',
  has_student_pdf: true,
  draft_answered_count: 0,
  total_question_count: 7,
  draft_updated_at: null,
  submitted_at: null,
  submitted_via: null,
  flagged_count: 0,
}

describe('StudyDeskHeroCard', () => {
  it('renders single-action hero for unstarted child', () => {
    const html = renderToStaticMarkup(
      <StudyDeskHeroCard
        childDisplayName="寬"
        currentWeek={baseMaterial}
        hasPastWeeks={false}
        onOpenMaterial={vi.fn()}
      />,
    )
    expect(html).toContain('嗨，寬 👋')
    expect(html).toContain('今天先花 10 分鐘就好')
    expect(html).toContain('Minecraft 的紅石，為什麼可以做出電腦？')
    expect(html).toContain('開始今天的 10 分鐘 →')
    expect(html).toContain('讀懂文章')
    expect(html).toContain('接著練習英文')
    expect(html).toContain('明天再複習')
  })

  it('renders resume CTA when draft is in progress and shows past materials link when available', () => {
    const html = renderToStaticMarkup(
      <StudyDeskHeroCard
        childDisplayName="小宇"
        currentWeek={{ ...baseMaterial, draft_answered_count: 3 }}
        hasPastWeeks={true}
        onOpenMaterial={vi.fn()}
        onOpenPastMaterials={vi.fn()}
      />,
    )
    expect(html).toContain('繼續上次的地方 →')
    expect(html).toContain('已寫 3 / 7 題')
    expect(html).toContain('過去的教材 →')
  })

  it('renders results CTA when main lesson is submitted', () => {
    const html = renderToStaticMarkup(
      <StudyDeskHeroCard
        childDisplayName="小宇"
        currentWeek={{ ...baseMaterial, submitted_at: '2026-12-26T08:00:00Z' }}
        hasPastWeeks={false}
        onOpenMaterial={vi.fn()}
      />,
    )
    expect(html).toContain('這週主課已經完成了 ✓')
    expect(html).toContain('看看作答解析 →')
    expect(html).toContain('查看作答與解析 →')
  })
})
