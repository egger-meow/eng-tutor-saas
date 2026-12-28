import type { WorkerClient } from './pipeline.js'
import {
  generateChildLineAccessToken,
  hashChildLineAccessToken,
  sendChildLineNextDayHomeworkPush,
  sendParentUnlockNudgePush,
} from './line-push.js'
import { evaluateNotificationWindow } from './notification-window.js'

export type DueLearningNudge = {
  nudge_type: 'day1_child_homework' | 'day3_parent_unlock' | 'day7_parent_unlock'
  child_id: string
  child_name: string
  parent_id: string
  material_id: string
  material_title: string | null
  child_line_user_id: string | null
  parent_line_user_id: string | null
  objective_correct: number
  objective_incorrect: number
  missed_concepts: string[]
  difficulty_feel: 'easy' | 'just_right' | 'hard' | null
  next_topic_wish: 'keep_interest' | 'try_new' | 'exam_sprint' | 'custom' | null
  custom_topic_note: string | null
  homework_completed: boolean
}

export type DispatchLearningNudgesEnvironment = {
  siteUrl: string
  lineAccessToken?: string
}

export type DispatchLearningNudgesOptions = {
  now?: Date
  ignoreQuietHours?: boolean
  includeDay7?: boolean
}

export type DispatchLearningNudgesResult = {
  checked: number
  sent: number
  skipped: number
  failed: number
  skippedQuietHours?: boolean
  nextWindowAt?: string
  taipeiTime?: string
}

export async function dispatchLearningNudges(
  client: WorkerClient,
  environment: DispatchLearningNudgesEnvironment,
  limit = 25,
  options: DispatchLearningNudgesOptions = {},
): Promise<DispatchLearningNudgesResult> {
  if (!options.ignoreQuietHours) {
    const windowEval = evaluateNotificationWindow(options.now)
    if (!windowEval.withinWindow) {
      return {
        checked: 0,
        sent: 0,
        skipped: 0,
        failed: 0,
        skippedQuietHours: true,
        nextWindowAt: windowEval.nextWindowAt ?? undefined,
        taipeiTime: windowEval.taipeiTime,
      }
    }
  }

  if (!environment.lineAccessToken?.trim()) {
    return { checked: 0, sent: 0, skipped: 0, failed: 0 }
  }

  const dueRes = await client.rpc('worker_list_due_learning_nudges', {
    p_limit: limit,
    p_include_day7: Boolean(options.includeDay7),
  })
  if (dueRes.error) {
    throw new Error(`worker_list_due_learning_nudges: ${dueRes.error.message}`)
  }
  const items = Array.isArray(dueRes.data) ? (dueRes.data as DueLearningNudge[]) : []
  const baseSiteUrl = environment.siteUrl.replace(/\/$/, '')

  let sent = 0
  let skipped = 0
  let failed = 0

  for (const item of items) {
    if (item.nudge_type === 'day7_parent_unlock' && !options.includeDay7) {
      skipped++
      continue
    }
    try {
      if (item.nudge_type === 'day1_child_homework') {
        if (!item.child_line_user_id) {
          await client.rpc('worker_record_learning_nudge', {
            p_child_id: item.child_id,
            p_material_id: item.material_id,
            p_nudge_type: item.nudge_type,
            p_status: 'skipped',
            p_metadata: { reason: 'no_child_line_user_id' },
          })
          skipped++
          continue
        }
        const token = generateChildLineAccessToken()
        const tokenHash = hashChildLineAccessToken(token)
        const issued = await client.rpc('service_issue_child_line_access_token', {
          p_child_id: item.child_id,
          p_line_user_id: item.child_line_user_id,
          p_token_hash: tokenHash,
          p_material_id: item.material_id,
          p_ttl_days: 30,
        })
        if (issued.error || !issued.data) {
          throw new Error(issued.error?.message ?? 'child_line_token_issue_rejected')
        }
        const studyLink = `${baseSiteUrl}/study/${encodeURIComponent(item.material_id)}?t=${encodeURIComponent(token)}#stage-3`
        await sendChildLineNextDayHomeworkPush({
          accessToken: environment.lineAccessToken,
          lineUserId: item.child_line_user_id,
          studyLink,
          details: {
            childName: item.child_name,
            materialTitle: item.material_title,
          },
        })
      } else {
        if (!item.parent_line_user_id) {
          await client.rpc('worker_record_learning_nudge', {
            p_child_id: item.child_id,
            p_material_id: item.material_id,
            p_nudge_type: item.nudge_type,
            p_status: 'skipped',
            p_metadata: { reason: 'no_parent_line_user_id' },
          })
          skipped++
          continue
        }
        let reviewText: string | undefined
        if (item.objective_incorrect > 0) {
          try {
            const { data, error } = await client.rpc('read_submission_review', {
              p_material_id: item.material_id, p_child_id: item.child_id, p_line: true,
            })
            if (!error && data && typeof data === 'object' && 'focus' in data && data.focus &&
                'text' in data && typeof data.text === 'string') reviewText = data.text
          } catch {
            // A missing review must not prevent the link to the scored answers.
          }
        }
        await sendParentUnlockNudgePush({
          accessToken: environment.lineAccessToken,
          lineUserId: item.parent_line_user_id,
          input: {
            variant: item.nudge_type === 'day3_parent_unlock' ? 'day3' : 'day7',
            childId: item.child_id,
            materialId: item.material_id,
            childName: item.child_name,
            materialTitle: item.material_title,
            objectiveCorrect: item.objective_correct ?? 0,
            objectiveIncorrect: item.objective_incorrect ?? 0,
            reviewText,
            difficultyFeel: item.difficulty_feel ?? null,
            nextTopicWish: item.next_topic_wish ?? null,
            customTopicNote: item.custom_topic_note ?? null,
            homeworkCompleted: Boolean(item.homework_completed),
            siteUrl: baseSiteUrl,
          },
        })
      }

      await client.rpc('worker_record_learning_nudge', {
        p_child_id: item.child_id,
        p_material_id: item.material_id,
        p_nudge_type: item.nudge_type,
        p_status: 'sent',
        p_metadata: {},
      })
      sent++
    } catch (error) {
      failed++
      const msg = error instanceof Error ? error.message : String(error)
      try {
        await client.rpc('worker_record_learning_nudge', {
          p_child_id: item.child_id,
          p_material_id: item.material_id,
          p_nudge_type: item.nudge_type,
          p_status: 'failed',
          p_metadata: { error: msg.slice(0, 300) },
        })
      } catch {
        // Non-blocking audit
      }
      console.error('[AUDIT] learning_nudge_dispatch_failed', {
        nudgeType: item.nudge_type,
        materialId: item.material_id,
        error: msg,
      })
    }
  }

  return { checked: items.length, sent, skipped, failed }
}
