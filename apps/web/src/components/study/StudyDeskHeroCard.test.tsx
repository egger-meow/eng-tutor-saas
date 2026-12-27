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
  homework_question_count: 2,
  draft_updated_at: null,
  submitted_at: null,
  submitted_via: null,
  flagged_count: 0,
}

describe('StudyDeskHeroCard', () => {
  it('does not call a partial review complete or promise hidden results', () => {
    const html = renderToStaticMarkup(
      <StudyDeskHeroCard childDisplayName="測試" hasPastWeeks={false} onOpenMaterial={vi.fn()}
        revealResults={false} currentWeek={{ ...baseMaterial, submitted_at: '2026-12-26T08:00:00Z',
          homework_submitted_at: '2026-12-27T08:00:00Z', homework_answered_count: 1, homework_question_count: 2 }} />,
    )
    expect(html).toContain('複習已部分送出')
    expect(html).toContain('查看交卷紀錄')
    expect(html).not.toContain('本週已完成')
    expect(html).not.toContain('解析')
  })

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
    expect(html).toContain('開始作答')
    expect(html).toContain('主課交卷')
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
    expect(html).not.toContain('讀懂文章')
    expect(html).not.toContain('3 分鐘')
    expect(html).toContain('過去的教材 →')
  })

  it('renders results CTA on same day and next-day review CTA on next Taipei day', () => {
    const sameDayHtml = renderToStaticMarkup(
      <StudyDeskHeroCard
        childDisplayName="小宇"
        currentWeek={{
          ...baseMaterial,
          submitted_at: '2026-12-26T08:00:00Z',
          homework_question_count: 2,
          homework_answered_count: 0,
        }}
        hasPastWeeks={false}
        now={new Date('2026-12-26T12:00:00Z')}
        onOpenMaterial={vi.fn()}
      />,
    )
    expect(sameDayHtml).toContain('這週主課已經完成了 ✓')
    expect(sameDayHtml).toContain('看看哪裡可以更好 →')
    expect(sameDayHtml).toContain('先做隔天複習 →')
    expect(sameDayHtml).toContain('主課已完成 · 待複習')

    const nextDayHtml = renderToStaticMarkup(
      <StudyDeskHeroCard
        childDisplayName="小宇"
        currentWeek={{
          ...baseMaterial,
          submitted_at: '2026-12-26T08:00:00Z',
          homework_question_count: 2,
          homework_answered_count: 1,
        }}
        hasPastWeeks={false}
        now={new Date('2026-12-27T01:00:00Z')}
        onOpenMaterial={vi.fn()}
      />,
    )
    expect(nextDayHtml).toContain('繼續複習 →')
    expect(nextDayHtml).toContain('複習作答中（1/2 題）')
    expect(nextDayHtml).toContain('查看作答與解析 →')
  })

  it('renders completion CTA after homework review and new story CTA for Week 2+', () => {
    const finishedHtml = renderToStaticMarkup(
      <StudyDeskHeroCard
        childDisplayName="小宇"
        currentWeek={{
          ...baseMaterial,
          submitted_at: '2026-12-26T08:00:00Z',
          homework_submitted_at: '2026-12-27T02:00:00Z',
          homework_question_count: 2,
          homework_answered_count: 2,
        }}
        hasPastWeeks={false}
        onOpenMaterial={vi.fn()}
      />,
    )
    expect(finishedHtml).toContain('本週已完成 ✓')
    expect(finishedHtml).toContain('看看這週學會了什麼 →')

    const week2Html = renderToStaticMarkup(
      <StudyDeskHeroCard
        childDisplayName="小宇"
        currentWeek={{ ...baseMaterial, week_number: 2 }}
        hasPastWeeks={true}
        onOpenMaterial={vi.fn()}
      />,
    )
    expect(week2Html).toContain('開始新的故事 →')
  })
})
