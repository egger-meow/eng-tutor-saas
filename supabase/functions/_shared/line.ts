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
        action: { type: 'message', label: '使用說明', text: '使用說明' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '免費樣張', text: '免費樣張' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '方案與費用', text: '方案與費用' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '常見問題', text: '常見問題' },
      },
    ],
  }
}

function buildBrandHeader(eyebrow = 'PAPERBOND · 紙屬英文'): Record<string, unknown> {
  return {
    type: 'box',
    layout: 'vertical',
    backgroundColor: '#173f35',
    paddingAll: '18px',
    paddingTop: '16px',
    paddingBottom: '16px',
    spacing: 'xs',
    contents: [
      {
        type: 'text',
        text: eyebrow,
        color: '#d9e5df',
        size: 'xxs',
        weight: 'bold',
      },
      {
        type: 'text',
        text: '每週量身編排・紙本與線上雙軌學習',
        color: '#fffdf7',
        size: 'sm',
        weight: 'bold',
        wrap: true,
      },
    ],
  }
}

function buildStepRow(number: string, title: string, desc: string): Record<string, unknown> {
  return {
    type: 'box',
    layout: 'horizontal',
    spacing: 'md',
    alignItems: 'flex-start',
    contents: [
      {
        type: 'box',
        layout: 'vertical',
        width: '22px',
        height: '22px',
        backgroundColor: '#f4efe2',
        cornerRadius: '11px',
        justifyContent: 'center',
        alignItems: 'center',
        flex: 0,
        contents: [
          {
            type: 'text',
            text: number,
            size: 'xs',
            weight: 'bold',
            color: '#173f35',
            align: 'center',
          },
        ],
      },
      {
        type: 'box',
        layout: 'vertical',
        spacing: 'xs',
        contents: [
          {
            type: 'text',
            text: title,
            size: 'sm',
            weight: 'bold',
            color: '#24342d',
            wrap: true,
          },
          {
            type: 'text',
            text: desc,
            size: 'xs',
            color: '#56655d',
            wrap: true,
          },
        ],
      },
    ],
  }
}

function buildFaqItem(question: string, answer: string): Record<string, unknown> {
  return {
    type: 'box',
    layout: 'vertical',
    spacing: 'xs',
    backgroundColor: '#f9f5eb',
    cornerRadius: '8px',
    paddingAll: '12px',
    contents: [
      {
        type: 'text',
        text: question,
        size: 'xs',
        weight: 'bold',
        color: '#173f35',
        wrap: true,
      },
      {
        type: 'text',
        text: answer,
        size: 'xs',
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
  const guideUrl = appendExternalBrowserParam(`${base}/guide`)
  return {
    type: 'flex',
    altText: '歡迎加入紙屬英文 PaperBond！每週教材完成時會在這裡主動通知您。',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: buildBrandHeader(),
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '20px',
        spacing: 'md',
        contents: [
          {
            type: 'text',
            text: 'LINE 教材通知已就緒',
            weight: 'bold',
            size: 'xl',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '感謝加入紙屬英文！未來孩子每週教材編排完成，我們都會第一時間在這裡通知您。',
            wrap: true,
            size: 'sm',
            color: '#47574e',
          },
          {
            type: 'separator',
            color: '#e6dfd0',
            margin: 'md',
          },
          {
            type: 'box',
            layout: 'vertical',
            spacing: 'md',
            margin: 'md',
            contents: [
              buildStepRow('1', '查看本週專屬教材', '從家長控制台進入，一眼掌握各科進度'),
              buildStepRow('2', '線上閱讀或一鍵列印', '支援雙面紙本 PDF 與網頁直接作答'),
              buildStepRow('3', '每週主動提醒', '教材完成立刻推播，不必天天登入檢查'),
            ],
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '18px',
        paddingStart: '20px',
        paddingEnd: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#173f35',
            height: 'sm',
            action: {
              type: 'uri',
              label: '前往家長控制台',
              uri: dashboardUrl,
            },
          },
          {
            type: 'button',
            style: 'secondary',
            color: '#f4efe2',
            height: 'sm',
            action: {
              type: 'uri',
              label: '查看 3 步驟使用指南',
              uri: guideUrl,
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
  const sampleUrl = appendExternalBrowserParam(`${base}/sample`)
  const greeting = displayName ? `${displayName} 您好` : '家長您好'
  return {
    type: 'flex',
    altText: '紙屬英文 PaperBond 快捷選單：點選查看教材、使用說明或免費樣張。',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: buildBrandHeader('PAPERBOND · 快捷導覽'),
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '20px',
        spacing: 'md',
        contents: [
          {
            type: 'text',
            text: greeting,
            weight: 'bold',
            size: 'lg',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '每週教材編排完成時，我會在這裡主動通知您。您也可以點下方按鈕快速前往各項功能：',
            wrap: true,
            size: 'sm',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '18px',
        paddingStart: '20px',
        paddingEnd: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'sm',
            action: {
              type: 'uri',
              label: '前往家長控制台',
              uri: dashboardUrl,
            },
          },
          {
            type: 'box',
            layout: 'horizontal',
            spacing: 'sm',
            contents: [
              {
                type: 'button',
                style: 'secondary',
                color: '#f4efe2',
                height: 'sm',
                flex: 1,
                action: {
                  type: 'message',
                  label: '使用說明',
                  text: '使用說明',
                },
              },
              {
                type: 'button',
                style: 'secondary',
                color: '#f4efe2',
                height: 'sm',
                flex: 1,
                action: {
                  type: 'uri',
                  label: '免費樣張',
                  uri: sampleUrl,
                },
              },
            ],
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
  const sampleUrl = appendExternalBrowserParam(`${base}/sample`)
  const title = isLinked
    ? `${displayName ? `${displayName}，` : ''}前往查看本週教材`
    : '開始建立孩子的第一週教材'
  const description = isLinked
    ? '您的 LINE 已連結家長帳號。點下方按鈕即可開啟控制台，查看孩子的最新教材與列印 PDF。'
    : '點下方前往家長控制台，使用 LINE 一鍵登入並填寫孩子年級與學習需求，即可取得專屬第一週教材。'
  return {
    type: 'flex',
    altText: `${title} — 紙屬英文 PaperBond`,
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: buildBrandHeader('PAPERBOND · 本週教材'),
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: title,
            weight: 'bold',
            size: 'lg',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: description,
            wrap: true,
            size: 'sm',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '18px',
        paddingStart: '20px',
        paddingEnd: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'sm',
            action: {
              type: 'uri',
              label: isLinked ? '開啟家長控制台' : '前往建立第一週教材',
              uri: dashboardUrl,
            },
          },
          {
            type: 'button',
            style: 'secondary',
            color: '#f4efe2',
            height: 'sm',
            action: {
              type: 'uri',
              label: '先看看免費樣張',
              uri: sampleUrl,
            },
          },
        ],
      },
    },
  }
}

export function buildGuideFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const guideUrl = appendExternalBrowserParam(`${base}/guide`)
  const dashboardUrl = appendExternalBrowserParam(`${base}/dashboard`)
  return {
    type: 'flex',
    altText: '紙屬英文 3 步驟使用指南',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: buildBrandHeader('PAPERBOND · 使用說明'),
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '20px',
        spacing: 'md',
        contents: [
          {
            type: 'text',
            text: '3 步驟陪孩子輕鬆學英文',
            weight: 'bold',
            size: 'lg',
            color: '#173f35',
            wrap: true,
          },
          buildStepRow('1', '下載或線上開啟', '支援 A4 雙面列印（學生本＋家長解答本），也能直接用平板／電腦閱讀。'),
          buildStepRow('2', '每天 10 分鐘小份量', '照教材順序完成閱讀與練習，減少一次塞太多造成的挫折感。'),
          buildStepRow('3', '一鍵回饋難度', '每週花 30 秒告訴我們太難或太簡單，下一週自動微調難度與重點。'),
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '18px',
        paddingStart: '20px',
        paddingEnd: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#173f35',
            height: 'sm',
            action: {
              type: 'uri',
              label: '閱讀完整使用指南',
              uri: guideUrl,
            },
          },
          {
            type: 'button',
            style: 'secondary',
            color: '#f4efe2',
            height: 'sm',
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

export function buildSampleFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const sampleUrl = appendExternalBrowserParam(`${base}/sample`)
  const dashboardUrl = appendExternalBrowserParam(`${base}/dashboard`)
  return {
    type: 'flex',
    altText: '免費預覽紙屬英文 PaperBond 教材樣張',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: buildBrandHeader('PAPERBOND · 免費樣張'),
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: '先看實際教材品質',
            weight: 'bold',
            size: 'lg',
            color: '#173f35',
          },
          {
            type: 'text',
            text: '不必登入即可直接預覽完整的學生教材與家長解答版型，確認排版、難度與內容是否適合孩子。',
            wrap: true,
            size: 'sm',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '18px',
        paddingStart: '20px',
        paddingEnd: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'sm',
            action: {
              type: 'uri',
              label: '立即瀏覽免費樣張',
              uri: sampleUrl,
            },
          },
          {
            type: 'button',
            style: 'secondary',
            color: '#f4efe2',
            height: 'sm',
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

export function buildBillingFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const billingUrl = appendExternalBrowserParam(`${base}/billing`)
  const dashboardUrl = appendExternalBrowserParam(`${base}/dashboard`)
  return {
    type: 'flex',
    altText: '紙屬英文 PaperBond 方案與費用說明',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: buildBrandHeader('PAPERBOND · 方案與費用'),
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: '查看方案與計費明細',
            weight: 'bold',
            size: 'lg',
            color: '#173f35',
          },
          {
            type: 'text',
            text: '每位新加入的孩子皆可先免費體驗第一週專屬學習包（含學生教材與家長解答）。後續方案與付款狀態都能在帳單頁面清楚查看。',
            wrap: true,
            size: 'sm',
            color: '#47574e',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '18px',
        paddingStart: '20px',
        paddingEnd: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#173f35',
            height: 'sm',
            action: {
              type: 'uri',
              label: '查看方案與帳單',
              uri: billingUrl,
            },
          },
          {
            type: 'button',
            style: 'secondary',
            color: '#f4efe2',
            height: 'sm',
            action: {
              type: 'uri',
              label: '返回家長控制台',
              uri: dashboardUrl,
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
  const announcementsUrl = appendExternalBrowserParam(`${base}/announcements`)
  return {
    type: 'flex',
    altText: '紙屬英文 PaperBond 常見問題',
    quickReply: buildDefaultQuickReply(),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: buildBrandHeader('PAPERBOND · 常見問題'),
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingAll: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: '家長最常問的 3 件事',
            weight: 'bold',
            size: 'lg',
            color: '#173f35',
          },
          buildFaqItem('Q1. 教材完成會怎麼通知？', '編排完成後會直接透過本 LINE 官方帳號推播卡片，點一下就能開啟。'),
          buildFaqItem('Q2. 家裡沒印表機怎麼辦？', '除了下載 A4 雙面 PDF 列印，也支援直接用手機、平板或電腦線上閱讀作答。'),
          buildFaqItem('Q3. 可以加入多個孩子嗎？', '可以！每位孩子的年級、程度與學習回饋都會獨立保存，互不干擾。'),
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        paddingTop: '0px',
        paddingBottom: '18px',
        paddingStart: '20px',
        paddingEnd: '20px',
        spacing: 'sm',
        contents: [
          {
            type: 'box',
            layout: 'horizontal',
            spacing: 'sm',
            contents: [
              {
                type: 'button',
                style: 'primary',
                color: '#173f35',
                height: 'sm',
                flex: 1,
                action: {
                  type: 'uri',
                  label: '使用指南',
                  uri: guideUrl,
                },
              },
              {
                type: 'button',
                style: 'secondary',
                color: '#f4efe2',
                height: 'sm',
                flex: 1,
                action: {
                  type: 'uri',
                  label: '最新公告',
                  uri: announcementsUrl,
                },
              },
            ],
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
