import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { FeedbackForm } from './FeedbackForm'
import { FeedbackSummary } from './FeedbackSummary'
import { MaterialFeedbackPanel } from './MaterialFeedbackPanel'
import type { Material } from '../../lib/materials'

vi.mock('../../lib/supabase', () => ({
  getSupabaseClient: () => ({
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
  }),
}))

function buildMaterial(feedback: Material['feedback']): Material {
  return {
    id: 'mat-1',
    child_id: 'child-1',
    material_week: '2026-12-01',
    revision: 1,
    student_pdf_path: '',
    parent_answer_pdf_path: '',
    generation_summary: { title: 'Test Week' },
    created_at: '2026-12-01T00:00:00.000Z',
    release_at: '2026-12-01T00:00:00.000Z',
    answer_unlock_requires_submission: true,
    feedback,
  }
}

describe('MaterialFeedbackPanel and FeedbackForm', () => {
  it('shows collapsed 已填寫 ✓ and saved time when feedback exists', () => {
    const feedback = {
      difficulty: 3,
      completion_rate: 75,
      weak_area: 'grammar',
      mistakes_text: null,
      child_comments: null,
      parent_comments: null,
      created_at: '2026-12-04T06:30:00.000Z',
      updated_at: '2026-12-04T06:45:00.000Z',
    }
    const html = renderToStaticMarkup(
      <MaterialFeedbackPanel material={buildMaterial(feedback)} open={false} onSaved={vi.fn()} />,
    )
    expect(html).toContain('已填寫 ✓')
    expect(html).toContain('已儲存於')
    expect(html).toContain('完成 75%')
  })

  it('shows 已收到回饋 when expanded in FeedbackSummary', () => {
    const html = renderToStaticMarkup(
      <FeedbackSummary
        collapsed={false}
        feedback={{
          difficulty: 3,
          completion_rate: 100,
          weak_area: null,
          mistakes_text: null,
          child_comments: null,
          parent_comments: null,
          created_at: '2026-12-04T06:30:00.000Z',
        }}
      />,
    )
    expect(html).toContain('已收到回饋')
    expect(html).toContain('已儲存於')
  })

  it('renders missing-field hint with jump button and aria-describedby when completion is missing', () => {
    const html = renderToStaticMarkup(
      <FeedbackForm
        material={buildMaterial(null)}
        requireExplicitCompletion={true}
        onSaved={vi.fn()}
      />,
    )
    expect(html).toContain('aria-describedby="feedback-missing-mat-1"')
    expect(html).toContain('id="feedback-missing-mat-1"')
    expect(html).toContain('尚缺必填欄位：')
    expect(html).toContain('前往填寫「完成度」↑')
    expect(html).toContain('id="feedback-completion-mat-1"')
  })
})
