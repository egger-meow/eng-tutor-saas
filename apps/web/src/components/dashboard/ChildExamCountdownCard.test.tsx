import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChildExamCountdownCard } from './ChildExamCountdownCard'
import type { Child } from '../../lib/children'

const baseChild: Child = {
  id: 'child-1',
  display_name: '小宇',
  grade: 8,
  grade_stage: 'grade_8',
  is_active: true,
  timezone: 'Asia/Taipei',
  delivery_weekday: 0,
  textbook_version: '翰林',
  upcoming_exam_date: null,
  upcoming_exam_label: null,
  upcoming_exam_scope: null,
  next_generation_at: null,
  created_at: '2026-09-01T00:00:00Z',
}

describe('ChildExamCountdownCard (M5)', () => {
  it('renders clean optional prompt when no exam is configured', () => {
    const html = renderToStaticMarkup(
      <ChildExamCountdownCard child={baseChild} now={new Date('2026-10-01T04:00:00Z')} />,
    )
    expect(html).toContain('尚未設定下次段考時間')
    expect(html).toContain('學校與課本設定')
    expect(html).toContain('手動設定段考')
    expect(html).not.toContain('LINE')
  })

  it('renders 14-day sprint banner and countdown for manual exam date', () => {
    const html = renderToStaticMarkup(
      <ChildExamCountdownCard
        child={{
          ...baseChild,
          upcoming_exam_date: '2026-10-13',
          upcoming_exam_label: '第一次段考',
          upcoming_exam_scope: 'U1-U2',
        }}
        now={new Date('2026-10-04T04:00:00Z')}
      />,
    )
    expect(html).toContain('第一次段考 · 倒數 9 天')
    expect(html).toContain('2026-10-13（英文科）')
    expect(html).toContain('範圍：U1-U2')
    expect(html).toContain('來源：家長手動設定')
    expect(html).toContain('段考衝刺模式進行中')
  })
})
