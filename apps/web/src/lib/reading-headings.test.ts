import { describe, expect, it } from 'vitest'
import { readingHeading } from './reading-headings'

const library = import.meta.glob<{
  canonicalSource: { studentLesson: { reading: { title: string; blocks: { type: string; text: string }[] } } }
}>('../../../../content/golden-week1/*.json', { eager: true })

describe('reading headings', () => {
  it('separates authored titles from narration and preserves legacy punctuation', () => {
    expect(readingHeading('New angle ｜ 新的角度')).toEqual({ en: 'New angle', zh: '新的角度' })
    expect(readingHeading('A｜B').en).toBe('A｜B')
    expect(readingHeading('The Clock with No Hands｜無指針時鐘').zh).toBe('無指針時鐘')
  })

  it('covers every Week 1 title and subheading without guessing for unknown texts', () => {
    expect(Object.keys(library).length).toBeGreaterThan(0)
    for (const packet of Object.values(library)) {
      const { title, blocks } = packet.canonicalSource.studentLesson.reading
      for (const text of [title, ...blocks.filter(b => b.type === 'subheading').map(b => b.text)]) {
        expect(readingHeading(text).zh, text).toMatch(/[一-鿿]/u)
      }
    }
    expect(readingHeading('A different article').zh).toBeUndefined()
  })
})
