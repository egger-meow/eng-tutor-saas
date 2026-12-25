import { createHmac } from 'node:crypto'
import type { WorkerClient } from './pipeline.js'
import type { TransactionalEmailProvider } from './transactional-email.js'
import {
  generateChildLineAccessToken,
  hashChildLineAccessToken,
  isSyntheticLineEmail,
  sendChildLineMaterialReadyPush,
  sendLineMaterialReadyPush,
  type MaterialReadyPushDetails,
} from './line-push.js'
import {
  evaluateNotificationWindow,
  isWithinNotificationWindow,
  nextNotificationWindowStart,
  type NotificationWindowEvaluation,
} from './notification-window.js'

export {
  evaluateNotificationWindow,
  isWithinNotificationWindow,
  nextNotificationWindowStart,
  type NotificationWindowEvaluation,
}

export type DispatchMaterialEmailsOptions = {
  now?: Date
  ignoreQuietHours?: boolean
}

export type DispatchMaterialEmailsResult = {
  claimed: number
  sent: number
  failed: number
  skippedQuietHours?: boolean
  nextWindowAt?: string
  taipeiTime?: string
}

export type MaterialEmailClaim = {
  delivery_id: string
  material_id: string
  parent_id: string
  child_id: string
  recipient_email: string
  attempt_count: number
}

export type MaterialEmailEnvironment = {
  materialLinkSecret: string
  siteUrl: string
  emailFrom: string
  lineAccessToken?: string
}

type ParentLineBindingRow = {
  line_user_id: string
  is_friend: boolean
  unfollowed_at: string | null
}

type MaterialNotificationContextRow = {
  child_name?: string | null
  week_number?: number | null
  title?: string | null
  personalization_reasons?: unknown
  estimated_minutes?: number | null
  serial_episode_number?: number | null
  serial_arc_title_zh?: string | null
  exam_sprint_active?: boolean | null
  exam_label?: string | null
  parent_line_user_id?: string | null
  parent_line_is_friend?: boolean | null
  parent_line_unfollowed_at?: string | null
  child_line_user_id?: string | null
  child_line_is_friend?: boolean | null
  child_line_unfollowed_at?: string | null
}

export function materialAccessToken(deliveryId: string, secret: string): string {
  if (secret.length < 32) throw new Error('MATERIAL_LINK_SECRET must contain at least 32 characters')
  return createHmac('sha256', secret).update(`material-access/v1/${deliveryId}`).digest('base64url')
}

export function materialAccessTokenHash(token: string): string {
  return createHmac('sha256', 'paper-english/material-token-hash/v1').update(token).digest('hex')
}

export function buildMaterialReadyEmailHtml(link: string): string {
  const safeLink = link.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>本週紙屬英文教材準備好了</title></head>
<body style="margin:0;background:#f4f0e6;color:#24382f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans TC',sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fffdf7;border:1px solid #ded7c7;border-radius:16px;overflow:hidden"><tr><td style="background:#173f35;padding:24px 32px;color:#fffdf7;font-family:Georgia,'Noto Serif TC',serif;font-size:26px;font-weight:700">紙屬英文</td></tr><tr><td style="padding:36px 32px"><h1 style="margin:0 0 16px;font-size:24px;line-height:1.4">本週紙屬英文教材準備好了</h1><p style="margin:0 0 12px;font-size:16px;line-height:1.8">孩子的本週教材已經完成，可以開始使用。</p><p style="margin:0 0 16px;font-size:15px;line-height:1.8;color:#47574e">今天先安排約 10 分鐘，可分次完成。也可以直接在網頁上閱讀與作答。</p><p style="margin:28px 0;text-align:center"><a href="${safeLink}" style="display:inline-block;background:#c96c43;color:#fff;text-decoration:none;font-size:16px;font-weight:700;padding:14px 26px;border-radius:999px">查看本週教材</a></p><p style="margin:24px 0 0;padding-top:20px;border-top:1px solid #e5dfd2;font-size:14px;line-height:1.7;color:#617068">你也可以登入紙屬英文查看過去教材與學習紀錄。</p></td></tr></table></td></tr></table></body></html>`
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }, operation: string): T {
  if (result.error) throw new Error(`${operation}: ${result.error.message}`)
  if (result.data === null) throw new Error(`${operation}: empty response`)
  return result.data
}

async function lookupNotificationContext(
  client: WorkerClient,
  claim: MaterialEmailClaim,
): Promise<MaterialNotificationContextRow | null> {
  try {
    const result = await client.rpc('worker_get_material_notification_context', {
      p_material_id: claim.material_id,
      p_child_id: claim.child_id,
      p_parent_id: claim.parent_id,
    })
    if (result.error || !Array.isArray(result.data) || result.data.length === 0) return null
    const row = result.data[0] as Partial<MaterialNotificationContextRow> | undefined
    if (!row || typeof row !== 'object') return null
    return row
  } catch {
    return null
  }
}

async function lookupLineBinding(
  client: WorkerClient,
  parentId: string,
): Promise<ParentLineBindingRow | null> {
  try {
    const result = await client.rpc('worker_get_parent_line_binding', { p_parent_id: parentId })
    if (result.error || !Array.isArray(result.data)) return null
    const row = result.data[0] as Partial<ParentLineBindingRow> | undefined
    if (!row || typeof row.line_user_id !== 'string' || !row.line_user_id.trim()) return null
    return {
      line_user_id: row.line_user_id,
      is_friend: row.is_friend === true,
      unfollowed_at: typeof row.unfollowed_at === 'string' ? row.unfollowed_at : null,
    }
  } catch {
    return null
  }
}

async function recordLinePushResult(
  client: WorkerClient,
  deliveryId: string,
  status: 'sent' | 'failed' | 'skipped',
  error?: string,
): Promise<void> {
  try {
    await client.rpc('worker_record_material_line_push_result', {
      p_delivery_id: deliveryId,
      p_status: status,
      p_error: error ? error.slice(0, 1000) : null,
    })
  } catch {
    console.warn('[AUDIT] material_line_push_status_record_failed', { deliveryId, status })
  }
}

async function recordChildLinePushResult(
  client: WorkerClient,
  deliveryId: string,
  status: 'sent' | 'failed' | 'skipped',
  error?: string,
): Promise<void> {
  try {
    await client.rpc('worker_record_child_line_push_result', {
      p_delivery_id: deliveryId,
      p_status: status,
      p_error: error ? error.slice(0, 1000) : null,
    })
  } catch {
    console.warn('[AUDIT] material_child_line_push_status_record_failed', { deliveryId, status })
  }
}

function toPushDetails(
  ctx: MaterialNotificationContextRow | null,
  siteUrl: string,
  childLineDelivered: boolean,
): MaterialReadyPushDetails {
  const rawReasons = Array.isArray(ctx?.personalization_reasons)
    ? ctx.personalization_reasons.filter((item): item is string => typeof item === 'string')
    : []
  const epRaw = ctx?.serial_episode_number
  const serialEpisodeNumber = epRaw === 1 || epRaw === 2 || epRaw === 3 ? epRaw : null

  return {
    childName: ctx?.child_name ?? null,
    weekNumber: typeof ctx?.week_number === 'number' ? ctx.week_number : null,
    title: ctx?.title ?? null,
    reasons: rawReasons,
    estimatedMinutes: typeof ctx?.estimated_minutes === 'number' ? ctx.estimated_minutes : null,
    serialEpisodeNumber,
    serialArcTitleZh: ctx?.serial_arc_title_zh ?? null,
    examSprintActive: Boolean(ctx?.exam_sprint_active),
    examLabel: ctx?.exam_label ?? null,
    childLineDelivered,
    siteUrl,
  }
}

export async function dispatchMaterialEmails(
  client: WorkerClient,
  workerId: string,
  environment: MaterialEmailEnvironment,
  emailProvider: TransactionalEmailProvider,
  limit = 10,
  options: DispatchMaterialEmailsOptions = {},
): Promise<DispatchMaterialEmailsResult> {
  if (!options.ignoreQuietHours) {
    const windowEval = evaluateNotificationWindow(options.now)
    if (!windowEval.withinWindow) {
      return {
        claimed: 0,
        sent: 0,
        failed: 0,
        skippedQuietHours: true,
        nextWindowAt: windowEval.nextWindowAt ?? undefined,
        taipeiTime: windowEval.taipeiTime,
      }
    }
  }

  const claims = unwrap(await client.rpc('worker_claim_material_email_deliveries', {
    p_worker_id: workerId, p_limit: limit, p_lease_seconds: 300, p_max_attempts: 5,
  }), 'claim material email deliveries') as MaterialEmailClaim[]
  let sent = 0
  let failed = 0
  const baseSiteUrl = environment.siteUrl.replace(/\/$/, '')

  for (const claim of claims) {
    let providerAccepted = false
    let maxAttemptsForFailure = 5
    try {
      const token = materialAccessToken(claim.delivery_id, environment.materialLinkSecret)
      const tokenReady = unwrap(await client.rpc('worker_set_material_email_token', {
        p_delivery_id: claim.delivery_id, p_worker_id: workerId, p_token_hash: materialAccessTokenHash(token),
      }), 'store material access token') as boolean
      if (!tokenReady) throw new Error('delivery claim no longer owns token provisioning')
      const link = `${baseSiteUrl}/material?t=${encodeURIComponent(token)}`

      const ctx = environment.lineAccessToken
        ? await lookupNotificationContext(client, claim)
        : null

      const lineBinding: ParentLineBindingRow | null =
        ctx && typeof ctx.parent_line_user_id === 'string' && ctx.parent_line_user_id.trim()
          ? {
              line_user_id: ctx.parent_line_user_id,
              is_friend: ctx.parent_line_is_friend === true,
              unfollowed_at: typeof ctx.parent_line_unfollowed_at === 'string' ? ctx.parent_line_unfollowed_at : null,
            }
          : environment.lineAccessToken
            ? await lookupLineBinding(client, claim.parent_id)
            : null

      const canPushLine = Boolean(
        environment.lineAccessToken &&
        lineBinding &&
        lineBinding.is_friend &&
        !lineBinding.unfollowed_at,
      )

      const canPushChildLine = Boolean(
        environment.lineAccessToken &&
        ctx &&
        typeof ctx.child_line_user_id === 'string' &&
        ctx.child_line_user_id.trim() &&
        ctx.child_line_is_friend === true &&
        !ctx.child_line_unfollowed_at,
      )

      let childLineDelivered = false
      if (canPushChildLine && environment.lineAccessToken && ctx?.child_line_user_id) {
        try {
          const childToken = generateChildLineAccessToken()
          const childTokenHash = hashChildLineAccessToken(childToken)
          const issued = unwrap(await client.rpc('service_issue_child_line_access_token', {
            p_child_id: claim.child_id,
            p_line_user_id: ctx.child_line_user_id,
            p_token_hash: childTokenHash,
            p_material_id: claim.material_id,
            p_ttl_days: 90,
          }), 'issue child line access token') as boolean
          if (!issued) {
            throw new Error('child_line_token_issue_rejected')
          }
          const studyLink = `${baseSiteUrl}/study/${encodeURIComponent(claim.material_id)}?t=${encodeURIComponent(childToken)}`
          await sendChildLineMaterialReadyPush({
            accessToken: environment.lineAccessToken,
            lineUserId: ctx.child_line_user_id,
            studyLink,
            details: toPushDetails(ctx, baseSiteUrl, false),
          })
          await recordChildLinePushResult(client, claim.delivery_id, 'sent')
          childLineDelivered = true
        } catch (childLineError) {
          const childLineMessage = childLineError instanceof Error ? childLineError.message : String(childLineError)
          await recordChildLinePushResult(client, claim.delivery_id, 'failed', childLineMessage)
          console.error('[AUDIT] material_child_line_push_failed', {
            deliveryId: claim.delivery_id,
            attempt: claim.attempt_count,
            error: childLineMessage,
          })
        }
      } else if (environment.lineAccessToken && ctx && ctx.child_line_user_id !== undefined) {
        await recordChildLinePushResult(
          client,
          claim.delivery_id,
          'skipped',
          ctx.child_line_user_id ? 'child_line_not_friend' : 'no_child_line_binding',
        )
      }

      const parentDetails = toPushDetails(ctx, baseSiteUrl, childLineDelivered)

      let providerMessageId: string | null = null
      if (isSyntheticLineEmail(claim.recipient_email)) {
        if (!canPushLine || !environment.lineAccessToken || !lineBinding) {
          maxAttemptsForFailure = 1
          await recordLinePushResult(
            client,
            claim.delivery_id,
            'skipped',
            'no_deliverable_line_binding_for_synthetic_email',
          )
          throw new Error('no_deliverable_line_binding_for_synthetic_email')
        }
        try {
          await sendLineMaterialReadyPush({
            accessToken: environment.lineAccessToken,
            lineUserId: lineBinding.line_user_id,
            link,
            details: parentDetails,
          })
          await recordLinePushResult(client, claim.delivery_id, 'sent')
        } catch (lineError) {
          const lineMessage = lineError instanceof Error ? lineError.message : String(lineError)
          await recordLinePushResult(client, claim.delivery_id, 'failed', lineMessage)
          throw lineError
        }
        providerAccepted = true
        providerMessageId = 'line-push'
      } else {
        const sendReady = unwrap(await client.rpc('worker_begin_material_email_send', {
          p_delivery_id: claim.delivery_id, p_worker_id: workerId,
        }), 'begin material email send') as boolean
        if (!sendReady) throw new Error('delivery claim could not enter SMTP send state')
        const result = await emailProvider.send({
          from: environment.emailFrom,
          to: claim.recipient_email,
          subject: '本週紙屬英文教材準備好了',
          html: buildMaterialReadyEmailHtml(link),
          idempotencyKey: `material-ready/${claim.delivery_id}`,
        })
        providerAccepted = true
        providerMessageId = result.messageId ?? null

        if (canPushLine && environment.lineAccessToken && lineBinding) {
          try {
            await sendLineMaterialReadyPush({
              accessToken: environment.lineAccessToken,
              lineUserId: lineBinding.line_user_id,
              link,
              details: parentDetails,
            })
            await recordLinePushResult(client, claim.delivery_id, 'sent')
          } catch (lineError) {
            const lineMessage = lineError instanceof Error ? lineError.message : String(lineError)
            await recordLinePushResult(client, claim.delivery_id, 'failed', lineMessage)
            console.error('[AUDIT] material_line_push_failed', {
              deliveryId: claim.delivery_id,
              attempt: claim.attempt_count,
              error: lineMessage,
            })
          }
        }
      }

      let completed = false
      let completionError: unknown
      for (let completionAttempt = 0; completionAttempt < 3 && !completed; completionAttempt++) {
        try {
          completed = unwrap(await client.rpc('worker_complete_material_email_delivery', {
            p_delivery_id: claim.delivery_id, p_worker_id: workerId, p_provider_message_id: providerMessageId,
          }), 'complete material email delivery') as boolean
        } catch (error) {
          completionError = error
        }
      }
      if (completionError && !completed) throw completionError
      if (!completed) throw new Error('delivery claim could not record success')
      sent++
    } catch (error) {
      failed++
      const message = error instanceof Error ? error.message : String(error)
      if (!providerAccepted) {
        await client.rpc('worker_fail_material_email_delivery', {
          p_delivery_id: claim.delivery_id, p_worker_id: workerId, p_error: message.slice(0, 2000), p_max_attempts: maxAttemptsForFailure,
        })
      }
      console.error('[AUDIT] material_email_failed', { deliveryId: claim.delivery_id, attempt: claim.attempt_count, error: message })
    }
  }
  return { claimed: claims.length, sent, failed }
}
