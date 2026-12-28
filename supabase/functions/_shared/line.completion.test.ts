import { describe, expect, it } from 'vitest'
import {
  buildCompletionReportFlexMessage,
  buildHomeworkCompletedHookFlexMessage,
  resolveLineTextReply,
} from './line'

describe('LINE completion report & exam sprint shortcut', () => {
  it.each([[0, 10, 0], [1, 4, 0], [0, 0, 3], [0, 0, 0]])('does not equate zero mistakes with mastery (%i, %i, %i)', (objectiveCorrect, unanswered, openReview) => {
    const report = buildCompletionReportFlexMessage({
      childName: '測試', objectiveCorrect, objectiveIncorrect: 0, unanswered, openReview,
      siteUrl: 'https://example.invalid', isFreeWeek1UnlockMode: true,
    })
    expect(JSON.stringify(report)).not.toMatch(/掌握得很穩|都答對|增加閱讀推論/)
    expect(report.altText).toContain(`未作答 ${unanswered} 題`)
  })

  it('builds completion report Flex card with real counts and optional conversation starter', () => {
    const message = buildCompletionReportFlexMessage({
      childName: '小明',
      materialTitle: '為什麼 F1 換輪胎只需要幾秒？',
      objectiveCorrect: 5,
      objectiveIncorrect: 1,
      unanswered: 0,
      openReview: 2,
      learningFocus: '間接問句',
      parentConversationStarterZh: '欸，聽說 F1 換四個輪胎只需要幾秒，他們到底怎麼辦到的？',
      siteUrl: 'https://paperbond.jjmowlab.com',
    })

    const raw = JSON.stringify(message)
    expect(message.type).toBe('flex')
    expect(raw).toContain('小明 已交卷《為什麼 F1 換輪胎只需要幾秒？》')
    expect(raw).toContain('5 / 6')
    expect(raw).toContain('待複習 1 題')
    expect(raw).toContain('未作答 0 題')
    expect(raw).toContain('2 題')
    expect(raw).toContain('今天可以跟孩子聊聊')
    expect(raw).toContain('F1 換四個輪胎')
    expect(raw).not.toContain('openExternalBrowser=1')
  })

  it('routes 快段考了 keyword to exam sprint shortcut card', () => {
    const message = resolveLineTextReply({
      text: '快段考了',
      siteUrl: 'https://paperbond.jjmowlab.com',
    })
    const raw = JSON.stringify(message)
    expect(raw).toContain('段考衝刺模式')
    expect(raw).toContain('14 天內')
    expect(raw).not.toContain('openExternalBrowser=1')
  })

  it('includes study_desk subtitle, difficulty feel, updated CTA, and flagged warning in completion report', () => {
    const message = buildCompletionReportFlexMessage({
      childName: '小明',
      materialTitle: 'Week 2',
      objectiveCorrect: 4,
      objectiveIncorrect: 0,
      unanswered: 0,
      openReview: 2,
      submittedVia: 'study_desk',
      flaggedCount: 2,
      difficultyFeel: 'just_right',
      siteUrl: 'https://paperbond.jjmowlab.com',
    })
    const raw = JSON.stringify(message)
    expect(raw).toContain('書桌交卷')
    expect(raw).toContain('有 2 題可一起確認作答內容')
    expect(raw).toContain('難度剛剛好')
    expect(raw).toContain('查看學習成果')
    expect(raw).not.toContain('查看詳細結果與回饋')
  })

  it('routes 孩子怎麼用 keyword to Study Desk help Flex card', () => {
    const message = resolveLineTextReply({
      text: '孩子怎麼用',
      siteUrl: 'https://paperbond.jjmowlab.com',
    })
    const raw = JSON.stringify(message)
    expect(raw).toContain('綁定孩子自己的 LINE')
    expect(raw).toContain('立即產生孩子綁定碼')
    expect(raw).toContain('/guide#study-desk')
    expect(raw).not.toContain('openExternalBrowser=1')
    expect(raw).toContain('孩子怎麼用')
  })

  it('uses calm teacher-like framing without lock hype for Week 1 Day 0 and Day 1 LINE cards', () => {
    const day0 = buildCompletionReportFlexMessage({
      childId: 'child-1',
      materialId: 'mat-1',
      childName: '小宇',
      materialTitle: 'The Last Shot',
      objectiveCorrect: 3,
      objectiveIncorrect: 1,
      unanswered: 0,
      openReview: 0,
      isFreeWeek1UnlockMode: true,
      reviewFocus: '角色的心情', parentConversationStarterZh: '這次線上作答 4 題。哪句話看得出他緊張？',
      siteUrl: 'https://paperbond.jjmowlab.com',
    })
    const day0Raw = JSON.stringify(day0)
    expect(day0Raw).toContain('角色的心情')
    expect(day0Raw).toContain('哪句話看得出他緊張？')
    expect(day0Raw).not.toContain('這次線上作答')
    expect(day0Raw).not.toContain('下一次建議多練一次')
    expect(day0Raw).toContain('查看作答結果與解析')
    expect(day0Raw).toContain('了解第 2 份續讀方案')
    expect(day0Raw).not.toContain('🔒')
    expect(day0Raw).not.toContain('🔓')

    const day1 = buildHomeworkCompletedHookFlexMessage({
      childId: 'child-1',
      materialId: 'mat-1',
      childName: '小宇',
      materialTitle: 'The Last Shot',
      hwCorrect: 2,
      hwTotal: 2,
      isFreeWeek1UnlockMode: true,
      siteUrl: 'https://paperbond.jjmowlab.com',
    })
    const day1Raw = JSON.stringify(day1)
    expect(day1Raw).toContain('小宇 完成隔天複習囉！')
    expect(day1Raw).toContain('了解第 2 份續讀方案')
    expect(day1Raw).not.toContain('3 分鐘')
    expect(day1Raw).not.toContain('🔥')
    expect(day1Raw).not.toContain('🔓')
  })
})
