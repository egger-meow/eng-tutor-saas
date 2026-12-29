import { describe, expect, it } from 'vitest'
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
  buildChildBindCancelledFlexMessage,
  buildChildBindErrorFlexMessage,
  buildChildBindFormatHintFlexMessage,
  buildChildBindPromptFlexMessage,
  buildChildBindSuccessFlexMessage,
  buildChildModeDeskFlexMessage,
  buildChildModeGreetingFlexMessage,
  buildChildModeGuideFlexMessage,
  buildChildWelcomeBackFlexMessage,
  buildComparisonFlexMessage,
  buildCompletionReportFlexMessage,
  buildContentOverviewFlexMessage,
  buildDeliveryTimingFlexMessage,
  buildDifficultyAdjustFlexMessage,
  buildExamSprintShortcutFlexMessage,
  buildFaqFlexMessage,
  buildGradeCurriculumFlexMessage,
  buildGreetingFlexMessage,
  buildGuideFlexMessage,
  buildHumanHandoffFlexMessage,
  buildLearningProgressFlexMessage,
  buildListeningSpeakingFlexMessage,
  buildMaterialReadyFlexMessage,
  buildMaterialsShortcutFlexMessage,
  buildMenuFlexMessage,
  buildMonthlyPlanFlexMessage,
  buildParentChildBindCodeFlexMessage,
  buildParentChildBoundNoticeFlexMessage,
  buildParentChooseChildBindFlexMessage,
  buildParentNoChildBindFlexMessage,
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

function walkObjects(node: unknown, visitor: (obj: Record<string, unknown>) => void) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) walkObjects(item, visitor)
    return
  }
  const obj = node as Record<string, unknown>
  visitor(obj)
  for (const val of Object.values(obj)) {
    walkObjects(val, visitor)
  }
}

describe('LINE Flex layout & contract invariants', () => {
  const allMessages: Array<[string, Record<string, unknown>]> = [
    ['welcome', buildWelcomeFlexMessage()],
    ['unboundWelcome', buildUnboundWelcomeFlexMessage()],
    ['menu', buildMenuFlexMessage({ displayName: '小華媽媽' })],
    ['materialsLinked', buildMaterialsShortcutFlexMessage({ isLinked: true, displayName: '小華媽媽' })],
    ['materialsLinkedWithChildren', buildMaterialsShortcutFlexMessage({
      isLinked: true,
      displayName: '小華媽媽',
      childrenSummary: [
        { name: '小明', bound: true, isFriend: true, latestWeek: 3, latestTitle: 'Airplanes' },
        { name: '小華', bound: false, latestWeek: 1, latestTitle: 'F1 Pit Stops' },
      ],
    })],
    ['materialsUnlinked', buildMaterialsShortcutFlexMessage({ isLinked: false })],
    ['guide', buildGuideFlexMessage()],
    ['sample', buildSampleFlexMessage()],
    ['billing', buildBillingFlexMessage()],
    ['faq', buildFaqFlexMessage()],
    ['learningProgress', buildLearningProgressFlexMessage(undefined, true)],
    ['examSprint', buildExamSprintShortcutFlexMessage({})],
    ['checkup', buildCheckupFlexMessage()],
    ['studyDeskHelp', buildStudyDeskHelpFlexMessage()],
    ['answerSecurity', buildAnswerSecurityFlexMessage()],
    ['printVsOnline', buildPrintVsOnlineFlexMessage()],
    ['gradeCurriculum', buildGradeCurriculumFlexMessage()],
    ['difficultyAdjust', buildDifficultyAdjustFlexMessage()],
    ['cancelRefund', buildCancelRefundFlexMessage()],
    ['accountBinding', buildAccountBindingFlexMessage()],
    ['greeting', buildGreetingFlexMessage({ kind: 'greeting', displayName: '王媽媽' })],
    ['thanks', buildGreetingFlexMessage({ kind: 'thanks' })],
    ['humanHandoff', buildHumanHandoffFlexMessage()],
    ['smartFallback', buildSmartFallbackFlexMessage({ runnerUp: 'billing' })],
    ['valuePrice', buildValuePriceFlexMessage()],
    ['contentOverview', buildContentOverviewFlexMessage()],
    ['monthlyPlan', buildMonthlyPlanFlexMessage()],
    ['deliveryTiming', buildDeliveryTimingFlexMessage()],
    ['aiTrust', buildAiTrustFlexMessage()],
    ['personalization', buildPersonalizationFlexMessage()],
    ['comparison', buildComparisonFlexMessage()],
    ['listeningSpeaking', buildListeningSpeakingFlexMessage()],
    ['parentSupport', buildParentSupportFlexMessage()],
    ['capacityWaitlist', buildCapacityWaitlistFlexMessage()],
    ['planTerm', buildPlanTermFlexMessage()],
    ['aiMisuse', buildAiMisuseFlexMessage()],
    ['botIdentity', buildBotIdentityFlexMessage({ displayName: '王媽媽' })],
    ['childBindPrompt', buildChildBindPromptFlexMessage()],
    ['childBindFormatHint', buildChildBindFormatHintFlexMessage()],
    ['childBindCancelled', buildChildBindCancelledFlexMessage()],
    ['childBindSuccess', buildChildBindSuccessFlexMessage({ childName: '小明', studyUrl: 'https://paperbond.jjmowlab.com/study/m1?t=abc', latestMaterialTitle: 'Basketball Finals' })],
    ['childBindErrorConflict', buildChildBindErrorFlexMessage('parent_conflict')],
    ['childBindErrorInvalid', buildChildBindErrorFlexMessage('invalid_code')],
    ['childBindErrorLocked', buildChildBindErrorFlexMessage('locked')],
    ['childBindErrorInactive', buildChildBindErrorFlexMessage('inactive')],
    ['parentChildBindCode', buildParentChildBindCodeFlexMessage({ childName: '小明', code: '482916', lineShareUrl: 'https://line.me/R/msg/text/?test' })],
    ['parentChildBindCodeRebind', buildParentChildBindCodeFlexMessage({ childName: '小明', code: '482916', lineShareUrl: 'https://line.me/R/msg/text/?test', alreadyBoundLabel: 'Ming', alreadyBoundIsFriend: true })],
    ['parentChooseChildBind', buildParentChooseChildBindFlexMessage({ children: [{ id: 'c1', name: '小明', bound: true }, { id: 'c2', name: '小華', bound: false }] })],
    ['parentNoChildBind', buildParentNoChildBindFlexMessage()],
    ['parentChildBoundNotice', buildParentChildBoundNoticeFlexMessage({ childName: '小明', childLineDisplayName: 'Ming' })],
    ['childModeDesk', buildChildModeDeskFlexMessage({ childName: '小明', studyUrl: 'https://paperbond.jjmowlab.com/study/m1?t=abc', latestMaterialTitle: 'Basketball Finals', weekNumber: 3, progressLabel: '作答中 · 已寫 4 / 10 題', ctaLabel: '繼續寫這週教材' })],
    ['childModeGuide', buildChildModeGuideFlexMessage({ childName: '小明', studyUrl: 'https://paperbond.jjmowlab.com/study/m1?t=abc' })],
    ['childModeGreeting', buildChildModeGreetingFlexMessage({ childName: '小明', studyUrl: 'https://paperbond.jjmowlab.com/study/m1?t=abc', latestMaterialTitle: 'Basketball Finals', weekNumber: 3, progressLabel: '尚未開始' })],
    ['childWelcomeBack', buildChildWelcomeBackFlexMessage({ childName: '小明', studyUrl: 'https://paperbond.jjmowlab.com/study?t=abc' })],
    ['materialReady', buildMaterialReadyFlexMessage({ link: 'https://paperbond.jjmowlab.com/materials/1', childName: '小明' })],
    [
      'completionReport',
      buildCompletionReportFlexMessage({
        materialId: 'm1',
        childName: '小明',
        materialTitle: 'Week 1',
        objectiveCorrect: 5,
        objectiveIncorrect: 1,
        unanswered: 0,
        openReview: 2,
        submittedVia: 'study_desk',
        flaggedCount: 1,
        learningFocus: '間接問句',
        parentConversationStarterZh: '今天聊什麼？',
      }),
    ],
  ]

  it('offers a FAQ topic about progress and sends linked parents to their current material', () => {
    expect(JSON.stringify(buildFaqFlexMessage())).toContain('家長怎麼看進度')
    const linked = JSON.stringify(buildLearningProgressFlexMessage(undefined, true))
    expect(linked).toContain('存好草稿就能查進度')
    expect(linked).toContain('客觀題答對、答錯與未作答題數')
    expect(linked).toContain('"text":"本週教材"')
    expect(JSON.stringify(buildLearningProgressFlexMessage())).not.toContain('"text":"本週教材"')
  })

  it.each(allMessages)('%s satisfies LINE Flex structure, warm paper bg, no centered horizontal box, valid URIs and labels', (_name, msg) => {
    expect(msg.type).toBe('flex')
    expect(typeof msg.altText).toBe('string')
    expect((msg.altText as string).length).toBeGreaterThan(0)
    expect((msg.altText as string).length).toBeLessThanOrEqual(400)

    const contents = msg.contents as Record<string, unknown>
    const bubbles =
      contents.type === 'carousel'
        ? (contents.contents as Array<Record<string, unknown>>)
        : [contents]

    expect(bubbles.length).toBeGreaterThan(0)
    for (const bubble of bubbles) {
      expect(bubble.type).toBe('bubble')
      const header = bubble.header as Record<string, unknown>
      expect(header, 'Every LINE Flex bubble must have a consistent brand header').toBeDefined()
      const headerAction = header.action as { type?: string; uri?: string } | undefined
      expect(headerAction?.type).toBe('uri')
      expect(headerAction?.uri).toMatch(/^https:\/\//)
      expect(headerAction?.uri).not.toContain('openExternalBrowser=1')

      const body = bubble.body as Record<string, unknown>
      expect(body.backgroundColor).toBe('#fffdf7')
      if (bubble.footer) {
        expect((bubble.footer as Record<string, unknown>).backgroundColor).toBe('#fffdf7')
      }
    }

    if (msg.quickReply) {
      const items = (msg.quickReply as { items: Array<{ action: { label: string } }> }).items
      expect(items.length).toBeLessThanOrEqual(13)
      for (const item of items) {
        expect(Array.from(item.action.label).length).toBeLessThanOrEqual(20)
      }
    }

    walkObjects(msg, (obj) => {
      if (obj.type === 'box' && obj.layout === 'horizontal') {
        expect(obj.alignItems).not.toBe('center')
      }
      if (obj.type === 'uri' && typeof obj.uri === 'string') {
        if (!obj.uri.startsWith('mailto:')) {
          expect(obj.uri).toMatch(/^https:\/\//)
          expect(obj.uri).not.toContain('openExternalBrowser=1')
        }
      }
      if (obj.type === 'button') {
        const action = obj.action as { label?: string } | undefined
        if (action?.label) {
          expect(Array.from(action.label).length).toBeLessThanOrEqual(20)
        }
      }
    })
  })

  it('StudyDeskHelp matches real web UI labels without confusing arrow path', () => {
    const raw = JSON.stringify(buildStudyDeskHelpFlexMessage())
    expect(raw).toContain('孩子 LINE 綁定與書桌設定')
    expect(raw).toContain('立即產生孩子綁定碼')
    expect(raw).toContain('在這台裝置開始寫')
    expect(raw).not.toContain('→ 孩子專屬書桌')
    expect(raw).not.toContain('傳給孩子自己寫')
  })

  it('distinguishes online advice from paper completion and grading', () => {
    const answers = JSON.stringify(buildAnswerSecurityFlexMessage())
    expect(answers).toContain('Reviewer')
    expect(answers).toContain('最多挑 3 題')
    expect(answers).toContain('不影響分數')
    const paper = JSON.stringify(buildPrintVsOnlineFlexMessage())
    expect(paper).toContain('在這台裝置開始寫')
    expect(paper).toContain('記錄紙本完成')
    expect(paper).toContain('手寫答案無法自動匯入或分析')
  })

  it('FAQ carousel has 2 bubbles and 13 message buttons total', () => {
    const faq = buildFaqFlexMessage()
    const contents = faq.contents as { type: string; contents: Array<Record<string, unknown>> }
    expect(contents.type).toBe('carousel')
    expect(contents.contents).toHaveLength(2)

    let messageBtnCount = 0
    walkObjects(faq.contents, (obj) => {
      if (obj.type === 'button') {
        const action = obj.action as { type?: string } | undefined
        if (action?.type === 'message') messageBtnCount += 1
      }
    })
    expect(messageBtnCount).toBe(13)
  })

  it('PlanTerm explains the Taiwan consumer regulation reason', () => {
    const raw = JSON.stringify(buildPlanTermFlexMessage())
    expect(raw).toContain('消費者保護規範')
    expect(raw).toContain('自動續約扣款')
    expect(raw).toContain('不用擔心忘記取消')
  })
})
