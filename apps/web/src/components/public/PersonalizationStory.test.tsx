import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PersonalizationStory } from './PersonalizationStory'

describe('PersonalizationStory signature component', () => {
  it('renders complete personalization narrative and paper artifact in static markup', () => {
    const html = renderToStaticMarkup(<PersonalizationStory />)

    expect(html).toContain('personalization-story-track')
    expect(html).toContain('data-active-stage="0"')
    expect(html).toContain('story-mobile-caption')
    expect(html).toContain('合成示例')
    expect(html).not.toContain('story-lede')
    expect(html).toContain('How Does a Game Place Sound Around You?')
    expect(html).toContain('Student PDF')
    expect(html).toContain('PARENT ANSWER PDF')
    expect(html).toContain('從文章辨認 on 和 behind')
    expect(html).toContain('story-stages-nav')
    expect(html).toContain('aria-label="個人化教材生成四個步驟"')
    expect(html).toContain('story-stages-list')
    expect(html).toContain('aria-current="step"')
    expect(html).toContain('student-sheet')
    expect(html).toContain('parent-sheet')
    expect(html).not.toContain('role="tablist"')
  })

  it('renders all four distinct stages with descriptive copy and numbering', () => {
    const html = renderToStaticMarkup(<PersonalizationStory />)

    expect(html).toContain('01')
    expect(html).toContain('上週卡在哪裡？')
    expect(html).toContain('02')
    expect(html).toContain('找出混淆的線索')
    expect(html).toContain('03')
    expect(html).toContain('把方位放回遊戲裡')
    expect(html).toContain('04')
    expect(html).toContain('換個場景，再看一次')
  })

  it('keeps publication weekly without claiming a fixed weekday', () => {
    const html = renderToStaticMarkup(<PersonalizationStory />)

    expect(html).toContain('線上讀與答 · 空白可列印')
    expect(html).not.toMatch(/週[一二三四五六日]出刊/)
    expect(html).not.toMatch(/星期[一二三四五六日]出刊/)
  })
})
