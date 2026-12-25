import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  CHILD_BIND_CODE_TTL_SECONDS,
  CHILD_BIND_LOCKOUT_MS,
  CHILD_BIND_MAX_FAILED_ATTEMPTS,
  LINE_OA_ADD_FRIEND_URL,
  buildChildBindLineShareUrl,
  extractSixDigitBindCode,
  generateChildBindCode,
  generateChildLineAccessToken,
  hashChildBindCode,
  hashChildLineAccessToken,
} from '../_shared/child-line-binding.ts'
import {
  DEFAULT_SITE_URL,
  buildChildBindErrorFlexMessage,
  buildChildBindPromptFlexMessage,
  buildChildBindSuccessFlexMessage,
  buildChildModeDeskFlexMessage,
  buildChildWelcomeBackFlexMessage,
  buildParentChildBindCodeFlexMessage,
  buildParentChildBoundNoticeFlexMessage,
  buildParentChooseChildBindFlexMessage,
  buildUnboundWelcomeFlexMessage,
  buildWelcomeFlexMessage,
  getLineMessagingConfig,
  sendLinePush,
  sendLineReply,
  verifyLineSignature,
} from '../_shared/line.ts'
import {
  EMPTY_CHAT_STATE,
  decideLineStickerTurn,
  decideLineTextTurn,
  extendMuteState,
  isChatMuted,
  type ChatState,
} from '../_shared/line-conversation.ts'

type LineWebhookEvent = {
  type?: string
  replyToken?: string
  source?: {
    type?: string
    userId?: string
  }
  message?: {
    type?: string
    text?: string
  }
}

type LineWebhookPayload = {
  events?: LineWebhookEvent[]
}

type ExtendedChatState = ChatState & {
  pendingAction: 'awaiting_child_bind_code' | null
  pendingActionExpiresAt: string | null
  bindFailedAttempts: number
  bindLockedUntil: string | null
}

const EMPTY_EXTENDED_STATE: ExtendedChatState = {
  ...EMPTY_CHAT_STATE,
  pendingAction: null,
  pendingActionExpiresAt: null,
  bindFailedAttempts: 0,
  bindLockedUntil: null,
}

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  })
}

async function loadChatState(
  adminClient: ReturnType<typeof createClient>,
  lineUserId: string,
): Promise<ExtendedChatState> {
  try {
    const { data, error } = await adminClient
      .from('line_chat_states')
      .select('muted_until, consecutive_fallbacks, last_fallback_at, pending_action, pending_action_expires_at, bind_failed_attempts, bind_locked_until')
      .eq('line_user_id', lineUserId)
      .maybeSingle()

    if (error || !data) return EMPTY_EXTENDED_STATE
    return {
      mutedUntil: data.muted_until ?? null,
      consecutiveFallbacks: typeof data.consecutive_fallbacks === 'number' ? data.consecutive_fallbacks : 0,
      lastFallbackAt: data.last_fallback_at ?? null,
      pendingAction: data.pending_action === 'awaiting_child_bind_code' ? 'awaiting_child_bind_code' : null,
      pendingActionExpiresAt: data.pending_action_expires_at ?? null,
      bindFailedAttempts: typeof data.bind_failed_attempts === 'number' ? data.bind_failed_attempts : 0,
      bindLockedUntil: data.bind_locked_until ?? null,
    }
  } catch {
    return EMPTY_EXTENDED_STATE
  }
}

async function saveChatState(
  adminClient: ReturnType<typeof createClient>,
  lineUserId: string,
  state: Partial<ExtendedChatState> & ChatState,
  lastIntent?: string,
): Promise<void> {
  try {
    await adminClient
      .from('line_chat_states')
      .upsert(
        {
          line_user_id: lineUserId,
          muted_until: state.mutedUntil,
          consecutive_fallbacks: state.consecutiveFallbacks,
          last_fallback_at: state.lastFallbackAt,
          ...(state.pendingAction !== undefined ? { pending_action: state.pendingAction } : {}),
          ...(state.pendingActionExpiresAt !== undefined ? { pending_action_expires_at: state.pendingActionExpiresAt } : {}),
          ...(state.bindFailedAttempts !== undefined ? { bind_failed_attempts: state.bindFailedAttempts } : {}),
          ...(state.bindLockedUntil !== undefined ? { bind_locked_until: state.bindLockedUntil } : {}),
          ...(lastIntent ? { last_intent: lastIntent } : {}),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'line_user_id' },
      )
  } catch {
    console.warn('[line-webhook] failed to persist line_chat_states')
  }
}

async function fetchLineDisplayName(accessToken: string, lineUserId: string): Promise<string | null> {
  try {
    const res = await fetch(`https://api.line.me/v2/bot/profile/${encodeURIComponent(lineUserId)}`, {
      headers: { authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return null
    const data = await res.json() as { displayName?: unknown }
    return typeof data.displayName === 'string' && data.displayName.trim() ? data.displayName.trim() : null
  } catch {
    return null
  }
}

async function issueChildStudyUrl({
  adminClient,
  siteUrl,
  childId,
  lineUserId,
  materialId,
  ttlDays = 30,
}: {
  adminClient: ReturnType<typeof createClient>
  siteUrl: string
  childId: string
  lineUserId: string
  materialId?: string | null
  ttlDays?: number
}): Promise<string> {
  const rawToken = generateChildLineAccessToken()
  const tokenHash = await hashChildLineAccessToken(rawToken)
  const { data: ok } = await adminClient.rpc('service_issue_child_line_access_token', {
    p_child_id: childId,
    p_line_user_id: lineUserId,
    p_token_hash: tokenHash,
    p_material_id: materialId ?? null,
    p_ttl_days: ttlDays,
  })
  if (!ok) {
    return `${siteUrl}/study`
  }
  const path = materialId ? `/study/${encodeURIComponent(materialId)}` : '/study'
  return `${siteUrl}${path}?t=${encodeURIComponent(rawToken)}`
}

async function getLatestChildMaterial(
  adminClient: ReturnType<typeof createClient>,
  childId: string,
): Promise<{ materialId: string | null; title: string | null }> {
  try {
    const { data, error } = await adminClient.rpc('study_desk_list_materials', { p_child_id: childId })
    if (error || !Array.isArray(data) || data.length === 0) {
      return { materialId: null, title: null }
    }
    const latest = data[0] as { material_id?: string; title?: string }
    return {
      materialId: typeof latest.material_id === 'string' ? latest.material_id : null,
      title: typeof latest.title === 'string' ? latest.title : null,
    }
  } catch {
    return { materialId: null, title: null }
  }
}

function isChildBindTrigger(text: string): boolean {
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

function parseParentBindCodeRequest(text: string): { matched: boolean; targetChildName: string | null } {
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
    compact === '孩子綁定碼'
  ) {
    return { matched: true, targetChildName: null }
  }
  return { matched: false, targetChildName: null }
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) return json(503, { error: 'server_not_configured' })

  let msgConfig: { channelId?: string; channelSecret: string; channelAccessToken: string }
  try {
    msgConfig = getLineMessagingConfig()
  } catch {
    return json(503, { error: 'line_messaging_not_configured' })
  }

  const rawBody = await request.text()
  const signature = request.headers.get('x-line-signature')
  const isValid = await verifyLineSignature(rawBody, signature, msgConfig.channelSecret)
  if (!isValid) {
    return json(401, { error: 'invalid_signature' })
  }

  let payload: LineWebhookPayload
  try {
    payload = rawBody ? (JSON.parse(rawBody) as LineWebhookPayload) : {}
  } catch {
    return json(400, { error: 'invalid_json' })
  }

  const events = Array.isArray(payload.events) ? payload.events : []
  if (events.length === 0) {
    return json(200, { ok: true })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const siteUrl = (Deno.env.get('PUBLIC_SITE_URL') ?? DEFAULT_SITE_URL).replace(/\/$/, '')

  for (const event of events) {
    const lineUserId = event.source?.userId?.trim()
    if (!lineUserId) continue

    if (event.type === 'follow') {
      const [{ data: parentBinding }, { data: childBinding }] = await Promise.all([
        adminClient
          .from('parent_line_bindings')
          .select('parent_id')
          .eq('line_user_id', lineUserId)
          .maybeSingle(),
        adminClient
          .from('child_line_bindings')
          .select('child_id, children!inner(display_name, is_active)')
          .eq('line_user_id', lineUserId)
          .maybeSingle(),
      ])

      if (childBinding?.child_id) {
        await adminClient
          .from('child_line_bindings')
          .update({ is_friend: true, unfollowed_at: null })
          .eq('line_user_id', lineUserId)

        if (event.replyToken) {
          const childRel = Array.isArray(childBinding.children)
            ? childBinding.children[0]
            : childBinding.children
          const childName = childRel?.display_name ?? '同學'
          const latest = await getLatestChildMaterial(adminClient, childBinding.child_id)
          const studyUrl = await issueChildStudyUrl({
            adminClient,
            siteUrl,
            childId: childBinding.child_id,
            lineUserId,
            materialId: latest.materialId,
          })
          try {
            await sendLineReply({
              accessToken: msgConfig.channelAccessToken,
              replyToken: event.replyToken,
              messages: [buildChildWelcomeBackFlexMessage({ childName, studyUrl, siteUrl })],
            })
          } catch {
            console.warn('[line-webhook] child welcome back reply failed')
          }
        }
        continue
      }

      const isParentLinked = Boolean(parentBinding?.parent_id)
      if (isParentLinked) {
        await adminClient
          .from('parent_line_bindings')
          .update({ is_friend: true, unfollowed_at: null })
          .eq('line_user_id', lineUserId)
      }

      if (event.replyToken) {
        try {
          await sendLineReply({
            accessToken: msgConfig.channelAccessToken,
            replyToken: event.replyToken,
            messages: [
              isParentLinked ? buildWelcomeFlexMessage(siteUrl) : buildUnboundWelcomeFlexMessage(siteUrl),
            ],
          })
        } catch {
          console.warn('[line-webhook] welcome reply failed')
        }
      }
      continue
    }

    if (event.type === 'unfollow') {
      const nowIso = new Date().toISOString()
      await Promise.all([
        adminClient
          .from('parent_line_bindings')
          .update({ is_friend: false, unfollowed_at: nowIso })
          .eq('line_user_id', lineUserId),
        adminClient
          .from('child_line_bindings')
          .update({ is_friend: false, unfollowed_at: nowIso })
          .eq('line_user_id', lineUserId),
      ])
      continue
    }

    if (event.type === 'message') {
      const messageType = event.message?.type
      const now = new Date()
      const [{ data: parentBinding }, { data: childBinding }, state] = await Promise.all([
        adminClient
          .from('parent_line_bindings')
          .select('parent_id, line_display_name')
          .eq('line_user_id', lineUserId)
          .maybeSingle(),
        adminClient
          .from('child_line_bindings')
          .select('child_id, parent_id, children!inner(display_name, is_active)')
          .eq('line_user_id', lineUserId)
          .maybeSingle(),
        loadChatState(adminClient, lineUserId),
      ])

      // Branch 1: Bound Child LINE -> Strict Child Mode (never show parent links/options)
      if (childBinding?.child_id) {
        if (event.replyToken) {
          const childRel = Array.isArray(childBinding.children)
            ? childBinding.children[0]
            : childBinding.children
          const childName = childRel?.display_name ?? '同學'
          const latest = await getLatestChildMaterial(adminClient, childBinding.child_id)
          const studyUrl = await issueChildStudyUrl({
            adminClient,
            siteUrl,
            childId: childBinding.child_id,
            lineUserId,
            materialId: latest.materialId,
          })
          try {
            await sendLineReply({
              accessToken: msgConfig.channelAccessToken,
              replyToken: event.replyToken,
              messages: [buildChildModeDeskFlexMessage({
                childName,
                studyUrl,
                latestMaterialTitle: latest.title,
                siteUrl,
              })],
            })
          } catch {
            console.warn('[line-webhook] child mode reply failed')
          }
        }
        continue
      }

      const isLinked = Boolean(parentBinding?.parent_id)
      const displayName = parentBinding?.line_display_name ?? null

      if (messageType === 'text') {
        const messageText = event.message?.text ?? ''

        // Branch 2a: Child clicked "我是小孩，要綁定帳號"
        if (isChildBindTrigger(messageText)) {
          if (isLinked) {
            if (event.replyToken) {
              try {
                await sendLineReply({
                  accessToken: msgConfig.channelAccessToken,
                  replyToken: event.replyToken,
                  messages: [buildChildBindErrorFlexMessage('parent_conflict', siteUrl)],
                })
              } catch {
                console.warn('[line-webhook] parent conflict reply failed')
              }
            }
            continue
          }

          await saveChatState(adminClient, lineUserId, {
            ...state,
            pendingAction: 'awaiting_child_bind_code',
            pendingActionExpiresAt: new Date(now.getTime() + CHILD_BIND_CODE_TTL_SECONDS * 1000).toISOString(),
          }, 'child_bind_prompt')

          if (event.replyToken) {
            try {
              await sendLineReply({
                accessToken: msgConfig.channelAccessToken,
                replyToken: event.replyToken,
                messages: [buildChildBindPromptFlexMessage(siteUrl)],
              })
            } catch {
              console.warn('[line-webhook] child bind prompt reply failed')
            }
          }
          continue
        }

        // Branch 2b: User entered a 6-digit child bind code
        const sixDigitCode = extractSixDigitBindCode(messageText)
        if (sixDigitCode) {
          if (isLinked) {
            if (event.replyToken) {
              try {
                await sendLineReply({
                  accessToken: msgConfig.channelAccessToken,
                  replyToken: event.replyToken,
                  messages: [buildChildBindErrorFlexMessage('parent_conflict', siteUrl)],
                })
              } catch {
                console.warn('[line-webhook] parent code conflict reply failed')
              }
            }
            continue
          }

          const lockedUntilMs = state.bindLockedUntil ? Date.parse(state.bindLockedUntil) : NaN
          if (Number.isFinite(lockedUntilMs) && lockedUntilMs > now.getTime()) {
            if (event.replyToken) {
              try {
                await sendLineReply({
                  accessToken: msgConfig.channelAccessToken,
                  replyToken: event.replyToken,
                  messages: [buildChildBindErrorFlexMessage('locked', siteUrl)],
                })
              } catch {
                console.warn('[line-webhook] bind locked reply failed')
              }
            }
            continue
          }

          const codeHash = await hashChildBindCode(sixDigitCode)
          const childDisplayName = await fetchLineDisplayName(msgConfig.channelAccessToken, lineUserId)
          const { data: redeemRaw, error: redeemError } = await adminClient.rpc('service_redeem_child_bind_code', {
            p_line_user_id: lineUserId,
            p_code_hash: codeHash,
            p_line_display_name: childDisplayName,
          })

          const redeem = (redeemRaw && typeof redeemRaw === 'object' ? redeemRaw : {}) as {
            ok?: boolean
            error?: string
            child_id?: string
            parent_id?: string
            child_name?: string
            latest_material_id?: string | null
            latest_material_title?: string | null
          }

          if (redeemError || !redeem.ok || !redeem.child_id || !redeem.parent_id) {
            const errCode = redeem.error ?? 'CODE_INVALID_OR_EXPIRED'
            if (errCode === 'PARENT_ACCOUNT_CONFLICT') {
              if (event.replyToken) {
                try {
                  await sendLineReply({
                    accessToken: msgConfig.channelAccessToken,
                    replyToken: event.replyToken,
                    messages: [buildChildBindErrorFlexMessage('parent_conflict', siteUrl)],
                  })
                } catch {
                  console.warn('[line-webhook] parent conflict reply failed')
                }
              }
              continue
            }

            if (errCode === 'CHILD_INACTIVE') {
              await saveChatState(adminClient, lineUserId, {
                ...state,
                pendingAction: null,
                pendingActionExpiresAt: null,
              }, 'child_bind_inactive')
              if (event.replyToken) {
                try {
                  await sendLineReply({
                    accessToken: msgConfig.channelAccessToken,
                    replyToken: event.replyToken,
                    messages: [buildChildBindErrorFlexMessage('inactive', siteUrl)],
                  })
                } catch {
                  console.warn('[line-webhook] bind inactive reply failed')
                }
              }
              continue
            }

            const nextAttempts = state.bindFailedAttempts + 1
            const reachedLockout = nextAttempts >= CHILD_BIND_MAX_FAILED_ATTEMPTS
            await saveChatState(adminClient, lineUserId, {
              ...state,
              bindFailedAttempts: reachedLockout ? 0 : nextAttempts,
              bindLockedUntil: reachedLockout
                ? new Date(now.getTime() + CHILD_BIND_LOCKOUT_MS).toISOString()
                : null,
            }, 'child_bind_failed')

            if (event.replyToken) {
              try {
                await sendLineReply({
                  accessToken: msgConfig.channelAccessToken,
                  replyToken: event.replyToken,
                  messages: [buildChildBindErrorFlexMessage(reachedLockout ? 'locked' : 'invalid_code', siteUrl)],
                })
              } catch {
                console.warn('[line-webhook] invalid bind code reply failed')
              }
            }
            continue
          }

          await saveChatState(adminClient, lineUserId, {
            ...state,
            pendingAction: null,
            pendingActionExpiresAt: null,
            bindFailedAttempts: 0,
            bindLockedUntil: null,
          }, 'child_bind_success')

          const studyUrl = await issueChildStudyUrl({
            adminClient,
            siteUrl,
            childId: redeem.child_id,
            lineUserId,
            materialId: redeem.latest_material_id ?? null,
            ttlDays: 90,
          })
          const boundChildName = redeem.child_name?.trim() || '同學'

          if (event.replyToken) {
            try {
              await sendLineReply({
                accessToken: msgConfig.channelAccessToken,
                replyToken: event.replyToken,
                messages: [buildChildBindSuccessFlexMessage({
                  childName: boundChildName,
                  studyUrl,
                  latestMaterialTitle: redeem.latest_material_title ?? null,
                  siteUrl,
                })],
              })
            } catch {
              console.warn('[line-webhook] child bind success reply failed')
            }
          }

          // Best-effort confirmation push to parent LINE
          try {
            const { data: parentLine } = await adminClient
              .from('parent_line_bindings')
              .select('line_user_id, is_friend, unfollowed_at')
              .eq('parent_id', redeem.parent_id)
              .maybeSingle()
            if (parentLine?.line_user_id && parentLine.is_friend && !parentLine.unfollowed_at) {
              await sendLinePush({
                accessToken: msgConfig.channelAccessToken,
                to: parentLine.line_user_id,
                messages: [buildParentChildBoundNoticeFlexMessage({
                  childName: boundChildName,
                  childLineDisplayName: childDisplayName,
                  siteUrl,
                })],
              })
            }
          } catch {
            console.warn('[line-webhook] parent bound confirmation push failed')
          }
          continue
        }

        // Branch 3: Linked Parent requesting Child Bind Code directly in OA
        const parentBindReq = parseParentBindCodeRequest(messageText)
        if (isLinked && parentBindReq.matched && parentBinding?.parent_id) {
          const { data: childrenRows } = await adminClient
            .from('children')
            .select('id, display_name')
            .eq('parent_id', parentBinding.parent_id)
            .eq('is_active', true)
            .order('created_at', { ascending: true })

          const activeChildren = Array.isArray(childrenRows) ? childrenRows : []
          if (activeChildren.length === 1 || parentBindReq.targetChildName) {
            const matchedChild = parentBindReq.targetChildName
              ? activeChildren.find((c) => c.display_name.trim() === parentBindReq.targetChildName) ?? activeChildren[0]
              : activeChildren[0]

            if (matchedChild) {
              const code = generateChildBindCode()
              const codeHash = await hashChildBindCode(code)
              await adminClient.rpc('service_create_child_bind_code', {
                p_parent_id: parentBinding.parent_id,
                p_child_id: matchedChild.id,
                p_code_hash: codeHash,
                p_ttl_seconds: CHILD_BIND_CODE_TTL_SECONDS,
              })
              const lineShareUrl = buildChildBindLineShareUrl(matchedChild.display_name, code, LINE_OA_ADD_FRIEND_URL)
              if (event.replyToken) {
                try {
                  await sendLineReply({
                    accessToken: msgConfig.channelAccessToken,
                    replyToken: event.replyToken,
                    messages: [buildParentChildBindCodeFlexMessage({
                      childName: matchedChild.display_name,
                      code,
                      lineShareUrl,
                      siteUrl,
                    })],
                  })
                } catch {
                  console.warn('[line-webhook] parent bind code reply failed')
                }
              }
              continue
            }
          } else if (activeChildren.length > 1) {
            if (event.replyToken) {
              try {
                await sendLineReply({
                  accessToken: msgConfig.channelAccessToken,
                  replyToken: event.replyToken,
                  messages: [buildParentChooseChildBindFlexMessage({
                    children: activeChildren.map((c) => ({ id: c.id, name: c.display_name })),
                    siteUrl,
                  })],
                })
              } catch {
                console.warn('[line-webhook] choose child bind reply failed')
              }
            }
            continue
          }
        }

        // Branch 4: Normal Parent / Unbound Visitor Conversation
        const decision = decideLineTextTurn({
          text: messageText,
          state,
          now,
          siteUrl,
          isLinked,
          displayName,
        })

        await saveChatState(adminClient, lineUserId, decision.nextState, decision.intent)

        if (decision.logUnmatched) {
          try {
            await adminClient.from('line_unmatched_messages').insert({
              line_user_id: lineUserId,
              message_text: messageText.slice(0, 500),
              reason: decision.logUnmatched.reason,
              top_intent: decision.logUnmatched.topIntent,
              score: decision.logUnmatched.score,
            })
          } catch {
            console.warn('[line-webhook] failed to insert line_unmatched_messages')
          }
        }

        if (decision.reply && event.replyToken) {
          try {
            await sendLineReply({
              accessToken: msgConfig.channelAccessToken,
              replyToken: event.replyToken,
              messages: [decision.reply],
            })
          } catch {
            console.warn('[line-webhook] text reply failed')
          }
        }
        continue
      }

      if (messageType === 'sticker') {
        const stickerDecision = decideLineStickerTurn({
          state,
          now,
          siteUrl,
          displayName,
        })
        await saveChatState(adminClient, lineUserId, stickerDecision.nextState, 'sticker')

        if (stickerDecision.reply && event.replyToken) {
          try {
            await sendLineReply({
              accessToken: msgConfig.channelAccessToken,
              replyToken: event.replyToken,
              messages: [stickerDecision.reply],
            })
          } catch {
            console.warn('[line-webhook] sticker reply failed')
          }
        }
        continue
      }

      if (isChatMuted(state, now.getTime())) {
        await saveChatState(adminClient, lineUserId, extendMuteState(state, now.getTime()), messageType)
      }
    }
  }

  return json(200, { ok: true })
})
