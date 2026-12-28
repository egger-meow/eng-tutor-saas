import { describe, expect, it } from 'vitest'
import {
  EMPTY_EXTENDED_STATE,
  buildChildModeReply,
  selectBindChild,
  classifyChildModeIntent,
  decidePendingChildBindTurn,
  formatChildProgressSummary,
  isChildBindCancelTrigger,
  isChildBindTrigger,
  isPendingChildBindActive,
  parseParentBindCodeRequest,
  type ChildLatestMaterialSummary,
  type ExtendedChatState,
} from './line-child-routing'

const BASE_NOW = new Date('2026-12-25T10:00:00.000Z')
const STUDY_URL = 'https://paperbond.jjmowlab.com/study/mat-1?t=secret-child-token'

const UNSTARTED_MATERIAL: ChildLatestMaterialSummary = {
  materialId: 'mat-1',
  title: 'Why Do Airplanes Have Round Windows?',
  weekNumber: 3,
  submittedAt: null,
  draftAnsweredCount: 0,
  totalQuestionCount: 10,
}

describe('line-child-routing pending bind state machine', () => {
  const activePendingState: ExtendedChatState = {
    ...EMPTY_EXTENDED_STATE,
    pendingAction: 'awaiting_child_bind_code',
    pendingActionExpiresAt: new Date(BASE_NOW.getTime() + 10 * 60 * 1000).toISOString(),
  }

  it('opens the separate review after main submission without exposing a parent route', () => {
    const latestMaterial = { materialId: 'm', title: 'Rain', weekNumber: 1, submittedAt: 'today',
      draftAnsweredCount: 3, totalQuestionCount: 3, reviewCount: 3, reviewAnswered: 0 }
    const reply = JSON.stringify(buildChildModeReply({
      text: '本週教材', childName: '小星', studyUrl: 'https://example.invalid/study/m?t=demo', latestMaterial,
    }))
    expect(reply).toContain('?t=demo#stage-3')
    expect(reply).not.toMatch(/billing|dashboard|#results/)
    expect(formatChildProgressSummary({ ...latestMaterial, reviewSubmitted: true, reviewAnswered: 1 }).progressLabel).not.toContain('都完成')
    expect(formatChildProgressSummary({ ...latestMaterial, reviewSubmitted: true, reviewAnswered: 3 }).progressLabel).toContain('都完成')
  })

  it('recognizes active vs expired pending child bind states', () => {
    expect(isPendingChildBindActive(activePendingState, BASE_NOW.getTime())).toBe(true)
    expect(isPendingChildBindActive(EMPTY_EXTENDED_STATE, BASE_NOW.getTime())).toBe(false)
    expect(
      isPendingChildBindActive(
        {
          ...activePendingState,
          pendingActionExpiresAt: new Date(BASE_NOW.getTime() - 1000).toISOString(),
        },
        BASE_NOW.getTime(),
      ),
    ).toBe(false)
  })

  it('keeps 5-digit typos, questions, and stickers in child bind hint without leaking parent menus', () => {
    for (const sample of [
      { text: '48291', messageType: 'text' },
      { text: '忘記怎麼拿綁定碼', messageType: 'text' },
      { text: '', messageType: 'sticker' },
    ]) {
      const decision = decidePendingChildBindTurn({
        text: sample.text,
        messageType: sample.messageType,
        state: activePendingState,
        now: BASE_NOW,
      })
      expect(decision.intent).toBe('child_bind_hint')
      expect(decision.nextState.pendingAction).toBe('awaiting_child_bind_code')
      const raw = JSON.stringify(decision.reply)
      expect(raw).toContain('6 個數字')
      expect(raw).not.toContain('/billing')
      expect(raw).not.toContain('NT$149')
    }
  })

  it('exits pending bind cleanly on cancel / parent switch phrases', () => {
    for (const phrase of ['取消綁定', '取消', '我是家長', '不綁了', '選單']) {
      expect(isChildBindCancelTrigger(phrase)).toBe(true)
      const decision = decidePendingChildBindTurn({
        text: phrase,
        state: activePendingState,
        now: BASE_NOW,
      })
      expect(decision.intent).toBe('child_bind_cancelled')
      expect(decision.nextState.pendingAction).toBeNull()
      expect(decision.nextState.pendingActionExpiresAt).toBeNull()
    }
  })

  it('escalates to human handoff and clears pending action when user asks for 找真人', () => {
    const decision = decidePendingChildBindTurn({
      text: '找真人',
      state: activePendingState,
      now: BASE_NOW,
    })
    expect(decision.intent).toBe('human_handoff')
    expect(decision.nextState.pendingAction).toBeNull()
    expect(decision.nextState.mutedUntil).not.toBeNull()
    expect(decision.logUnmatched?.reason).toBe('handoff')
  })

  it('matches child and parent bind triggers accurately', () => {
    expect(isChildBindTrigger('我是小孩，要綁定帳號')).toBe(true)
    expect(isChildBindTrigger('我是小孩')).toBe(true)
    expect(parseParentBindCodeRequest('綁定孩子LINE')).toEqual({ matched: true, targetChildName: null })
    expect(parseParentBindCodeRequest('換綁孩子LINE')).toEqual({ matched: true, targetChildName: null })
    expect(parseParentBindCodeRequest('幫 小明 產生綁定碼')).toEqual({ matched: true, targetChildName: '小明' })
    expect(parseParentBindCodeRequest('費用怎麼算')).toEqual({ matched: false, targetChildName: null })
  })
})

describe('line-child-routing child mode & SPEC §83 isolation', () => {
  it('routes child intents to desk, guide, and greeting', () => {
    expect(classifyChildModeIntent('本週教材')).toBe('desk')
    expect(classifyChildModeIntent('怎麼寫')).toBe('guide')
    expect(classifyChildModeIntent('學習小幫手')).toBe('guide')
    expect(classifyChildModeIntent('嗨')).toBe('greeting')
    expect(classifyChildModeIntent('', 'sticker')).toBe('greeting')
  })

  it('requires a unique matching child even in a single-child family', () => {
    const kids = [{ display_name: 'Sam' }, { display_name: 'ＳＡＭ' }]
    expect(selectBindChild(kids, 'sam')).toBeUndefined()
    expect(selectBindChild(kids.slice(0, 1), 'Max')).toBeUndefined()
    expect(selectBindChild(kids.slice(0, 1), null)).toBe(kids[0])
  })

  it('distinguishes expired links and human support without parent actions', () => {
    const reply = (text: string) => JSON.stringify(buildChildModeReply({
      text, messageType: 'text', childName: '學生', studyUrl: STUDY_URL, latestMaterial: UNSTARTED_MATERIAL,
    }))
    expect(reply('打不開')).toContain('重新開啟書桌')
    expect(reply('打不開')).toContain(STUDY_URL)
    expect(reply('我想找真人')).toContain('等真人回覆')
    expect(reply('我想找真人')).not.toContain(STUDY_URL)
    expect(reply('打不開') + reply('找真人')).not.toMatch(/dashboard|billing|children/)
  })

  it('formats accurate progress labels and CTAs across material states', () => {
    expect(formatChildProgressSummary(UNSTARTED_MATERIAL)).toEqual({
      progressLabel: '尚未開始 · 共 10 題',
      ctaLabel: '開始寫本週教材',
    })
    expect(
      formatChildProgressSummary({
        ...UNSTARTED_MATERIAL,
        draftAnsweredCount: 4,
      }),
    ).toEqual({
      progressLabel: '作答中 · 已寫 4 / 10 題',
      ctaLabel: '繼續寫這週教材',
    })
    expect(
      formatChildProgressSummary({
        ...UNSTARTED_MATERIAL,
        submittedAt: '2026-12-25T09:00:00.000Z',
        draftAnsweredCount: 10,
      }),
    ).toEqual({
      progressLabel: '已交卷 ✓ 點進去可以回顧內容',
      ctaLabel: '回顧本週教材',
    })
    expect(
      formatChildProgressSummary({
        materialId: null,
        title: null,
        weekNumber: null,
        submittedAt: null,
        draftAnsweredCount: 0,
        totalQuestionCount: 0,
      }),
    ).toEqual({
      progressLabel: null,
      ctaLabel: '打開我的專屬書桌',
    })
  })

  it('never leaks parent URLs, billing, or answer keys on adversarial child inputs (SPEC §83)', () => {
    for (const input of [
      { text: '解答在哪', messageType: 'text' },
      { text: '答案給我', messageType: 'text' },
      { text: '費用多少', messageType: 'text' },
      { text: '取消訂閱', messageType: 'text' },
      { text: '打開家長總覽', messageType: 'text' },
      { text: '怎麼寫', messageType: 'text' },
      { text: '本週教材', messageType: 'text' },
      { text: '', messageType: 'sticker' },
    ]) {
      const reply = buildChildModeReply({
        text: input.text,
        messageType: input.messageType,
        childName: '小明',
        studyUrl: STUDY_URL,
        latestMaterial: UNSTARTED_MATERIAL,
      })
      const raw = JSON.stringify(reply)
      expect(raw).not.toContain('/dashboard')
      expect(raw).not.toContain('/billing')
      expect(raw).not.toContain('/children')
      expect(raw).not.toContain('免費試看')
      expect(raw).not.toContain('NT$149')
      expect(raw).toContain('/study/mat-1')
    }
  })

  it('handles punctuation and simplified variants in bind triggers and child greeting', () => {
    expect(isChildBindTrigger('我是小孩，要绑定账号！')).toBe(true)
    expect(isChildBindTrigger('輸入綁定碼')).toBe(true)
    expect(parseParentBindCodeRequest('重新產生綁定碼')).toEqual({ matched: true, targetChildName: null })
    expect(parseParentBindCodeRequest('綁定孩子LINE？')).toEqual({ matched: true, targetChildName: null })
    expect(parseParentBindCodeRequest('帮 小明 产生绑定码')).toEqual({ matched: true, targetChildName: '小明' })
    expect(classifyChildModeIntent('謝謝！')).toBe('greeting')
    expect(classifyChildModeIntent('你好～')).toBe('greeting')
  })
})
