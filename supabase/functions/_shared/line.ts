const encoder = new TextEncoder()

export const DEFAULT_SITE_URL = 'https://paperbond.jjmowlab.com'

export const ALLOWED_LINE_REDIRECT_ORIGINS = [
  'https://paperbond.jjmowlab.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]

export type LineLoginConfig = {
  channelId: string
  channelSecret: string
}

export type LineMessagingConfig = {
  channelId?: string
  channelSecret: string
  channelAccessToken: string
}

export function getLineLoginConfig(getEnv: (key: string) => string | undefined = Deno.env.get): LineLoginConfig {
  const channelId = (getEnv('LINE_LOGIN_CHANNEL_ID') ?? getEnv('CHANNEL_ID_LOGIN') ?? '').trim()
  const channelSecret = (getEnv('LINE_LOGIN_CHANNEL_SECRET') ?? getEnv('CHANNEL_SECRET_LOGIN') ?? '').trim()
  if (!channelId || !channelSecret) {
    throw new Error('line_login_not_configured')
  }
  return { channelId, channelSecret }
}

export function getLineMessagingConfig(getEnv: (key: string) => string | undefined = Deno.env.get): LineMessagingConfig {
  const channelId = (getEnv('LINE_MSG_CHANNEL_ID') ?? getEnv('CHANNEL_ID_MSG') ?? '').trim() || undefined
  const channelSecret = (getEnv('LINE_MSG_CHANNEL_SECRET') ?? getEnv('CHANNEL_SECRET_MSG') ?? '').trim()
  const channelAccessToken = (getEnv('LINE_MSG_CHANNEL_ACCESS_TOKEN') ?? getEnv('CHANNEL_ACCESS_TOKEN_MSG') ?? getEnv('CHANNEL_ACCESS_TOKEN') ?? '').trim()
  if (!channelSecret || !channelAccessToken) {
    throw new Error('line_messaging_not_configured')
  }
  return { channelId, channelSecret, channelAccessToken }
}

export function getOptionalLineAccessToken(getEnv: (key: string) => string | undefined = Deno.env.get): string | null {
  const token = (getEnv('LINE_MSG_CHANNEL_ACCESS_TOKEN') ?? getEnv('CHANNEL_ACCESS_TOKEN_MSG') ?? getEnv('CHANNEL_ACCESS_TOKEN') ?? '').trim()
  return token || null
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function randomHexToken(bytes = 32): string {
  const buffer = new Uint8Array(bytes)
  crypto.getRandomValues(buffer)
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function buildSyntheticLineEmail(lineUserId: string): Promise<string> {
  const hash = await sha256Hex(`paperbond/line-user/v1/${lineUserId}`)
  return `line_${hash.slice(0, 16)}@line.paperbond.internal`
}

export async function verifyLineSignature(
  rawBody: string,
  signature: string | null,
  channelSecret: string,
): Promise<boolean> {
  if (!signature || !channelSecret) return false
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(channelSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const expectedBuffer = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody)))
  let expectedBase64 = ''
  for (const byte of expectedBuffer) {
    expectedBase64 += String.fromCharCode(byte)
  }
  const expected = btoa(expectedBase64)
  if (expected.length !== signature.length) return false
  let diff = 0
  for (let index = 0; index < expected.length; index++) {
    diff |= expected.charCodeAt(index) ^ signature.charCodeAt(index)
  }
  return diff === 0
}

export function appendExternalBrowserParam(rawUrl: string): string {
  const url = new URL(rawUrl)
  url.searchParams.set('openExternalBrowser', '1')
  return url.toString()
}

export function buildWelcomeFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const dashboardUrl = appendExternalBrowserParam(`${siteUrl.replace(/\/$/, '')}/dashboard`)
  return {
    type: 'flex',
    altText: '歡迎加入紙屬英文 PaperBond！點此開啟家長控制台。',
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#173f35',
        paddingAll: '16px',
        contents: [
          {
            type: 'text',
            text: '紙屬英文 PaperBond',
            color: '#fffdf7',
            weight: 'bold',
            size: 'md',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: 'LINE 通知已就緒',
            weight: 'bold',
            size: 'lg',
            color: '#173f35',
          },
          {
            type: 'text',
            text: '未來孩子每週教材編排完成，我們都會第一時間在這裡通知您，點一下就能開啟與列印。',
            wrap: true,
            size: 'sm',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#173f35',
            action: {
              type: 'uri',
              label: '前往家長控制台',
              uri: dashboardUrl,
            },
          },
        ],
      },
    },
  }
}

export function buildMaterialReadyFlexMessage({
  link,
  childName,
}: {
  link: string
  childName?: string
}): Record<string, unknown> {
  const targetUrl = appendExternalBrowserParam(link)
  const heading = childName ? `${childName} 本週教材準備好了` : '本週紙屬英文教材準備好了'
  return {
    type: 'flex',
    altText: `${heading}，點此立即查看與列印！`,
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#173f35',
        paddingAll: '16px',
        contents: [
          {
            type: 'text',
            text: '紙屬英文 PaperBond',
            color: '#fffdf7',
            weight: 'bold',
            size: 'md',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: heading,
            weight: 'bold',
            size: 'lg',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '今天先安排約 10 分鐘，可直接在網頁閱讀作答，或一鍵下載列印紙本教材。',
            wrap: true,
            size: 'sm',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            action: {
              type: 'uri',
              label: '查看本週教材',
              uri: targetUrl,
            },
          },
        ],
      },
    },
  }
}

export async function sendLinePush({
  accessToken,
  to,
  messages,
}: {
  accessToken: string
  to: string
  messages: Record<string, unknown>[]
}): Promise<void> {
  const response = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ to, messages }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`line_push_failed_${response.status}:${body.slice(0, 300)}`)
  }
}

export async function sendLineReply({
  accessToken,
  replyToken,
  messages,
}: {
  accessToken: string
  replyToken: string
  messages: Record<string, unknown>[]
}): Promise<void> {
  const response = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ replyToken, messages }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`line_reply_failed_${response.status}:${body.slice(0, 300)}`)
  }
}
