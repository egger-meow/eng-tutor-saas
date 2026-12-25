import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProfileSummary } from './ProfileSummary'
import type { ChildWithProfile } from '../../hooks/use-parent-data'

function makeChild(preferences: Record<string, unknown>): ChildWithProfile {
  return {
    id: 'child-1',
    display_name: '寬',
    grade: 8,
    grade_stage: 'grade_8',
    is_active: true,
    timezone: 'Asia/Taipei',
    delivery_weekday: 1,
    textbook_version: '翰林',
    next_generation_at: null,
    created_at: '2026-08-01T00:00:00Z',
    profile: {
      child_id: 'child-1',
      baseline_level: 'developing',
      school_progress: 'Lesson 1',
      weekly_minutes: 60,
      learning_goals: '穩固基礎',
      preferences,
    },
  } as unknown as ChildWithProfile
}

describe('ProfileSummary', () => {
  it('strips dangling empty colons from interest categories while keeping filled details', () => {
    const html = renderToStaticMarkup(
      <ProfileSummary
        child={makeChild({
          favoriteStories: '動漫與漫畫：',
          favoriteGames: '冒險遊戲：薩爾達',
          activities: '運動：  ',
        })}
      />,
    )

    expect(html).toContain('動漫與漫畫')
    expect(html).not.toContain('動漫與漫畫：')
    expect(html).toContain('冒險遊戲：薩爾達')
    expect(html).toContain('運動')
    expect(html).not.toContain('運動：')
  })

  it('drops empty colon-only lines inside multi-line interest values', () => {
    const html = renderToStaticMarkup(
      <ProfileSummary
        child={makeChild({
          favoriteStories: '動漫與漫畫：\n；科幻小說：三體',
        })}
      />,
    )

    expect(html).toContain('動漫與漫畫；科幻小說：三體')
    expect(html).not.toContain('動漫與漫畫：')
  })
})
