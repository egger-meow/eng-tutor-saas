import { describe, expect, it } from 'vitest'
import {
  CONSECUTIVE_FALLBACK_WINDOW_MS,
  EMPTY_CHAT_STATE,
  HUMAN_HANDOFF_MUTE_MS,
  decideLineStickerTurn,
  decideLineTextTurn,
  type ChatState,
} from './line-conversation'

describe('decideLineTextTurn & handoff mute behavior', () => {
  const baseNow = new Date('2026-12-21T10:00:00.000Z')

  it('mutes bot for 30 minutes when human_handoff is triggered', () => {
    const decision = decideLineTextTurn({
      text: '我要找真人客服',
      state: EMPTY_CHAT_STATE,
      now: baseNow,
    })

    expect(decision.intent).toBe('human_handoff')
    expect(decision.reply).not.toBeNull()
    expect(decision.logUnmatched).toEqual({
      reason: 'handoff',
      topIntent: null,
      score: expect.any(Number),
    })
    expect(Date.parse(decision.nextState.mutedUntil!)).toBe(
      baseNow.getTime() + HUMAN_HANDOFF_MUTE_MS,
    )
  })

  it('stays silent and slides mute window while parent continues messaging during mute', () => {
    const mutedState: ChatState = {
      mutedUntil: new Date(baseNow.getTime() + 10 * 60 * 1000).toISOString(),
      consecutiveFallbacks: 0,
      lastFallbackAt: null,
    }
    const later = new Date(baseNow.getTime() + 5 * 60 * 1000)

    const decision = decideLineTextTurn({
      text: '我剛剛刷卡一直失敗',
      state: mutedState,
      now: later,
    })

    expect(decision.reply).toBeNull()
    expect(decision.logUnmatched).toBeNull()
    expect(Date.parse(decision.nextState.mutedUntil!)).toBe(
      later.getTime() + HUMAN_HANDOFF_MUTE_MS,
    )
  })

  it('wakes bot and clears mute when parent sends wake phrase', () => {
    const mutedState: ChatState = {
      mutedUntil: new Date(baseNow.getTime() + 20 * 60 * 1000).toISOString(),
      consecutiveFallbacks: 0,
      lastFallbackAt: null,
    }

    const decision = decideLineTextTurn({
      text: '先看小幫手選單',
      state: mutedState,
      now: baseNow,
    })

    expect(decision.intent).toBe('wake')
    expect(decision.reply).not.toBeNull()
    expect(decision.nextState.mutedUntil).toBeNull()
  })

  it('auto-escalates to human handoff on second consecutive fallback within 10 minutes', () => {
    const first = decideLineTextTurn({
      text: '今天天氣如何',
      state: EMPTY_CHAT_STATE,
      now: baseNow,
    })
    expect(first.intent).toBe('fallback')
    expect(first.reply).not.toBeNull()
    expect(first.logUnmatched?.reason).toBe('fallback')
    expect(first.nextState.consecutiveFallbacks).toBe(1)

    const secondTime = new Date(baseNow.getTime() + 3 * 60 * 1000)
    const second = decideLineTextTurn({
      text: '我是說台北明天會下雨嗎',
      state: first.nextState,
      now: secondTime,
    })
    expect(second.intent).toBe('human_handoff')
    expect(second.logUnmatched?.reason).toBe('handoff')
    expect(second.nextState.mutedUntil).not.toBeNull()
    expect(second.nextState.consecutiveFallbacks).toBe(0)
  })

  it('does not auto-escalate if fallback is outside the 10-minute window', () => {
    const staleState: ChatState = {
      mutedUntil: null,
      consecutiveFallbacks: 1,
      lastFallbackAt: new Date(baseNow.getTime() - CONSECUTIVE_FALLBACK_WINDOW_MS - 60_000).toISOString(),
    }

    const decision = decideLineTextTurn({
      text: '隨便問一句無關的',
      state: staleState,
      now: baseNow,
    })

    expect(decision.intent).toBe('fallback')
    expect(decision.logUnmatched?.reason).toBe('fallback')
    expect(decision.nextState.mutedUntil).toBeNull()
  })

  it('resets consecutiveFallbacks when a valid topic intent matches', () => {
    const state: ChatState = {
      mutedUntil: null,
      consecutiveFallbacks: 1,
      lastFallbackAt: baseNow.toISOString(),
    }

    const decision = decideLineTextTurn({
      text: '費用怎麼算',
      state,
      now: new Date(baseNow.getTime() + 60_000),
    })

    expect(decision.intent).toBe('billing')
    expect(decision.nextState.consecutiveFallbacks).toBe(0)
    expect(decision.nextState.lastFallbackAt).toBeNull()
    expect(decision.logUnmatched).toBeNull()
  })

  it('handles stickers: silent when muted, greeting when unmuted', () => {
    const mutedState: ChatState = {
      mutedUntil: new Date(baseNow.getTime() + 10 * 60 * 1000).toISOString(),
      consecutiveFallbacks: 0,
      lastFallbackAt: null,
    }
    const mutedSticker = decideLineStickerTurn({ state: mutedState, now: baseNow })
    expect(mutedSticker.reply).toBeNull()

    const unmutedSticker = decideLineStickerTurn({ state: EMPTY_CHAT_STATE, now: baseNow })
    expect(unmutedSticker.reply).not.toBeNull()
    expect(JSON.stringify(unmutedSticker.reply)).toContain('24 小時小幫手')
  })

  it('handles bot_identity without muting the bot', () => {
    const decision = decideLineTextTurn({
      text: '你是機器人嗎',
      state: EMPTY_CHAT_STATE,
      now: baseNow,
    })

    expect(decision.intent).toBe('bot_identity')
    expect(decision.reply).not.toBeNull()
    expect(decision.nextState.mutedUntil).toBeNull()
    expect(decision.logUnmatched).toBeNull()
  })
})
