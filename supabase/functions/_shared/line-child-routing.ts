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
  reviewCount?: number
  reviewAnswered?: number
  reviewSubmitted?: boolean
}

export type PendingChildBindDecision = {
  reply: Record<string, unknown>
  intent: 'child_bind_hint' | 'child_bind_cancelled' | 'human_handoff'
  nextState: ExtendedChatState
  logUnmatched: UnmatchedLog | null
}

export function isChildBindTrigger(text: string): boolean {
  const clean = text
    .normalize('NFKC')
    .trim()
    .replace(/绑定/g, '綁定')
    .replace(/账[号號]|帳號/g, '帳號')
    .replace(/输入/g, '輸入')
    .replace(/码/g, '碼')
    .replace(/学生/g, '學生')
    .replace(/[\s，,。！!？?~～]/g, '')
  return (
    clean === '我是小孩要綁定帳號' ||
    clean === '我是小孩' ||
    clean === '我是孩子' ||
    clean === '我是學生' ||
    clean === '小孩綁定' ||
    clean === '綁定小孩帳號' ||
    clean === '綁定孩子帳號' ||
    clean === '我要輸入綁定碼' ||
    clean === '輸入綁定碼'
  )
}

export function parseParentBindCodeRequest(text: string): { matched: boolean; targetChildName: string | null } {
  const clean = text
    .normalize('NFKC')
    .trim()
    .replace(/帮/g, '幫')
    .replace(/产生/g, '產生')
    .replace(/绑定/g, '綁定')
    .replace(/码/g, '碼')
    .replace(/给/g, '給')
    .replace(/换/g, '換')
    .replace(/^[，,。！!？?~～]+|[，,。！!？?~～]+$/g, '')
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
    compact === '小孩綁定碼' ||
    compact === '換綁孩子LINE' ||
    compact === '換綁小孩LINE' ||
    compact === '產生綁定碼' ||
    compact === '重新產生綁定碼' ||
    compact === '產生孩子綁定碼' ||
    compact === '產生小孩綁定碼' ||
    compact === '我要綁定碼' ||
    compact === '拿綁定碼'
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

export function selectBindChild<T extends { display_name: string }>(children: T[], target: string | null): T | undefined {
  const matches = target === null ? children : children.filter(child =>
    child.display_name.trim().normalize('NFKC').toLowerCase() === target.trim().normalize('NFKC').toLowerCase())
  return matches.length === 1 ? matches[0] : undefined
}

export function childHumanReply() {
  return { type: 'text' as const, text: '請在這裡告訴團隊你卡在哪一步，等真人回覆。不要傳綁定碼、書桌連結或個人資料。小幫手會先暫停回覆，傳「本週教材」可重新開啟書桌。' }
}

export function classifyChildModeIntent(text: string, messageType = 'text'): 'guide' | 'greeting' | 'desk' | 'human' | 'trouble' {
  if (messageType === 'sticker') return 'greeting'
  const clean = text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, '')
  if (!clean) return 'desk'
  if (/真人|人工客服|找客服|聯絡客服/.test(clean)) return 'human'
  if (/打不開|進不去|開不了|無法開啟|失效|過期|不能開|無法登入/.test(clean)) return 'trouble'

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

  const greetingClean = clean.replace(/[，,。！!？?~～]/g, '')
  if (
    greetingClean === '嗨' ||
    greetingClean === '你好' ||
    greetingClean === '哈囉' ||
    greetingClean === '早安' ||
    greetingClean === '午安' ||
    greetingClean === '晚安' ||
    greetingClean === '謝謝' ||
    greetingClean === '謝謝你' ||
    greetingClean === '收到' ||
    greetingClean === '好的' ||
    greetingClean === 'ok' ||
    greetingClean === 'hi' ||
    greetingClean === 'hello'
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
  if (latest.submittedAt && latest.reviewCount && latest.reviewCount > 0) {
    const total = latest.reviewCount
    if (latest.reviewSubmitted) {
      return {
        progressLabel: latest.reviewAnswered === total ? '主課和複習都完成了 ✓' : '已交卷 · 複習已送出',
        ctaLabel: '回顧本週教材',
      }
    }
    return {
      progressLabel: `主課已交卷 ✓ 隔天複習共 ${total} 題`,
      ctaLabel: '打開隔天複習',
    }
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
  if (intent === 'human') {
    return childHumanReply()
  }
  if (intent === 'trouble') {
    return {
      type: 'text',
      text: '舊連結可能已失效。請點下方「重新開啟書桌」。如果還是打不開，請傳「找真人」，不用提供連結或綁定碼。',
      quickReply: { items: [
        { type: 'action', action: { type: 'uri', label: '重新開啟書桌', uri: studyUrl } },
        { type: 'action', action: { type: 'message', label: '找真人', text: '找真人' } },
      ] },
    }
  }
  const { progressLabel, ctaLabel } = formatChildProgressSummary(latestMaterial)
  const openReview = intent === 'desk' && latestMaterial.submittedAt && latestMaterial.reviewCount &&
    !latestMaterial.reviewSubmitted && latestMaterial.materialId && studyUrl.includes('?t=')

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
    studyUrl: openReview ? studyUrl + '#stage-3' : studyUrl,
    latestMaterialTitle: latestMaterial.title,
    weekNumber: latestMaterial.weekNumber,
    progressLabel,
    ctaLabel,
  })
}
