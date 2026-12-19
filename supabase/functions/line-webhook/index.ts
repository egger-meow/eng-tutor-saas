import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import {
  DEFAULT_SITE_URL,
  buildUnboundWelcomeFlexMessage,
  buildWelcomeFlexMessage,
  getLineMessagingConfig,
  resolveLineTextReply,
  sendLineReply,
  verifyLineSignature,
} from '../_shared/line.ts'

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

    if (event.type === 'message' && event.message?.type === 'text' && event.replyToken) {
      const { data: binding } = await adminClient
        .from('parent_line_bindings')
        .select('parent_id, line_display_name')
        .eq('line_user_id', lineUserId)
        .maybeSingle()

      const replyMessage = resolveLineTextReply({
        text: event.message.text ?? '',
        siteUrl,
        isLinked: Boolean(binding?.parent_id),
        displayName: binding?.line_display_name ?? null,
      })

      try {
        await sendLineReply({
          accessToken: msgConfig.channelAccessToken,
          replyToken: event.replyToken,
          messages: [replyMessage],
        })
      } catch {
        console.warn('[line-webhook] text reply failed')
      }
    }
  }

  return json(200, { ok: true })
})
