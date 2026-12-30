import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HeroLivePreviewCard, STUDENT_PERSONAS } from './HeroLivePreviewCard'

describe('HeroLivePreviewCard', () => {
  it('identifies the excerpt as synthetic and connects the focus word to last week', () => {
    const html = renderToStaticMarkup(<HeroLivePreviewCard />)
    expect(html).toContain('公開合成教材節選')
    expect(html).toContain('國一・小宇的讀本')
    expect(html).toContain('The Last Shot')
    expect(html).toContain('<mark>hesitate</mark>')
    expect(html).toContain('上週小宇忘了 hesitate')
    expect(html).toContain('朗讀')
    expect(html).toContain('href="/sample?story=last-shot"')
  })

  it('offers one illustrated reading per grade with one selected at a time', () => {
    const html = renderToStaticMarkup(<HeroLivePreviewCard />)
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(STUDENT_PERSONAS.map(p => p.grade)).toEqual(['國一', '國二', '國三'])
    for (const persona of STUDENT_PERSONAS) {
      expect(html).toContain(persona.grade + '・' + persona.topic)
      expect(html).toContain(persona.skill)
      expect(persona.note).toContain(persona.childName)
      expect(persona.focus).toBeTruthy()
      expect(persona.illustration).toBeTruthy()
    }
  })

  it('includes dual student/parent view tabs and a native reading hint disclosure', () => {
    const html = renderToStaticMarkup(<HeroLivePreviewCard />)
    expect(html).toContain('role="tablist"')
    expect(html).toContain('aria-label="切換範例視角"')
    expect(html).toContain('學生教材')
    expect(html).toContain('家長視角')
    expect(html).toContain('aria-selected="true"')
    expect(html).toContain('class="preview-hint"')
    expect(html).toContain('hesitate 是什麼意思？打開閱讀提示')
  })
})
