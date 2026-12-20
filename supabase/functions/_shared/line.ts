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

export function buildDefaultQuickReply(): Record<string, unknown> {
  return {
    items: [
      {
        type: 'action',
        action: { type: 'message', label: '本週教材', text: '本週教材' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '快段考了', text: '快段考了' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '怎麼用', text: '怎麼用' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '免費試看', text: '免費試看' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '費用怎麼算', text: '費用怎麼算' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '常見問題', text: '常見問題' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '孩子怎麼用', text: '孩子怎麼用' },
      },
    ],
  }
}

function buildSimpleLine(emoji: string, text: string): Record<string, unknown> {
  return {
    type: 'box',
    layout: 'horizontal',
    spacing: 'md',
    alignItems: 'center',
    contents: [
      {
        type: 'text',
        text: emoji,
        size: 'lg',
        flex: 0,
      },
      {
        type: 'text',
        text,
        size: 'md',
        color: '#24342d',
        weight: 'bold',
        wrap: true,
      },
    ],
  }
}

function buildFaqItem(question: string, answer: string): Record<string, unknown> {
  return {
    type: 'box',
    layout: 'vertical',
    spacing: 'xs',
    backgroundColor: '#f6f1e6',
    cornerRadius: '10px',
    paddingAll: '14px',
    contents: [
      {
        type: 'text',
        text: question,
        size: 'sm',
        weight: 'bold',
        color: '#173f35',
        wrap: true,
      },
      {
        type: 'text',
        text: answer,
        size: 'sm',
        color: '#47574e',
        wrap: true,
      },
    ],
  }
}

function cleanSiteUrl(siteUrl = DEFAULT_SITE_URL): string {
  return siteUrl.replace(/\/$/, '')
}

export function buildWelcomeFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const dashboardUrl = appendExternalBrowserParam(`${base}/dashboard`)
  return {
    type: 'flex',
    altText: '嗨！歡迎來到紙屬英文，教材做好我會立刻在這裡叫你 😊',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '22px',
        spacing: 'md',
        contents: [
          {
            type: 'text',
            text: '嗨，歡迎加入紙屬英文 👋',
            weight: 'bold',
            size: 'xl',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '每週教材一做好，我會直接傳到這裡提醒你。',
            wrap: true,
            size: 'md',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '20px',
        paddingStart: '22px',
        paddingEnd: '22px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'md',
            action: {
              type: 'uri',
              label: '打開我的教材',
              uri: dashboardUrl,
            },
          },
        ],
      },
    },
  }
}

export function buildUnboundWelcomeFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const landingUrl = appendExternalBrowserParam(`${base}/`)
  const dashboardUrl = appendExternalBrowserParam(`${base}/dashboard`)
  return {
    type: 'flex',
    altText: '歡迎加入紙屬英文！點這裡領取第一週免費教材，或綁定既有帳號。',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '22px',
        spacing: 'md',
        contents: [
          {
            type: 'text',
            text: '嗨，歡迎加入紙屬英文 👋',
            weight: 'bold',
            size: 'xl',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '你還沒綁定帳號，先選一個開始就好：',
            wrap: true,
            size: 'md',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '20px',
        paddingStart: '22px',
        paddingEnd: '22px',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'md',
            action: {
              type: 'uri',
              label: '領取第一週免費教材',
              uri: landingUrl,
            },
          },
          {
            type: 'button',
            style: 'secondary',
            color: '#f4efe2',
            height: 'md',
            action: {
              type: 'uri',
              label: '已有帳號前往綁定',
              uri: dashboardUrl,
            },
          },
        ],
      },
    },
  }
}

export function buildMenuFlexMessage({
  siteUrl = DEFAULT_SITE_URL,
  displayName,
}: {
  siteUrl?: string
  displayName?: string | null
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const dashboardUrl = appendExternalBrowserParam(`${base}/dashboard`)
  const greeting = displayName ? `嗨 ${displayName} 👋` : '嗨，有什麼可以幫你？ 👋'
  return {
    type: 'flex',
    altText: '紙屬英文：點一下直接看教材或使用方式',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '22px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: greeting,
            weight: 'bold',
            size: 'xl',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '想看什麼直接點下面就好 👇',
            wrap: true,
            size: 'md',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '20px',
        paddingStart: '22px',
        paddingEnd: '22px',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'md',
            action: {
              type: 'uri',
              label: '打開本週教材',
              uri: dashboardUrl,
            },
          },
          {
            type: 'button',
            style: 'secondary',
            color: '#f4efe2',
            height: 'md',
            action: {
              type: 'message',
              label: '怎麼用？',
              text: '怎麼用',
            },
          },
        ],
      },
    },
  }
}

export function buildMaterialsShortcutFlexMessage({
  siteUrl = DEFAULT_SITE_URL,
  isLinked = false,
  displayName,
}: {
  siteUrl?: string
  isLinked?: boolean
  displayName?: string | null
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const dashboardUrl = appendExternalBrowserParam(`${base}/dashboard`)
  const title = isLinked
    ? `${displayName ? `${displayName}，` : ''}教材在這裡 📚`
    : '領取第一週免費教材 🎁'
  const description = isLinked
    ? '點下面直接打開，可以線上看，也可以一鍵下載列印。'
    : '用 LINE 登入填一下孩子年級，就能馬上開始。'
  return {
    type: 'flex',
    altText: title,
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '22px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: title,
            weight: 'bold',
            size: 'xl',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: description,
            wrap: true,
            size: 'md',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '20px',
        paddingStart: '22px',
        paddingEnd: '22px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'md',
            action: {
              type: 'uri',
              label: isLinked ? '打開本週教材' : '開始領免費教材',
              uri: dashboardUrl,
            },
          },
        ],
      },
    },
  }
}

export function buildGuideFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const dashboardUrl = appendExternalBrowserParam(`${base}/dashboard`)
  return {
    type: 'flex',
    altText: '超簡單，每天只要 10 分鐘',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '22px',
        spacing: 'lg',
        contents: [
          {
            type: 'text',
            text: '超簡單，就這 3 步',
            weight: 'bold',
            size: 'xl',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'box',
            layout: 'vertical',
            spacing: 'md',
            contents: [
              buildSimpleLine('1️⃣', '印出來，或直接線上看'),
              buildSimpleLine('2️⃣', '每天陪孩子 10 分鐘'),
              buildSimpleLine('3️⃣', '按一下「太難 / 剛好」'),
            ],
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '20px',
        paddingStart: '22px',
        paddingEnd: '22px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#173f35',
            height: 'md',
            action: {
              type: 'uri',
              label: '去看看教材',
              uri: dashboardUrl,
            },
          },
        ],
      },
    },
  }
}

export function buildSampleFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const sampleUrl = appendExternalBrowserParam(`${base}/sample`)
  return {
    type: 'flex',
    altText: '免登入直接看教材長什麼樣',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '22px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: '先看看教材長什麼樣 👀',
            weight: 'bold',
            size: 'xl',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '不用登入，點一下直接預覽完整內容。',
            wrap: true,
            size: 'md',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '20px',
        paddingStart: '22px',
        paddingEnd: '22px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'md',
            action: {
              type: 'uri',
              label: '免費預覽',
              uri: sampleUrl,
            },
          },
        ],
      },
    },
  }
}

export function buildBillingFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const billingUrl = appendExternalBrowserParam(`${base}/billing`)
  return {
    type: 'flex',
    altText: '第一份完整教材免費，月繳 NT$149／年繳 NT$990',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '22px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: '第一份完整教材免費 ✨',
            weight: 'bold',
            size: 'xl',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '免綁卡先試過喜歡再決定。月繳 NT$149／年繳 NT$990（省下 45%，平均每天不到 3 元）。',
            wrap: true,
            size: 'md',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '20px',
        paddingStart: '22px',
        paddingEnd: '22px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#173f35',
            height: 'md',
            action: {
              type: 'uri',
              label: '看方案與費用',
              uri: billingUrl,
            },
          },
        ],
      },
    },
  }
}

export function buildFaqFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const guideUrl = appendExternalBrowserParam(`${base}/guide`)
  return {
    type: 'flex',
    altText: '家長最常問的 3 件事',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '22px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: '你可能會想問',
            weight: 'bold',
            size: 'xl',
            color: '#173f35',
          },
          buildFaqItem('沒印表機怎麼辦？', '直接用手機、平板或電腦線上看就好。'),
          buildFaqItem('怎麼知道教材好了？', '我會直接用 LINE 通知你，點一下就開。'),
          buildFaqItem('兩個小孩可以一起用嗎？', '可以，每個小孩進度分開算。'),
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '20px',
        paddingStart: '22px',
        paddingEnd: '22px',
        contents: [
          {
            type: 'button',
            style: 'secondary',
            color: '#f4efe2',
            height: 'md',
            action: {
              type: 'uri',
              label: '看更多說明',
              uri: guideUrl,
            },
          },
        ],
      },
    },
  }
}

export function buildExamSprintShortcutFlexMessage({
  siteUrl = DEFAULT_SITE_URL,
}: {
  siteUrl?: string
}): Record<string, unknown> {
  const dashboardUrl = appendExternalBrowserParam(`${siteUrl.replace(/\/$/, '')}/dashboard`)
  return {
    type: 'flex',
    altText: '設定段考日期，14 天內自動切換段考衝刺模式',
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
            text: '紙屬英文 · 段考衝刺模式',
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
            text: '🔥 快段考了嗎？',
            weight: 'bold',
            size: 'lg',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '前往家長控制台填上孩子的段考日期與範圍。只要進入考前 14 天，系統就會自動切換成段考衝刺重點，幫孩子優先複習容易錯的觀念。',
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
              label: '前往設定段考日期',
              uri: dashboardUrl,
            },
          },
        ],
      },
    },
    quickReply: buildDefaultQuickReply(),
  }
}

export function buildCheckupFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const checkupUrl = appendExternalBrowserParam(`${base}/checkup`)
  return {
    type: 'flex',
    altText: '3 分鐘免註冊，看看孩子英文最值得先補哪裡',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '22px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: '3 分鐘弱點體檢 🩺',
            weight: 'bold',
            size: 'xl',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '精選 8 題國中英文會考方向題，不用註冊、馬上看到單字・文法・閱讀哪一塊最值得先練習。',
            wrap: true,
            size: 'md',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '20px',
        paddingStart: '22px',
        paddingEnd: '22px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'md',
            action: {
              type: 'uri',
              label: '馬上免費測看看',
              uri: checkupUrl,
            },
          },
        ],
      },
    },
  }
}

export function buildStudyDeskHelpFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const guideUrl = appendExternalBrowserParam(`${cleanSiteUrl(siteUrl)}/guide#study-desk`)
  return {
    type: 'flex',
    altText: '孩子不用註冊帳號，可用家長手機直接寫或開專屬書桌連結',
    quickReply: buildDefaultQuickReply(),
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
            text: '孩子怎麼寫教材？',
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
            text: '不用幫孩子註冊帳號！有兩種簡單方式：',
            weight: 'bold',
            size: 'sm',
            color: '#173f35',
            wrap: true,
          },
          buildSimpleLine('1.', '平常直接用家長手機或電腦打開教材即可作答（也可隨時印出紙本）。'),
          buildSimpleLine('2.', '若孩子有自己的手機或平板，可到家長端「孩子資料 → 孩子專屬書桌」開一條專屬書桌連結給他自己寫，看得到進度、看不到家長解答本。'),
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
              label: '看 1 分鐘操作說明',
              uri: guideUrl,
            },
          },
        ],
      },
    },
  }
}

export function resolveLineTextReply({
  text,
  siteUrl = DEFAULT_SITE_URL,
  isLinked = false,
  displayName,
}: {
  text: string
  siteUrl?: string
  isLinked?: boolean
  displayName?: string | null
}): Record<string, unknown> {
  const normalized = text.trim().toLowerCase()
  if (/孩子|小孩|手機|書桌|自己寫/.test(normalized)) {
    return buildStudyDeskHelpFlexMessage(siteUrl)
  }
  if (/體檢|弱點|程度|診斷|測驗|checkup/.test(normalized)) {
    return buildCheckupFlexMessage(siteUrl)
  }
  if (/段考|月考|期中|期末|衝刺|考試|exam/.test(normalized)) {
    return buildExamSprintShortcutFlexMessage({ siteUrl })
  }
  if (/教材|本週|學習包|列印|下載|控制台|dashboard|material/.test(normalized)) {
    return buildMaterialsShortcutFlexMessage({ siteUrl, isLinked, displayName })
  }
  if (/使用|怎麼用|步驟|指南|教學|guide/.test(normalized)) {
    return buildGuideFlexMessage(siteUrl)
  }
  if (/樣張|試看|體驗|預覽|sample/.test(normalized)) {
    return buildSampleFlexMessage(siteUrl)
  }
  if (/方案|費用|價格|訂閱|付費|計費|帳單|billing|price/.test(normalized)) {
    return buildBillingFlexMessage(siteUrl)
  }
  if (/常見問題|問題|幫助|faq|help|客服/.test(normalized)) {
    return buildFaqFlexMessage(siteUrl)
  }
  return buildMenuFlexMessage({ siteUrl, displayName })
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

export function buildCompletionReportFlexMessage({
  materialId,
  childName,
  materialTitle,
  objectiveCorrect,
  objectiveIncorrect,
  unanswered,
  openReview,
  learningFocus,
  parentConversationStarterZh,
  submittedVia,
  flaggedCount = 0,
  siteUrl = DEFAULT_SITE_URL,
}: {
  materialId?: string
  childName: string
  materialTitle?: string | null
  objectiveCorrect: number
  objectiveIncorrect: number
  unanswered: number
  openReview: number
  learningFocus?: string | null
  parentConversationStarterZh?: string | null
  submittedVia?: 'parent' | 'study_desk'
  flaggedCount?: number
  siteUrl?: string
}): Record<string, unknown> {
  const path = materialId ? `/materials/${encodeURIComponent(materialId)}#results` : '/dashboard'
  const reportUrl = appendExternalBrowserParam(`${cleanSiteUrl(siteUrl)}${path}`)
  const titleText = materialTitle?.trim()
    ? `${childName} 完成了《${materialTitle.trim()}》`
    : `${childName} 完成了本週英文教材`

  const statsRow = (label: string, value: string, valueColor = '#173f35') => ({
    type: 'box',
    layout: 'horizontal',
    contents: [
      { type: 'text', text: label, size: 'sm', color: '#47574e', flex: 3 },
      { type: 'text', text: value, size: 'sm', weight: 'bold', color: valueColor, align: 'end', flex: 2 },
    ],
  })

  const bodyContents: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: titleText,
      weight: 'bold',
      size: 'lg',
      color: '#173f35',
      wrap: true,
    },
    ...(submittedVia === 'study_desk'
      ? [{
          type: 'text',
          text: '剛剛在自己的專屬書桌交卷了',
          size: 'xs',
          color: '#166534',
          weight: 'bold',
          margin: 'xs',
        }]
      : []),
    {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#f7f3e8',
      cornerRadius: '8px',
      paddingAll: '12px',
      spacing: 'xs',
      margin: 'md',
      contents: [
        statsRow('客觀題答對', `${objectiveCorrect} 題`, '#166534'),
        statsRow('待複習觀念', `${objectiveIncorrect} 題`, objectiveIncorrect > 0 ? '#9a3412' : '#47574e'),
        ...(unanswered > 0 ? [statsRow('未作答', `${unanswered} 題`, '#617068')] : []),
        ...(openReview > 0 ? [statsRow('寫作題（對照參考答案）', `${openReview} 題`, '#617068')] : []),
      ],
    },
  ]

  if (flaggedCount > 0) {
    bodyContents.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#fef3c7',
      cornerRadius: '8px',
      paddingAll: '10px',
      margin: 'md',
      contents: [
        {
          type: 'text',
          text: `⚠️ 有 ${flaggedCount} 題答案看起來像隨手打，建議一起看看`,
          size: 'xs',
          weight: 'bold',
          color: '#92400e',
          wrap: true,
        },
      ],
    })
  }

  if (learningFocus?.trim()) {
    bodyContents.push({
      type: 'text',
      text: `本份學習重點：${learningFocus.trim()}`,
      size: 'xs',
      color: '#47574e',
      wrap: true,
      margin: 'md',
    })
  }

  if (parentConversationStarterZh?.trim()) {
    bodyContents.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#fff1e6',
      cornerRadius: '8px',
      paddingAll: '10px',
      spacing: 'xs',
      margin: 'md',
      contents: [
        {
          type: 'text',
          text: '💬 今天可以跟孩子聊聊',
          size: 'xs',
          weight: 'bold',
          color: '#9a3412',
        },
        {
          type: 'text',
          text: parentConversationStarterZh.trim(),
          size: 'sm',
          color: '#47574e',
          wrap: true,
        },
      ],
    })
  }

  return {
    type: 'flex',
    altText: `${titleText}｜答對 ${objectiveCorrect} 題、待複習 ${objectiveIncorrect} 題`,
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
            text: '紙屬英文 · 本次學習報告',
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
        contents: bodyContents,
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
              label: '查看詳細結果與回饋',
              uri: reportUrl,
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
  retryKey,
  messages,
}: {
  accessToken: string
  to: string
  retryKey?: string
  messages: Record<string, unknown>[]
}): Promise<void> {
  const response = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
      ...(retryKey ? { 'X-Line-Retry-Key': retryKey } : {}),
    },
    body: JSON.stringify({ to, messages }),
  })
  if (retryKey && response.status === 409 && response.headers.has('x-line-accepted-request-id')) return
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
