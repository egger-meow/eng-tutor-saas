import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  DEFAULT_SITE_URL,
  buildUnboundWelcomeFlexMessage,
  buildWelcomeFlexMessage,
  getLineMessagingConfig,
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
): Promise<ChatState> {
  try {
    const { data, error } = await adminClient
      .from('line_chat_states')
      .select('muted_until, consecutive_fallbacks, last_fallback_at')
      .eq('line_user_id', lineUserId)
      .maybeSingle()

    if (error || !data) return EMPTY_CHAT_STATE
    return {
      mutedUntil: data.muted_until ?? null,
      consecutiveFallbacks: typeof data.consecutive_fallbacks === 'number' ? data.consecutive_fallbacks : 0,
      lastFallbackAt: data.last_fallback_at ?? null,
    }
  } catch {
    return EMPTY_CHAT_STATE
  }
}

async function saveChatState(
  adminClient: ReturnType<typeof createClient>,
  lineUserId: string,
  state: ChatState,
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
          ...(lastIntent ? { last_intent: lastIntent } : {}),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'line_user_id' },
      )
  } catch {
    console.warn('[line-webhook] failed to persist line_chat_states')
  }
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
    // LINE Developers "Verify" button sends empty events array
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
      const { data: binding } = await adminClient
        .from('parent_line_bindings')
        .select('parent_id')
        .eq('line_user_id', lineUserId)
        .maybeSingle()

      const isLinked = Boolean(binding?.parent_id)
      if (isLinked) {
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
              isLinked ? buildWelcomeFlexMessage(siteUrl) : buildUnboundWelcomeFlexMessage(siteUrl),
            ],
          })
        } catch {
          console.warn('[line-webhook] welcome reply failed')
        }
      }
      continue
    }

    if (event.type === 'unfollow') {
      await adminClient
        .from('parent_line_bindings')
        .update({ is_friend: false, unfollowed_at: new Date().toISOString() })
        .eq('line_user_id', lineUserId)
      continue
    }

    if (event.type === 'message') {
      const messageType = event.message?.type
      const now = new Date()
      const [{ data: binding }, state] = await Promise.all([
        adminClient
          .from('parent_line_bindings')
          .select('parent_id, line_display_name')
          .eq('line_user_id', lineUserId)
          .maybeSingle(),
        loadChatState(adminClient, lineUserId),
      ])

      const isLinked = Boolean(binding?.parent_id)
      const displayName = binding?.line_display_name ?? null

      if (messageType === 'text') {
        const messageText = event.message?.text ?? ''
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

      // For image / other media messages: if muted (talking to human), slide the mute window silently
      if (isChatMuted(state, now.getTime())) {
        await saveChatState(adminClient, lineUserId, extendMuteState(state, now.getTime()), messageType)
      }
    }
  }

  return json(200, { ok: true })
})
