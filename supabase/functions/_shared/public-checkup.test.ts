import { describe, expect, it } from 'vitest'
import { CANONICAL_ITEMS, CANONICAL_PASSAGES } from '../../../packages/assessment/src/bank/index'
import {
  CHECKUP_ITEM_COUNT,
  assembleCheckupItems,
  gradeCheckupSubmission,
  sanitizeCheckupItem,
  type CheckupGradeStage,
  type RawCheckupItem,
  type RawCheckupPassage,
} from './public-checkup'
import { resolveLineTextReply } from './line'

function seededRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

const realItems = CANONICAL_ITEMS as unknown as RawCheckupItem[]
const realPassages = CANONICAL_PASSAGES as unknown as RawCheckupPassage[]

describe('public-checkup engine (real canonical bank)', () => {
  const stages: CheckupGradeStage[] = ['incoming_grade_7', 'grade_7', 'grade_8', 'grade_9']

  it.each(stages)('assembles 8 balanced single-choice items for %s with shared reading passage', (stage) => {
    const assembled = assembleCheckupItems(realItems, realPassages, stage, seededRng(42))
    expect(assembled.items).toHaveLength(CHECKUP_ITEM_COUNT)

    const vocab = assembled.items.filter((i) => i.domain === 'vocabulary')
    const grammar = assembled.items.filter((i) => i.domain === 'grammar')
    const reading = assembled.items.filter((i) => i.domain === 'reading')

    expect(vocab).toHaveLength(2)
    expect(grammar).toHaveLength(3)
    expect(reading).toHaveLength(3)

    expect(new Set(assembled.items.map((i) => i.id)).size).toBe(CHECKUP_ITEM_COUNT)
    expect(assembled.passage).not.toBeNull()
    for (const r of reading) {
      expect(r.passageId).toBe(assembled.passage?.id)
    }

    expect(new Set(vocab.map((i) => i.skill)).size).toBe(2)
    expect(new Set(grammar.map((i) => i.skill)).size).toBe(3)
  })

  it('never leaks correctChoice or answer keys in sanitized items', () => {
    const assembled = assembleCheckupItems(realItems, realPassages, 'grade_8', seededRng(7))
    for (const item of assembled.items) {
      const sanitized = sanitizeCheckupItem(item, assembled.passage) as Record<string, unknown>
      expect(sanitized).not.toHaveProperty('correctChoice')
      expect(sanitized).not.toHaveProperty('correct_choice')
      expect(sanitized).not.toHaveProperty('acceptedAnswers')
      expect(sanitized).not.toHaveProperty('accepted_answers')
      expect(sanitized).not.toHaveProperty('analysisTags')
    }
  })

  it('grades real submissions including skipped items and produces valid suggestedProfilePatch', () => {
    const assembled = assembleCheckupItems(realItems, realPassages, 'grade_7', seededRng(99))
    const responses = assembled.items.map((item, idx) => {
      if (idx === 0) return { itemId: item.id, choiceId: null, skipped: true }
      if (idx < 5) return { itemId: item.id, choiceId: item.correctChoice ?? 'A', skipped: false }
      const wrongChoice = item.choices?.find((c) => c.id !== item.correctChoice)?.id ?? 'D'
      return { itemId: item.id, choiceId: wrongChoice, skipped: false }
    })

    const result = gradeCheckupSubmission(assembled.items, responses, 'grade_7')
    expect(result.totalItems).toBe(8)
    expect(result.correctCount).toBe(4)
    expect(result.skippedCount).toBe(1)
    expect(result.itemReviews).toHaveLength(8)
    expect(result.focusSkills.length).toBeGreaterThanOrEqual(1)
    expect(result.focusSkills.length).toBeLessThanOrEqual(2)
    expect(result.suggestedProfilePatch.grade).toBe(7)
    expect(result.suggestedProfilePatch.gradeStage).toBe('grade_7')
  })
})

describe('LINE webhook checkup keyword routing', () => {
  it('replies with the checkup Flex card for checkup keywords', () => {
    for (const kw of ['弱點體檢', '我想測程度', '診斷', 'checkup']) {
      const reply = resolveLineTextReply({ text: kw, siteUrl: 'https://paperbond.jjmowlab.com' })
      expect(reply.type).toBe('flex')
      expect(String(reply.altText)).toContain('3 分鐘')
      expect(JSON.stringify(reply)).toContain('https://paperbond.jjmowlab.com/checkup')
      expect(JSON.stringify(reply)).not.toContain('openExternalBrowser=1')
    }
  })
})
