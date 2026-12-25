import {
  DEFAULT_SITE_URL,
  buildChildBindCancelledFlexMessage,
  buildChildBindFormatHintFlexMessage,
  buildChildModeDeskFlexMessage,
  buildChildModeGreetingFlexMessage,
  buildChildModeGuideFlexMessage,
  buildHumanHandoffFlexMessage,
} from './line.ts'
import {
  EMPTY_CHAT_STATE,
  HUMAN_HANDOFF_MUTE_MS,
  type ChatState,
  type UnmatchedLog,
} from './line-conversation.ts'

export type ExtendedChatState = ChatState & {
  pendingAction: 'awaiting_child_bind_code' | null
  pendingActionExpiresAt: string | null
  bindFailedAttempts: number
  bindLockedUntil: string | null
}

export const EMPTY_EXTENDED_STATE: ExtendedChatState = {
  ...EMPTY_CHAT_STATE,
  pendingAction: null,
  pendingActionExpiresAt: null,
  bindFailedAttempts: 0,
  bindLockedUntil: null,
}

export type ChildLatestMaterialSummary = {
  materialId: string | null
  title: string | null
  weekNumber: number | null
  submittedAt: string | null
  draftAnsweredCount: number
  totalQuestionCount: number
}

export type PendingChildBindDecision = {
  reply: Record<string, unknown>
  intent: 'child_bind_hint' | 'child_bind_cancelled' | 'human_handoff'
  nextState: ExtendedChatState
  logUnmatched: UnmatchedLog | null
}

export function isChildBindTrigger(text: string): boolean {
  const clean = text.normalize('NFKC').trim().replace(/\s+/g, '')
  return (
    clean === '我是小孩，要綁定帳號' ||
    clean === '我是小孩,要綁定帳號' ||
    clean === '我是小孩' ||
    clean === '小孩綁定' ||
    clean === '綁定小孩帳號' ||
    clean === '綁定孩子帳號'
  )
}

export function parseParentBindCodeRequest(text: string): { matched: boolean; targetChildName: string | null } {
  const clean = text.normalize('NFKC').trim()
  const specific = clean.match(/^幫\s*(.+?)\s*產生綁定碼$/u)
  if (specific) {
    return { matched: true, targetChildName: specific[1].trim() }
  }
  const compact = clean.replace(/\s+/g, '').toUpperCase()
  if (
    compact === '綁定孩子LINE' ||
    compact === '綁定小孩LINE' ||
    compact === '綁定小孩' ||
    compact === '綁定孩子' ||
    compact === '給孩子綁定碼' ||
    compact === '孩子綁定碼' ||
    compact === '換綁孩子LINE' ||
    compact === '換綁小孩LINE'
  ) {
    return { matched: true, targetChildName: null }
  }
  return { matched: false, targetChildName: null }
}

export function isPendingChildBindActive(state: ExtendedChatState, nowMs: number): boolean {
  if (state.pendingAction !== 'awaiting_child_bind_code') return false
  if (!state.pendingActionExpiresAt) return false
  const expiresMs = Date.parse(state.pendingActionExpiresAt)
  return Number.isFinite(expiresMs) && expiresMs > nowMs
}

export function isChildBindCancelTrigger(text: string): boolean {
  const clean = text.normalize('NFKC').trim().replace(/\s+/g, '').replace(/[！!。？?，,]/g, '')
  return (
    clean === '取消' ||
    clean === '取消綁定' ||
    clean === '不綁了' ||
    clean === '先不用' ||
    clean === '我是家長' ||
    clean === '我是爸媽' ||
    clean === '家長' ||
    clean === '返回' ||
    clean === '選單' ||
    clean === '主選單'
  )
}

function isHumanHandoffTrigger(text: string): boolean {
  const clean = text.normalize('NFKC').trim().replace(/\s+/g, '')
  return (
    clean === '找真人' ||
    clean === '轉真人' ||
    clean === '真人客服' ||
    clean === '聯絡客服' ||
    clean === '人工客服'
  )
}

export function decidePendingChildBindTurn({
  text,
  messageType = 'text',
  state,
  now = new Date(),
  siteUrl = DEFAULT_SITE_URL,
}: {
  text: string
  messageType?: string
  state: ExtendedChatState
  now?: Date
  siteUrl?: string
}): PendingChildBindDecision {
  const nowMs = now.getTime()

  if (messageType === 'text' && isHumanHandoffTrigger(text)) {
    return {
      reply: buildHumanHandoffFlexMessage(),
      intent: 'human_handoff',
      nextState: {
        ...state,
        pendingAction: null,
        pendingActionExpiresAt: null,
        mutedUntil: new Date(nowMs + HUMAN_HANDOFF_MUTE_MS).toISOString(),
        consecutiveFallbacks: 0,
        lastFallbackAt: null,
      },
      logUnmatched: {
        reason: 'handoff',
        topIntent: 'child_bind',
        score: 1,
      },
    }
  }

  if (messageType === 'text' && isChildBindCancelTrigger(text)) {
    return {
      reply: buildChildBindCancelledFlexMessage(siteUrl),
      intent: 'child_bind_cancelled',
      nextState: {
        ...state,
        pendingAction: null,
        pendingActionExpiresAt: null,
        consecutiveFallbacks: 0,
        lastFallbackAt: null,
      },
      logUnmatched: null,
    }
  }

  return {
    reply: buildChildBindFormatHintFlexMessage(siteUrl),
    intent: 'child_bind_hint',
    nextState: state,
    logUnmatched: null,
  }
}

export function classifyChildModeIntent(text: string, messageType = 'text'): 'guide' | 'greeting' | 'desk' {
  if (messageType === 'sticker') return 'greeting'
  const clean = text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, '')
  if (!clean) return 'desk'

  if (
    clean.includes('怎麼寫') ||
    clean.includes('怎麼用') ||
    clean.includes('使用方式') ||
    clean.includes('怎麼交卷') ||
    clean.includes('怎麼操作') ||
    clean.includes('學習小幫手') ||
    clean.includes('教學') ||
    clean.includes('help')
  ) {
    return 'guide'
  }

  if (
    clean === '嗨' ||
    clean === '你好' ||
    clean === '哈囉' ||
    clean === '早安' ||
    clean === '午安' ||
    clean === '晚安' ||
    clean === '謝謝' ||
    clean === '謝謝你' ||
    clean === '收到' ||
    clean === '好的' ||
    clean === 'ok' ||
    clean === 'hi' ||
    clean === 'hello'
  ) {
    return 'greeting'
  }

  return 'desk'
}

export function formatChildProgressSummary(latest: ChildLatestMaterialSummary): {
  progressLabel: string | null
  ctaLabel: string
} {
  if (!latest.materialId && !latest.title) {
    return { progressLabel: null, ctaLabel: '打開我的專屬書桌' }
  }
  if (latest.submittedAt) {
    return { progressLabel: '已交卷 ✓ 點進去可以回顧內容', ctaLabel: '回顧本週教材' }
  }
  if (latest.draftAnsweredCount > 0 && latest.totalQuestionCount > 0) {
    return {
      progressLabel: `作答中 · 已寫 ${latest.draftAnsweredCount} / ${latest.totalQuestionCount} 題`,
      ctaLabel: '繼續寫這週教材',
    }
  }
  if (latest.draftAnsweredCount > 0) {
    return {
      progressLabel: `作答中 · 已寫 ${latest.draftAnsweredCount} 題`,
      ctaLabel: '繼續寫這週教材',
    }
  }
  if (latest.totalQuestionCount > 0) {
    return {
      progressLabel: `尚未開始 · 共 ${latest.totalQuestionCount} 題`,
      ctaLabel: '開始寫本週教材',
    }
  }
  return { progressLabel: null, ctaLabel: '打開本週教材' }
}

export function buildChildModeReply({
  text,
  messageType = 'text',
  childName,
  studyUrl,
  latestMaterial,
}: {
  text: string
  messageType?: string
  childName: string
  studyUrl: string
  latestMaterial: ChildLatestMaterialSummary
  siteUrl?: string
}): Record<string, unknown> {
  const intent = classifyChildModeIntent(text, messageType)
  const { progressLabel, ctaLabel } = formatChildProgressSummary(latestMaterial)

  if (intent === 'guide') {
    return buildChildModeGuideFlexMessage({ childName, studyUrl })
  }

  if (intent === 'greeting') {
    return buildChildModeGreetingFlexMessage({
      childName,
      studyUrl,
      latestMaterialTitle: latestMaterial.title,
      weekNumber: latestMaterial.weekNumber,
      progressLabel,
    })
  }

  return buildChildModeDeskFlexMessage({
    childName,
    studyUrl,
    latestMaterialTitle: latestMaterial.title,
    weekNumber: latestMaterial.weekNumber,
    progressLabel,
    ctaLabel,
  })
}
