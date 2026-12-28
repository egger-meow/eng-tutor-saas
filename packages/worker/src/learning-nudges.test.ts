import { describe, expect, it } from 'vitest'
import type { WorkerClient } from './pipeline.js'
import { dispatchLearningNudges, type DueLearningNudge } from './learning-nudges.js'
import { buildChildNextDayHomeworkFlexMessage, buildParentUnlockNudgeFlexMessage } from './line-push.js'

describe('learning-nudges', () => {
  it('buildChildNextDayHomeworkFlexMessage points directly to stage-3 homework review', () => {
    const msg = buildChildNextDayHomeworkFlexMessage(
      'https://paperbond.jjmowlab.com/study/mat-1?t=tok#stage-3',
      { childName: '小宇', materialTitle: 'Minecraft 紅石電腦' },
    )
    expect(msg.type).toBe('flex')
    const json = JSON.stringify(msg)
    expect(json).toMatch(/還記得昨天的《Minecraft 紅石電腦》嗎/)
    expect(json).toMatch(/#stage-3/)
    expect(json).toMatch(/3 分鐘/)
  })

  it('buildParentUnlockNudgeFlexMessage renders real missed concepts, wish, and opt-out instruction without fake titles', () => {
    const day3 = buildParentUnlockNudgeFlexMessage({
      variant: 'day3',
      childId: 'child-1',
      materialId: 'mat-1',
      childName: '小宇',
      materialTitle: 'Minecraft 紅石電腦',
      objectiveCorrect: 4,
      objectiveIncorrect: 2,
      reviewText: '孩子選了 is，但主詞是兩隻貓，要用 are。',
      difficultyFeel: 'just_right',
      nextTopicWish: 'custom',
      customTopicNote: '太陽能電池怎麼運作',
      homeworkCompleted: true,
      siteUrl: 'https://paperbond.jjmowlab.com',
    })
    const day3Json = JSON.stringify(day3)
    expect(day3Json).toMatch(/孩子選了 is，但主詞是兩隻貓，要用 are/)
    expect(day3Json).toMatch(/太陽能電池怎麼運作/)
    expect(day3Json).toMatch(/\/billing\?childId=child-1/)
    expect(day3Json).toMatch(/停止提醒/)

    const day7Perfect = buildParentUnlockNudgeFlexMessage({
      variant: 'day7',
      childId: 'child-2',
      materialId: 'mat-2',
      childName: '小安',
      materialTitle: null,
      objectiveCorrect: 6,
      objectiveIncorrect: 0,
      difficultyFeel: null,
      nextTopicWish: null,
      customTopicNote: null,
      homeworkCompleted: false,
      siteUrl: 'https://paperbond.jjmowlab.com',
    })
    const day7Json = JSON.stringify(day7Perfect)
    expect(day7Json).toMatch(/溫柔的紀錄提醒/)
    expect(day7Json).toMatch(/已計分的客觀題都答對了/)
    expect(day3Json).not.toContain('🔒')
    expect(day3Json).not.toContain('🔓')
    expect(day3Json).toContain('訂閱並開始製作第 2 份')
  })

  it('dispatchLearningNudges skips during Taipei quiet hours unless ignoreQuietHours is set', async () => {
    const quietNow = new Date('2026-12-26T16:00:00Z') // 00:00 Asia/Taipei
    let rpcCalled = false
    const client: WorkerClient = {
      rpc: async () => {
        rpcCalled = true
        return { data: [], error: null }
      },
      storage: {} as WorkerClient['storage'],
    }
    const result = await dispatchLearningNudges(client, {
      siteUrl: 'https://paperbond.jjmowlab.com',
      lineAccessToken: 'tok',
    }, 25, { now: quietNow })
    expect(result.skippedQuietHours).toBe(true)
    expect(rpcCalled).toBe(false)
  })

  it('dispatchLearningNudges sends Day 1 child homework push and Day 3/7 parent pushes and logs them', async () => {
    const dueItems: DueLearningNudge[] = [
      {
        nudge_type: 'day1_child_homework',
        child_id: 'c1',
        child_name: '小宇',
        parent_id: 'p1',
        material_id: 'm1',
        material_title: 'Redstone Logic',
        child_line_user_id: 'Uchild1',
        parent_line_user_id: null,
        objective_correct: 0,
        objective_incorrect: 0,
        missed_concepts: [],
        difficulty_feel: null,
        next_topic_wish: null,
        custom_topic_note: null,
        homework_completed: false,
      },
      {
        nudge_type: 'day3_parent_unlock',
        child_id: 'c2',
        child_name: '小安',
        parent_id: 'p2',
        material_id: 'm2',
        material_title: 'Boba Pearls',
        child_line_user_id: null,
        parent_line_user_id: 'Uparent2',
        objective_correct: 5,
        objective_incorrect: 1,
        missed_concepts: ['過去式動詞規則變化'],
        difficulty_feel: 'just_right',
        next_topic_wish: 'try_new',
        custom_topic_note: null,
        homework_completed: false,
      },
    ]

    const recorded: Array<Record<string, unknown>> = []
    const client: WorkerClient = {
      rpc: async (fn, args) => {
        if (fn === 'worker_list_due_learning_nudges') return { data: dueItems, error: null }
        if (fn === 'service_issue_child_line_access_token') return { data: true, error: null }
        if (fn === 'worker_record_learning_nudge') {
          recorded.push(args ?? {})
          return { data: null, error: null }
        }
        return { data: null, error: null }
      },
      storage: {} as WorkerClient['storage'],
    }

    const originalFetch = globalThis.fetch
    const pushedBodies: Array<Record<string, unknown>> = []
    globalThis.fetch = (async (_url, init) => {
      if (init?.body && typeof init.body === 'string') {
        pushedBodies.push(JSON.parse(init.body) as Record<string, unknown>)
      }
      return new Response(JSON.stringify({}), { status: 200 })
    }) as typeof fetch

    try {
      const awakeNow = new Date('2026-12-26T04:00:00Z') // 12:00 Asia/Taipei
      const res = await dispatchLearningNudges(client, {
        siteUrl: 'https://paperbond.jjmowlab.com',
        lineAccessToken: 'test-token',
      }, 25, { now: awakeNow })

      expect(res.checked).toBe(2)
      expect(res.sent).toBe(2)
      expect(res.failed).toBe(0)
      expect(pushedBodies.length).toBe(2)
      expect(pushedBodies[0].to).toBe('Uchild1')
      expect(pushedBodies[1].to).toBe('Uparent2')
      expect(JSON.stringify(pushedBodies[1])).not.toContain('過去式動詞規則變化')
      expect(JSON.stringify(pushedBodies[1])).toContain('有 1 題可以回看')
      expect(recorded.length).toBe(2)
      expect(recorded[0].p_nudge_type).toBe('day1_child_homework')
      expect(recorded[1].p_nudge_type).toBe('day3_parent_unlock')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('dispatchLearningNudges skips day7_parent_unlock unless includeDay7 is explicitly enabled', async () => {
    const dueItems: DueLearningNudge[] = [
      {
        nudge_type: 'day7_parent_unlock',
        child_id: 'c7',
        child_name: '小美',
        parent_id: 'p7',
        material_id: 'm7',
        material_title: 'Solar Cars',
        child_line_user_id: null,
        parent_line_user_id: 'Uparent7',
        objective_correct: 4,
        objective_incorrect: 1,
        missed_concepts: ['連接詞用法'],
        difficulty_feel: 'just_right',
        next_topic_wish: null,
        custom_topic_note: null,
        homework_completed: false,
      },
    ]

    let rpcArgs: Record<string, unknown> | undefined
    const client: WorkerClient = {
      rpc: async (fn, args) => {
        if (fn === 'worker_list_due_learning_nudges') {
          rpcArgs = args ?? {}
          return { data: dueItems, error: null }
        }
        return { data: null, error: null }
      },
      storage: {} as WorkerClient['storage'],
    }

    const awakeNow = new Date('2026-12-26T04:00:00Z')
    const res = await dispatchLearningNudges(client, {
      siteUrl: 'https://paperbond.jjmowlab.com',
      lineAccessToken: 'test-token',
    }, 25, { now: awakeNow })

    expect(rpcArgs).toEqual({ p_limit: 25, p_include_day7: false })
    expect(res.checked).toBe(1)
    expect(res.sent).toBe(0)
    expect(res.skipped).toBe(1)
  })
})
