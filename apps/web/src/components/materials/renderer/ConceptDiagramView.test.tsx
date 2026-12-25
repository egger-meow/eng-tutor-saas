import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ConceptDiagramView } from './ConceptDiagramView'
import { QuestionRenderer } from './QuestionRenderer'
import { CHAPTER_NAV_LABEL } from './ChapterQuickNav'

describe('ConceptDiagramView', () => {
  it('renders timeline items as semantic HTML list without SVG data URI', () => {
    const html = renderToStaticMarkup(
      <ConceptDiagramView
        diagram={{
          type: 'diagram',
          kind: 'timeline',
          titleZh: '事件演變',
          items: [
            { label: '2024', detail: '第一版上線' },
            { label: '2025', detail: '第二版更新並支援更多功能' },
          ],
        }}
      />,
    )

    expect(html).toContain('TIMELINE')
    expect(html).toContain('事件演變')
    expect(html).toContain('第一版上線')
    expect(html).toContain('第二版更新並支援更多功能')
    expect(html).toContain('<ol class="diagram-timeline">')
    expect(html).not.toContain('data:image/svg+xml')
  })

  it('renders compare rows as semantic responsive table', () => {
    const html = renderToStaticMarkup(
      <ConceptDiagramView
        diagram={{
          type: 'diagram',
          kind: 'compare',
          titleZh: '方案比較',
          leftTitle: '舊版',
          rightTitle: '新版',
          rows: [{ aspect: '速度', left: '普通', right: '快速' }],
        }}
      />,
    )

    expect(html).toContain('COMPARE')
    expect(html).toContain('data-column="舊版"')
    expect(html).toContain('data-column="新版"')
    expect(html).toContain('快速')
    expect(html).not.toContain('<img')
  })

  it('renders process steps as numbered cards', () => {
    const html = renderToStaticMarkup(
      <ConceptDiagramView
        diagram={{
          type: 'diagram',
          kind: 'process',
          titleZh: '閱讀步驟',
          steps: [
            { step: '略讀', detail: '抓主旨' },
            { step: '細讀', detail: '找細節' },
          ],
        }}
      />,
    )

    expect(html).toContain('PROCESS')
    expect(html).toContain('略讀')
    expect(html).toContain('抓主旨')
    expect(html).toContain('diagram-process-arrow')
    expect(html).not.toContain('<img')
  })

  it('renders stat bars with clamped width and label/value text', () => {
    const html = renderToStaticMarkup(
      <ConceptDiagramView
        diagram={{
          type: 'diagram',
          kind: 'stat',
          titleZh: '音訊線索比例',
          stats: [{ label: '方向延遲', value: '60%', barPercent: 60 }],
        }}
      />,
    )

    expect(html).toContain('DATA SNAPSHOT')
    expect(html).toContain('方向延遲')
    expect(html).toContain('60%')
    expect(html).toContain('width:60%')
    expect(html).not.toContain('<img')
  })
})

describe('QuestionRenderer sequence layout', () => {
  it('renders auto-resize textarea instead of single-line input for sequence items', () => {
    const html = renderToStaticMarkup(
      <QuestionRenderer
        index={0}
        question={{
          id: 'q-seq',
          prompt: '依序寫出文章重點',
          responseLayout: {
            type: 'sequence',
            items: [{ stepNumber: 1, label: '開頭', responseUnitId: 'q-seq-1', placeholder: '寫下開頭' }],
          },
        }}
        draftAnswers={{ 'q-seq-1': 'First, the team tested sound.' }}
        onAnswerChange={vi.fn()}
      />,
    )

    expect(html).toContain('<textarea')
    expect(html).toContain('response-grid-input')
    expect(html).toContain('First, the team tested sound.')
    expect(html).not.toContain('<input')
  })
})

describe('ChapterQuickNav button label', () => {
  it('uses clear directory label instead of vertical ellipsis next to 章節', () => {
    expect(CHAPTER_NAV_LABEL).toBe('☰ 目錄')
    expect(CHAPTER_NAV_LABEL).not.toContain('⋮')
  })
})
