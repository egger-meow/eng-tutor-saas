import { describe, expect, it } from 'vitest'
import { readingHeadingZh } from './reading-headings'

const library = import.meta.glob<{
  canonicalSource: { studentLesson: { reading: { title: string; blocks: { type: string; text: string }[] } } }
}>('../../../../content/golden-week1/*.json', { eager: true })

describe('reading headings', () => {
  it('covers every Week 1 title and subheading without guessing for unknown texts', () => {
    expect(Object.keys(library).length).toBeGreaterThan(0)
    for (const packet of Object.values(library)) {
      const { title, blocks } = packet.canonicalSource.studentLesson.reading
      for (const text of [title, ...blocks.filter(b => b.type === 'subheading').map(b => b.text)]) {
        expect(readingHeadingZh(text), text).toMatch(/[一-鿿]/u)
      }
    }
    expect(readingHeadingZh('A different article')).toBeUndefined()
  })
})
