import { describe, expect, it } from 'vitest'
import { classifyLineIntent, normalizeLineText } from './line-nlp'
import {
  buildAccountBindingFlexMessage,
  buildAnswerSecurityFlexMessage,
  buildBillingFlexMessage,
  buildCancelRefundFlexMessage,
  buildCheckupFlexMessage,
  buildDefaultQuickReply,
  buildDifficultyAdjustFlexMessage,
  buildExamSprintShortcutFlexMessage,
  buildFaqFlexMessage,
  buildGradeCurriculumFlexMessage,
  buildGreetingFlexMessage,
  buildGuideFlexMessage,
  buildHumanHandoffFlexMessage,
  buildMaterialsShortcutFlexMessage,
  buildMenuFlexMessage,
  buildPrintVsOnlineFlexMessage,
  buildSampleFlexMessage,
  buildSmartFallbackFlexMessage,
  buildStudyDeskHelpFlexMessage,
  buildUnboundWelcomeFlexMessage,
  buildWelcomeFlexMessage,
} from './line'

function collectMessageActions(node: unknown, texts: string[] = []): string[] {
  if (!node || typeof node !== 'object') return texts
  if (Array.isArray(node)) {
    for (const item of node) collectMessageActions(item, texts)
    return texts
  }
  const record = node as Record<string, unknown>
  if (record.type === 'message' && typeof record.text === 'string') {
    texts.push(record.text)
  }
  for (const val of Object.values(record)) {
    collectMessageActions(val, texts)
  }
  return texts
}

describe('normalizeLineText', () => {
  it('normalizes full-width characters, simplified Chinese, and punctuation', () => {
    expect(normalizeLineText('怎麼下載 ＰＤＦ！？')).toBe('怎麼下載 pdf')
    expect(normalizeLineText('怎么打印啊？？')).toBe('怎麼列印啊')
    expect(normalizeLineText('  小孩没手机怎么写  ')).toBe('小孩沒手機怎麼寫')
  })
})

describe('classifyLineIntent', () => {
  const cases: Array<[string, string]> = [
    ['孩子快段考了', 'exam_sprint'],
    ['孩子國二康軒版適合嗎', 'grade_curriculum'],
    ['小六可以寫嗎？', 'grade_curriculum'],
    ['孩子覺得太難了', 'difficulty_adjust'],
    ['太簡單怎麼辦', 'difficulty_adjust'],
    ['兩個小孩可以一起用嗎', 'account_binding'],
    ['二寶怎麼加', 'account_binding'],
    ['沒收到通知', 'account_binding'],
    ['孩子會不會偷看答案', 'answer_security'],
    ['解答在哪裡', 'answer_security'],
    ['小孩沒手機怎麼寫', 'study_desk'],
    ['孩子怎麼用', 'study_desk'],
    ['怎麼傳給孩子自己寫', 'study_desk'],
    ['沒印表機怎麼辦', 'print_vs_online'],
    ['可以印出來寫嗎', 'print_vs_online'],
    ['怎麼下載 pdf', 'print_vs_online'],
    ['怎么打印', 'print_vs_online'],
    ['不想續訂怎麼取消', 'cancel_refund'],
    ['會自動扣款嗎', 'cancel_refund'],
    ['怎麼退費', 'cancel_refund'],
    ['費用怎麼算', 'billing'],
    ['多少錢', 'billing'],
    ['年繳跟月繳差多少', 'billing'],
    ['本週教材', 'materials'],
    ['我的教材在哪', 'materials'],
    ['謝謝你', 'thanks'],
    ['了解 謝謝', 'thanks'],
    ['哈囉', 'greeting'],
    ['你好', 'greeting'],
    ['你好 想問費用多少', 'billing'],
    ['請問有真人客服嗎', 'human_handoff'],
    ['網頁打不開', 'human_handoff'],
    ['不是這個啦', 'human_handoff'],
    ['先看小幫手選單', 'wake'],
    ['asdf', 'fallback'],
    ['今天天氣如何', 'fallback'],
    ['到底怎麼列印', 'print_vs_online'],
    ['免費試看', 'sample'],
    ['3分鐘測程度', 'checkup'],
    ['怎麼用', 'guide'],
    ['常見問題', 'faq'],
  ]

  it.each(cases)('classifies "%s" -> %s', (input, expected) => {
    const result = classifyLineIntent(input)
    expect(result.intent).toBe(expected)
  })

  it('classifies every quick reply and FAQ hub message button to a non-fallback intent', () => {
    const cards = [
      buildDefaultQuickReply(),
      buildWelcomeFlexMessage(),
      buildUnboundWelcomeFlexMessage(),
      buildMenuFlexMessage({}),
      buildMaterialsShortcutFlexMessage({}),
      buildGuideFlexMessage(),
      buildSampleFlexMessage(),
      buildBillingFlexMessage(),
      buildFaqFlexMessage(),
      buildExamSprintShortcutFlexMessage({}),
      buildCheckupFlexMessage(),
      buildStudyDeskHelpFlexMessage(),
      buildAnswerSecurityFlexMessage(),
      buildPrintVsOnlineFlexMessage(),
      buildGradeCurriculumFlexMessage(),
      buildDifficultyAdjustFlexMessage(),
      buildCancelRefundFlexMessage(),
      buildAccountBindingFlexMessage(),
      buildGreetingFlexMessage({ kind: 'greeting' }),
      buildHumanHandoffFlexMessage(),
      buildSmartFallbackFlexMessage({}),
    ]

    const allTexts = new Set<string>()
    for (const card of cards) {
      for (const t of collectMessageActions(card)) {
        allTexts.add(t)
      }
    }

    expect(allTexts.size).toBeGreaterThan(10)
    for (const text of allTexts) {
      const res = classifyLineIntent(text)
      expect(res.intent, `Quick reply / button text "${text}" fell back`).not.toBe('fallback')
    }
  })
})
