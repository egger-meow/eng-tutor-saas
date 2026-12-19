import { describe, expect, it } from 'vitest'
import { buildCompletionReportFlexMessage, resolveLineTextReply } from './line'

describe('LINE completion report & exam sprint shortcut', () => {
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
    expect(raw).toContain('小明 完成了《為什麼 F1 換輪胎只需要幾秒？》')
    expect(raw).toContain('5 題')
    expect(raw).toContain('1 題')
    expect(raw).toContain('2 題')
    expect(raw).toContain('今天可以跟孩子聊聊')
    expect(raw).toContain('F1 換四個輪胎')
    expect(raw).toContain('openExternalBrowser=1')
  })

  it('routes 快段考了 keyword to exam sprint shortcut card', () => {
    const message = resolveLineTextReply({
      text: '快段考了',
      siteUrl: 'https://paperbond.jjmowlab.com',
    })
    const raw = JSON.stringify(message)
    expect(raw).toContain('段考衝刺模式')
    expect(raw).toContain('14 天內')
    expect(raw).toContain('openExternalBrowser=1')
  })
})
