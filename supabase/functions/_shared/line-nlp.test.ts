import { describe, expect, it } from 'vitest'
import { classifyLineIntent, normalizeLineText } from './line-nlp'
import {
  buildAccountBindingFlexMessage,
  buildAiMisuseFlexMessage,
  buildAiTrustFlexMessage,
  buildAnswerSecurityFlexMessage,
  buildBillingFlexMessage,
  buildBotIdentityFlexMessage,
  buildCancelRefundFlexMessage,
  buildCapacityWaitlistFlexMessage,
  buildCheckupFlexMessage,
  buildComparisonFlexMessage,
  buildContentOverviewFlexMessage,
  buildDefaultQuickReply,
  buildDeliveryTimingFlexMessage,
  buildDifficultyAdjustFlexMessage,
  buildExamSprintShortcutFlexMessage,
  buildFaqFlexMessage,
  buildGradeCurriculumFlexMessage,
  buildGreetingFlexMessage,
  buildGuideFlexMessage,
  buildHumanHandoffFlexMessage,
  buildListeningSpeakingFlexMessage,
  buildMaterialsShortcutFlexMessage,
  buildMenuFlexMessage,
  buildMonthlyPlanFlexMessage,
  buildParentQuickReply,
  buildParentSupportFlexMessage,
  buildPersonalizationFlexMessage,
  buildPlanTermFlexMessage,
  buildPrintVsOnlineFlexMessage,
  buildSampleFlexMessage,
  buildSmartFallbackFlexMessage,
  buildStudyDeskHelpFlexMessage,
  buildUnboundWelcomeFlexMessage,
  buildValuePriceFlexMessage,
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
    ['綁定孩子LINE', 'study_desk'],
    ['綁定小孩LINE', 'study_desk'],
    ['換綁孩子LINE', 'study_desk'],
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
    ['家長怎麼看進度', 'learning_progress'],
    ['孩子有沒有做我看得到嗎', 'learning_progress'],
    ['孩子交卷會通知嗎', 'learning_progress'],
    ['為什麼那麼便宜', 'value_price'],
    ['怎麼這麼便宜啊', 'value_price'],
    ['會不會很陽春', 'value_price'],
    ['有什麼內容', 'content_overview'],
    ['一份教材有什麼', 'content_overview'],
    ['有文法嗎', 'content_overview'],
    ['一個月有什麼', 'monthly_plan'],
    ['一個月有幾份', 'monthly_plan'],
    ['一週幾份', 'monthly_plan'],
    ['怎麼申請下一份', 'monthly_plan'],
    ['一個月多少錢', 'billing'],
    ['教材好了嗎', 'delivery_timing'],
    ['第一份多久拿到', 'delivery_timing'],
    ['是AI做的嗎', 'ai_trust'],
    ['內容會不會錯', 'ai_trust'],
    ['怎麼個人化', 'personalization'],
    ['孩子沒興趣怎麼辦', 'personalization'],
    ['跟補習班差在哪', 'comparison'],
    ['有聽力嗎', 'listening_speaking'],
    ['可以練發音嗎', 'listening_speaking'],
    ['我英文不好可以陪嗎', 'parent_support'],
    ['還有名額嗎', 'capacity_waitlist'],
    ['你是AI嗎', 'bot_identity'],
    ['是機器人嗎', 'bot_identity'],
    ['你是真人嗎', 'bot_identity'],
    ['可以寄紙本嗎', 'print_vs_online'],
    ['為什麼是三期', 'plan_term'],
    ['可以只買一個月嗎', 'plan_term'],
    ['一定要三期嗎', 'plan_term'],
    ['孩子用ai作答怎麼辦', 'ai_misuse'],
    ['孩子會不會用AI寫答案', 'ai_misuse'],
    ['他開始作答了嗎', 'learning_progress'],
    ['孩子寫到哪了', 'learning_progress'],
    ['交卷了嗎', 'learning_progress'],
    ['費用包含什麼', 'value_price'],
  ]

  it.each(cases)('classifies "%s" -> %s', (input, expected) => {
    const result = classifyLineIntent(input)
    expect(result.intent).toBe(expected)
  })

  it('classifies every quick reply and FAQ hub message button to a non-fallback intent', () => {
    const cards = [
      buildDefaultQuickReply(),
      buildParentQuickReply(),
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
      buildValuePriceFlexMessage(),
      buildContentOverviewFlexMessage(),
      buildMonthlyPlanFlexMessage(),
      buildDeliveryTimingFlexMessage(),
      buildAiTrustFlexMessage(),
      buildPersonalizationFlexMessage(),
      buildComparisonFlexMessage(),
      buildListeningSpeakingFlexMessage(),
      buildParentSupportFlexMessage(),
      buildCapacityWaitlistFlexMessage(),
      buildPlanTermFlexMessage(),
      buildAiMisuseFlexMessage(),
      buildBotIdentityFlexMessage({}),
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

  it('routes every FAQ carousel button text to its exact intended intent', () => {
    const expectedFaqMap: Array<[string, string]> = [
      ['孩子怎麼寫？', 'study_desk'],
      ['會不會偷看答案？', 'answer_security'],
      ['沒印表機怎麼辦？', 'print_vs_online'],
      ['兩個小孩怎麼用？', 'account_binding'],
      ['我英文不好可以陪嗎', 'parent_support'],
      ['怎麼退費', 'cancel_refund'],
      ['一份教材有什麼', 'content_overview'],
      ['一個月有什麼', 'monthly_plan'],
      ['為什麼是三期', 'plan_term'],
      ['費用包含什麼', 'value_price'],
      ['怎麼個人化', 'personalization'],
      ['有聽力嗎', 'listening_speaking'],
    ]
    for (const [text, expectedIntent] of expectedFaqMap) {
      expect(classifyLineIntent(text).intent).toBe(expectedIntent)
    }
  })

  it('keeps outdated copy out of FAQ and default quick reply buttons', () => {
    const faqTexts = collectMessageActions(buildFaqFlexMessage())
    const defaultQuickTexts = collectMessageActions(buildDefaultQuickReply())

    for (const text of [...faqTexts, ...defaultQuickTexts]) {
      expect(text).not.toContain('為什麼這麼便宜')
    }
    for (const text of faqTexts) {
      expect(text).not.toContain('AI')
    }
  })
})
