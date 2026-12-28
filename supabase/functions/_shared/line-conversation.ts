import { classifyLineIntent, type LineIntent } from './line-nlp.ts'
import {
  DEFAULT_SITE_URL,
  buildGreetingFlexMessage,
  buildMenuFlexMessage,
  buildReplyForIntent,
} from './line.ts'

export const HUMAN_HANDOFF_MUTE_MS = 30 * 60 * 1000
export const CONSECUTIVE_FALLBACK_WINDOW_MS = 10 * 60 * 1000

export type ChatState = {
  mutedUntil: string | null
  consecutiveFallbacks: number
  lastFallbackAt: string | null
}

export const EMPTY_CHAT_STATE: ChatState = {
  mutedUntil: null,
  consecutiveFallbacks: 0,
  lastFallbackAt: null,
}

export type UnmatchedLog = {
  reason: 'fallback' | 'handoff'
  topIntent: string | null
  score: number
}

export type ConversationTurnDecision = {
  reply: Record<string, unknown> | null
  intent: LineIntent
  score: number
  nextState: ChatState
  logUnmatched: UnmatchedLog | null
}

export function isChatMuted(state: ChatState, nowMs: number): boolean {
  if (!state.mutedUntil) return false
  const mutedUntilMs = Date.parse(state.mutedUntil)
  return Number.isFinite(mutedUntilMs) && mutedUntilMs > nowMs
}

export function extendMuteState(state: ChatState, nowMs: number): ChatState {
  return {
    mutedUntil: new Date(nowMs + HUMAN_HANDOFF_MUTE_MS).toISOString(),
    consecutiveFallbacks: 0,
    lastFallbackAt: state.lastFallbackAt,
  }
}

export function decideLineTextTurn({
  text,
  state = EMPTY_CHAT_STATE,
  now = new Date(),
  siteUrl = DEFAULT_SITE_URL,
  isLinked = false,
  displayName,
}: {
  text: string
  state?: ChatState
  now?: Date
  siteUrl?: string
  isLinked?: boolean
  displayName?: string | null
}): ConversationTurnDecision {
  const nowMs = now.getTime()
  const classification = classifyLineIntent(text)
  const muted = isChatMuted(state, nowMs)

  if (muted) {
    if (classification.intent === 'wake') {
      return {
        reply: buildMenuFlexMessage({ siteUrl, displayName, isLinked }),
        intent: 'wake',
        score: classification.score,
        nextState: {
          mutedUntil: null,
          consecutiveFallbacks: 0,
          lastFallbackAt: null,
        },
        logUnmatched: null,
      }
    }

    return {
      reply: null,
      intent: classification.intent,
      score: classification.score,
      nextState: extendMuteState(state, nowMs),
      logUnmatched: null,
    }
  }

  if (classification.intent === 'human_handoff') {
    return {
      reply: buildReplyForIntent('human_handoff', { siteUrl, isLinked, displayName }),
      intent: 'human_handoff',
      score: classification.score,
      nextState: {
        mutedUntil: new Date(nowMs + HUMAN_HANDOFF_MUTE_MS).toISOString(),
        consecutiveFallbacks: 0,
        lastFallbackAt: null,
      },
      logUnmatched: {
        reason: 'handoff',
        topIntent: classification.runnerUp?.intent ?? null,
        score: classification.score,
      },
    }
  }

  if (classification.intent === 'fallback') {
    const lastFallbackMs = state.lastFallbackAt ? Date.parse(state.lastFallbackAt) : NaN
    const withinWindow =
      state.consecutiveFallbacks >= 1 &&
      Number.isFinite(lastFallbackMs) &&
      nowMs - lastFallbackMs <= CONSECUTIVE_FALLBACK_WINDOW_MS

    if (withinWindow) {
      return {
        reply: buildReplyForIntent('human_handoff', { siteUrl, isLinked, displayName }),
        intent: 'human_handoff',
        score: classification.score,
        nextState: {
          mutedUntil: new Date(nowMs + HUMAN_HANDOFF_MUTE_MS).toISOString(),
          consecutiveFallbacks: 0,
          lastFallbackAt: null,
        },
        logUnmatched: {
          reason: 'handoff',
          topIntent: classification.runnerUp?.intent ?? null,
          score: classification.score,
        },
      }
    }

    return {
      reply: buildReplyForIntent('fallback', {
        siteUrl,
        isLinked,
        displayName,
        runnerUp: classification.runnerUp?.intent,
      }),
      intent: 'fallback',
      score: classification.score,
      nextState: {
        mutedUntil: null,
        consecutiveFallbacks: state.consecutiveFallbacks + 1,
        lastFallbackAt: now.toISOString(),
      },
      logUnmatched: {
        reason: 'fallback',
        topIntent: classification.runnerUp?.intent ?? null,
        score: classification.score,
      },
    }
  }

  return {
    reply: buildReplyForIntent(classification.intent, {
      siteUrl,
      isLinked,
      displayName,
      runnerUp: classification.runnerUp?.intent,
    }),
    intent: classification.intent,
    score: classification.score,
    nextState: {
      mutedUntil: null,
      consecutiveFallbacks: 0,
      lastFallbackAt: null,
    },
    logUnmatched: null,
  }
}

export function decideLineStickerTurn({
  state = EMPTY_CHAT_STATE,
  now = new Date(),
  siteUrl = DEFAULT_SITE_URL,
  displayName,
  isLinked = false,
}: {
  state?: ChatState
  now?: Date
  siteUrl?: string
  displayName?: string | null
  isLinked?: boolean
}): { reply: Record<string, unknown> | null; nextState: ChatState } {
  const nowMs = now.getTime()
  if (isChatMuted(state, nowMs)) {
    return {
      reply: null,
      nextState: extendMuteState(state, nowMs),
    }
  }

  return {
    reply: buildGreetingFlexMessage({ siteUrl, displayName, kind: 'greeting', isLinked }),
    nextState: {
      mutedUntil: null,
      consecutiveFallbacks: 0,
      lastFallbackAt: null,
    },
  }
}
