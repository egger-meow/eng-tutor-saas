import { classifyLineIntent, type LineIntent } from './line-nlp.ts'
import type { CorpusIntent } from './line-intent-corpus.ts'

const encoder = new TextEncoder()

export const DEFAULT_SITE_URL = 'https://paperbond.jjmowlab.com'

export const ALLOWED_LINE_REDIRECT_ORIGINS = [
  'https://paperbond.jjmowlab.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]

const COLOR_HEADER = '#173f35'
const COLOR_PAPER = '#fffdf7'
const COLOR_CARD = '#f6f1e6'
const COLOR_PRIMARY_BTN = '#c96c43'
const COLOR_SECONDARY_BTN = '#f4efe2'
const COLOR_INK = '#173f35'
const COLOR_BODY = '#47574e'
const COLOR_MUTED = '#617068'
const COLOR_EYEBROW = '#c8ddd3'
const COLOR_HINT = '#9a3412'
const COLOR_BORDER = '#e3dccb'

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

function cleanSiteUrl(siteUrl = DEFAULT_SITE_URL): string {
  return siteUrl.replace(/\/$/, '')
}

function clampLabel(label: string): string {
  const chars = Array.from(label.trim())
  return chars.length <= 20 ? label.trim() : chars.slice(0, 20).join('')
}

function buildQuickReply(items: Array<{ label: string; text: string }>): Record<string, unknown> {
  return {
    items: items.slice(0, 13).map((item) => ({
      type: 'action',
      action: {
        type: 'message',
        label: clampLabel(item.label),
        text: item.text,
      },
    })),
  }
}

export function buildDefaultQuickReply(): Record<string, unknown> {
  return buildQuickReply([
    { label: '本週教材', text: '本週教材' },
    { label: '孩子怎麼用', text: '孩子怎麼用' },
    { label: '快段考了', text: '快段考了' },
    { label: '怎麼用', text: '怎麼用' },
    { label: '免費試看', text: '免費試看' },
    { label: '費用怎麼算', text: '費用怎麼算' },
    { label: '常見問題', text: '常見問題' },
  ])
}

function buildBrandHeader(title: string, eyebrow = '紙屬英文 PaperBond'): Record<string, unknown> {
  return {
    type: 'box',
    layout: 'vertical',
    backgroundColor: COLOR_HEADER,
    paddingAll: '16px',
    spacing: 'xs',
    contents: [
      {
        type: 'text',
        text: eyebrow,
        color: COLOR_EYEBROW,
        size: 'xs',
        weight: 'bold',
      },
      {
        type: 'text',
        text: title,
        color: COLOR_PAPER,
        weight: 'bold',
        size: 'md',
        wrap: true,
      },
    ],
  }
}

function buildStepRow(stepNumber: string, title: string, detail?: string): Record<string, unknown> {
  const textContents: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: title,
      size: 'sm',
      weight: 'bold',
      color: COLOR_INK,
      wrap: true,
    },
  ]
  if (detail) {
    textContents.push({
      type: 'text',
      text: detail,
      size: 'xs',
      color: COLOR_BODY,
      wrap: true,
    })
  }

  return {
    type: 'box',
    layout: 'horizontal',
    spacing: 'md',
    alignItems: 'flex-start',
    contents: [
      {
        type: 'box',
        layout: 'vertical',
        width: '24px',
        height: '24px',
        cornerRadius: '12px',
        backgroundColor: COLOR_HEADER,
        justifyContent: 'center',
        alignItems: 'center',
        flex: 0,
        contents: [
          {
            type: 'text',
            text: stepNumber,
            size: 'xs',
            weight: 'bold',
            color: COLOR_PAPER,
            align: 'center',
          },
        ],
      },
      {
        type: 'box',
        layout: 'vertical',
        flex: 1,
        spacing: 'xs',
        contents: textContents,
      },
    ],
  }
}

function buildOptionCard({
  badge,
  title,
  detail,
  uiHint,
}: {
  badge: string
  title: string
  detail: string
  uiHint?: string
}): Record<string, unknown> {
  const contents: Array<Record<string, unknown>> = [
    {
      type: 'box',
      layout: 'horizontal',
      alignItems: 'flex-start',
      spacing: 'sm',
      contents: [
        {
          type: 'box',
          layout: 'vertical',
          backgroundColor: COLOR_HEADER,
          cornerRadius: '20px',
          paddingStart: '8px',
          paddingEnd: '8px',
          paddingTop: '2px',
          paddingBottom: '2px',
          flex: 0,
          contents: [
            {
              type: 'text',
              text: badge,
              size: 'xxs',
              weight: 'bold',
              color: COLOR_PAPER,
            },
          ],
        },
        {
          type: 'text',
          text: title,
          size: 'sm',
          weight: 'bold',
          color: COLOR_INK,
          wrap: true,
          flex: 1,
        },
      ],
    },
    {
      type: 'text',
      text: detail,
      size: 'xs',
      color: COLOR_BODY,
      wrap: true,
    },
  ]

  if (uiHint) {
    contents.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: COLOR_PAPER,
      borderColor: COLOR_BORDER,
      borderWidth: '1px',
      cornerRadius: '8px',
      paddingAll: '8px',
      contents: [
        {
          type: 'text',
          text: `👉 ${uiHint}`,
          size: 'xs',
          weight: 'bold',
          color: COLOR_HINT,
          wrap: true,
        },
      ],
    })
  }

  return {
    type: 'box',
    layout: 'vertical',
    spacing: 'sm',
    backgroundColor: COLOR_CARD,
    cornerRadius: '12px',
    paddingAll: '14px',
    contents,
  }
}

function buildQA(question: string, answer: string): Record<string, unknown> {
  return {
    type: 'box',
    layout: 'vertical',
    spacing: 'xs',
    backgroundColor: COLOR_CARD,
    cornerRadius: '12px',
    paddingAll: '14px',
    contents: [
      {
        type: 'text',
        text: question,
        size: 'sm',
        weight: 'bold',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: answer,
        size: 'xs',
        color: COLOR_BODY,
        wrap: true,
      },
    ],
  }
}

function uriButton(label: string, rawUrl: string, primary = true): Record<string, unknown> {
  return {
    type: 'button',
    style: primary ? 'primary' : 'secondary',
    color: primary ? COLOR_PRIMARY_BTN : COLOR_SECONDARY_BTN,
    height: 'sm',
    action: {
      type: 'uri',
      label: clampLabel(label),
      uri: appendExternalBrowserParam(rawUrl),
    },
  }
}

function messageButton(
  label: string,
  text: string,
  style: 'primary' | 'secondary' | 'link' = 'secondary',
): Record<string, unknown> {
  return {
    type: 'button',
    style,
    ...(style === 'primary'
      ? { color: COLOR_PRIMARY_BTN }
      : style === 'secondary'
      ? { color: COLOR_SECONDARY_BTN }
      : { color: COLOR_INK }),
    height: 'sm',
    action: {
      type: 'message',
      label: clampLabel(label),
      text,
    },
  }
}

function buildFooter(buttons: Array<Record<string, unknown>>): Record<string, unknown> {
  return {
    type: 'box',
    layout: 'vertical',
    backgroundColor: COLOR_PAPER,
    paddingTop: '0px',
    paddingBottom: '18px',
    paddingStart: '20px',
    paddingEnd: '20px',
    spacing: 'sm',
    contents: buttons,
  }
}

function buildBubbleMessage({
  altText,
  header,
  bodyContents,
  footerButtons,
  quickReply,
}: {
  altText: string
  header?: Record<string, unknown>
  bodyContents: Array<Record<string, unknown>>
  footerButtons?: Array<Record<string, unknown>>
  quickReply?: Record<string, unknown>
}): Record<string, unknown> {
  const bubble: Record<string, unknown> = {
    type: 'bubble',
    ...(header ? { header } : {}),
    body: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: COLOR_PAPER,
      paddingAll: '20px',
      spacing: 'md',
      contents: bodyContents,
    },
  }
  if (footerButtons && footerButtons.length > 0) {
    bubble.footer = buildFooter(footerButtons)
  }

  return {
    type: 'flex',
    altText: altText.slice(0, 400),
    ...(quickReply ? { quickReply } : {}),
    contents: bubble,
  }
}

export function buildWelcomeFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '嗨！歡迎來到紙屬英文，教材做好我會立刻在這裡叫你',
    quickReply: buildDefaultQuickReply(),
    bodyContents: [
      {
        type: 'text',
        text: '嗨，歡迎加入紙屬英文 👋',
        weight: 'bold',
        size: 'lg',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: '每週教材一做好，或孩子交卷時，我會直接傳到這裡提醒你。',
        wrap: true,
        size: 'sm',
        color: COLOR_BODY,
      },
      {
        type: 'text',
        text: '有問題直接打字問我，例如「孩子怎麼寫」「費用怎麼算」。',
        wrap: true,
        size: 'xs',
        color: COLOR_MUTED,
      },
    ],
    footerButtons: [uriButton('打開我的教材', `${base}/dashboard`, true)],
  })
}

export function buildUnboundWelcomeFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '歡迎加入紙屬英文！點這裡領取第一週免費教材，或綁定既有帳號。',
    quickReply: buildDefaultQuickReply(),
    bodyContents: [
      {
        type: 'text',
        text: '嗨，歡迎加入紙屬英文 👋',
        weight: 'bold',
        size: 'lg',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: '你還沒綁定帳號，先選一個開始就好；有問題也可以直接打字問我。',
        wrap: true,
        size: 'sm',
        color: COLOR_BODY,
      },
    ],
    footerButtons: [
      uriButton('領取第一週免費教材', `${base}/`, true),
      uriButton('已有帳號前往綁定', `${base}/dashboard`, false),
    ],
  })
}

export function buildMenuFlexMessage({
  siteUrl = DEFAULT_SITE_URL,
  displayName,
}: {
  siteUrl?: string
  displayName?: string | null
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const greeting = displayName ? `嗨 ${displayName} 👋` : '嗨，有什麼可以幫你？ 👋'
  return buildBubbleMessage({
    altText: '紙屬英文小幫手選單：點一下看教材或常見問題',
    quickReply: buildDefaultQuickReply(),
    header: buildBrandHeader(greeting),
    bodyContents: [
      {
        type: 'text',
        text: '想問什麼直接打字，或點下面最快：',
        wrap: true,
        size: 'sm',
        color: COLOR_BODY,
      },
    ],
    footerButtons: [
      uriButton('打開本週教材', `${base}/dashboard`, true),
      messageButton('孩子怎麼寫？', '孩子怎麼寫'),
      messageButton('費用怎麼算？', '費用怎麼算'),
      messageButton('看常見問題', '常見問題'),
    ],
  })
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
  const title = isLinked
    ? `${displayName ? `${displayName}，` : ''}教材在這裡 📚`
    : '領取第一週免費教材 🎁'
  const description = isLinked
    ? '點下面打開總覽：可線上作答、傳專屬書桌連結給孩子，或下載學生教材列印。'
    : '用 LINE 登入填一下孩子年級，就能領取第一份完整教材。'
  return buildBubbleMessage({
    altText: title,
    quickReply: buildQuickReply([
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '怎麼列印', text: '怎麼列印' },
      { label: '快段考了', text: '快段考了' },
      { label: '常見問題', text: '常見問題' },
    ]),
    bodyContents: [
      {
        type: 'text',
        text: title,
        weight: 'bold',
        size: 'lg',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: description,
        wrap: true,
        size: 'sm',
        color: COLOR_BODY,
      },
    ],
    footerButtons: [
      uriButton(isLinked ? '打開本週教材' : '開始領免費教材', `${base}/dashboard`, true),
    ],
  })
}

export function buildGuideFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '超簡單，每天只要 10 分鐘',
    quickReply: buildQuickReply([
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '沒印表機怎麼辦', text: '沒印表機怎麼辦' },
      { label: '會不會偷看答案', text: '會不會偷看答案' },
      { label: '本週教材', text: '本週教材' },
    ]),
    header: buildBrandHeader('超簡單，就這 3 步'),
    bodyContents: [
      buildStepRow('1', '選一種寫法', '線上直接寫、傳連結給孩子自己寫，或下載 PDF 印出來。'),
      buildStepRow('2', '每天陪 10 分鐘', '一週一份，分幾天讀文章、寫題目就好。'),
      buildStepRow('3', '寫完給一句回饋', '在家長回饋點「太簡單／剛剛好／太難」，下週自動微調。'),
    ],
    footerButtons: [
      uriButton('打開本週教材', `${base}/dashboard`, true),
      uriButton('看 1 分鐘圖解', `${base}/guide#study-desk`, false),
    ],
  })
}

export function buildSampleFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '免登入直接看教材長什麼樣',
    quickReply: buildQuickReply([
      { label: '3分鐘測程度', text: '3分鐘測程度' },
      { label: '適合幾年級', text: '適合幾年級' },
      { label: '費用怎麼算', text: '費用怎麼算' },
      { label: '孩子怎麼用', text: '孩子怎麼用' },
    ]),
    bodyContents: [
      {
        type: 'text',
        text: '先看看教材長什麼樣 👀',
        weight: 'bold',
        size: 'lg',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: '不用登入，點一下直接試看與試做完整線上教材。',
        wrap: true,
        size: 'sm',
        color: COLOR_BODY,
      },
    ],
    footerButtons: [uriButton('免費預覽', `${base}/sample`, true)],
  })
}

export function buildBillingFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const priceRow = (label: string, price: string, note: string) => ({
    type: 'box',
    layout: 'vertical',
    backgroundColor: COLOR_CARD,
    cornerRadius: '10px',
    paddingAll: '12px',
    spacing: 'xs',
    contents: [
      {
        type: 'box',
        layout: 'horizontal',
        alignItems: 'flex-start',
        contents: [
          { type: 'text', text: label, size: 'sm', weight: 'bold', color: COLOR_INK, flex: 3, wrap: true },
          { type: 'text', text: price, size: 'sm', weight: 'bold', color: COLOR_HINT, align: 'end', flex: 2 },
        ],
      },
      {
        type: 'text',
        text: note,
        size: 'xs',
        color: COLOR_BODY,
        wrap: true,
      },
    ],
  })

  return buildBubbleMessage({
    altText: '第一份完整教材免費，月繳 NT$149／年繳 NT$990',
    quickReply: buildQuickReply([
      { label: '怎麼取消續訂', text: '怎麼取消續訂' },
      { label: '免費試看', text: '免費試看' },
      { label: '3分鐘測程度', text: '3分鐘測程度' },
      { label: '適合幾年級', text: '適合幾年級' },
    ]),
    header: buildBrandHeader('方案與費用'),
    bodyContents: [
      priceRow('第一份完整教材', '免費', '免綁卡，先試過喜歡再決定。'),
      priceRow('月繳方案', 'NT$149 / 月', '每服務月最多 4 份教材，隨時可取消。'),
      priceRow('年繳方案', 'NT$990 / 年', '省下 45%，平均每月不到 NT$83。'),
    ],
    footerButtons: [uriButton('看方案與費用', `${base}/billing`, true)],
  })
}

export function buildFaqFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '家長最常問的問題，點一下直接看解答',
    quickReply: buildQuickReply([
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '會不會偷看答案', text: '會不會偷看答案' },
      { label: '沒印表機怎麼辦', text: '沒印表機怎麼辦' },
      { label: '適合幾年級', text: '適合幾年級' },
      { label: '兩個小孩怎麼用', text: '兩個小孩怎麼用' },
    ]),
    header: buildBrandHeader('家長最常問'),
    bodyContents: [
      {
        type: 'text',
        text: '想看哪一題，直接點下面：',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
      messageButton('孩子怎麼寫教材？', '孩子怎麼寫？', 'secondary'),
      messageButton('孩子會不會偷看答案？', '會不會偷看答案？', 'secondary'),
      messageButton('沒印表機怎麼辦？', '沒印表機怎麼辦？', 'secondary'),
      messageButton('適合幾年級與課本？', '適合幾年級？', 'secondary'),
      messageButton('兩個小孩可以一起用嗎？', '兩個小孩怎麼用？', 'secondary'),
      messageButton('怎麼取消續訂或退費？', '怎麼取消續訂？', 'secondary'),
    ],
    footerButtons: [uriButton('看完整使用說明', `${base}/guide`, false)],
  })
}

export function buildExamSprintShortcutFlexMessage({
  siteUrl = DEFAULT_SITE_URL,
}: {
  siteUrl?: string
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '設定段考日期，14 天內自動切換段考衝刺模式',
    quickReply: buildQuickReply([
      { label: '本週教材', text: '本週教材' },
      { label: '3分鐘測程度', text: '3分鐘測程度' },
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '常見問題', text: '常見問題' },
    ]),
    header: buildBrandHeader('段考衝刺模式'),
    bodyContents: [
      {
        type: 'text',
        text: '🔥 快段考了嗎？',
        weight: 'bold',
        size: 'lg',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: '到家長總覽填上孩子的段考日期與範圍。只要進入考前 14 天內，系統就會自動切換成段考衝刺模式，優先複習容易錯的觀念。',
        wrap: true,
        size: 'sm',
        color: COLOR_BODY,
      },
    ],
    footerButtons: [uriButton('前往設定段考日期', `${base}/dashboard`, true)],
  })
}

export function buildCheckupFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '3 分鐘免註冊，看看孩子英文最值得先補哪裡',
    quickReply: buildQuickReply([
      { label: '免費試看', text: '免費試看' },
      { label: '適合幾年級', text: '適合幾年級' },
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '費用怎麼算', text: '費用怎麼算' },
    ]),
    bodyContents: [
      {
        type: 'text',
        text: '3 分鐘弱點體檢 🩺',
        weight: 'bold',
        size: 'lg',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: '精選 8 題國中英文會考方向題，不用註冊、馬上看到單字、文法、閱讀哪一塊最值得先練習。',
        wrap: true,
        size: 'sm',
        color: COLOR_BODY,
      },
    ],
    footerButtons: [uriButton('馬上免費測看看', `${base}/checkup`, true)],
  })
}

export function buildStudyDeskHelpFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '孩子怎麼用？不用註冊帳號，可用爸媽手機直接寫或開孩子專屬書桌連結',
    quickReply: buildQuickReply([
      { label: '會不會偷看答案', text: '會不會偷看答案' },
      { label: '沒印表機怎麼辦', text: '沒印表機怎麼辦' },
      { label: '本週教材', text: '本週教材' },
      { label: '常見問題', text: '常見問題' },
    ]),
    header: buildBrandHeader('孩子怎麼寫教材？'),
    bodyContents: [
      {
        type: 'text',
        text: '不用幫孩子註冊帳號，兩種方式都很順：',
        weight: 'bold',
        size: 'sm',
        color: COLOR_INK,
        wrap: true,
      },
      buildOptionCard({
        badge: '方法 1',
        title: '共用爸媽手機或電腦',
        detail: '直接打開教材交給孩子寫，寫完立刻看結果。',
        uiHint: '總覽點「開始作答」',
      }),
      buildOptionCard({
        badge: '方法 2',
        title: '孩子用自己的手機／平板',
        detail: '開一條孩子專屬書桌連結私訊給他：免登入、看不到家長解答本，交卷後 LINE 通知你。',
        uiHint: '總覽「本週學習」點「傳給孩子自己寫」',
      }),
    ],
    footerButtons: [
      uriButton('打開總覽去操作', `${base}/dashboard`, true),
      uriButton('看 1 分鐘圖解', `${base}/guide#study-desk`, false),
    ],
  })
}

export function buildAnswerSecurityFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '交卷前孩子看不到解答本，交卷後自動批改並通知家長',
    quickReply: buildQuickReply([
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '怎麼用', text: '怎麼用' },
      { label: '本週教材', text: '本週教材' },
      { label: '常見問題', text: '常見問題' },
    ]),
    header: buildBrandHeader('答案與解答本機制'),
    bodyContents: [
      buildStepRow('1', '交卷前看不到答案', '孩子專屬書桌不會出現家長解答本，作答也會自動存檔。'),
      buildStepRow('2', '交卷後馬上對答案', '選擇題自動批改對錯，寫作題附參考答案可以對照。'),
      buildStepRow('3', '爸媽同步收到報告', '孩子一交卷，你會在 LINE 收到答對題數與要複習的觀念。'),
    ],
    footerButtons: [uriButton('打開本週教材', `${base}/dashboard`, true)],
  })
}

export function buildPrintVsOnlineFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '不用印表機也能寫，也可一鍵下載學生教材列印',
    quickReply: buildQuickReply([
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '會不會偷看答案', text: '會不會偷看答案' },
      { label: '本週教材', text: '本週教材' },
      { label: '常見問題', text: '常見問題' },
    ]),
    header: buildBrandHeader('紙本列印 vs 線上作答'),
    bodyContents: [
      {
        type: 'text',
        text: '沒印表機完全沒問題，兩種都能寫：',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
      buildOptionCard({
        badge: '線上寫',
        title: '手機、平板、電腦直接寫',
        detail: '不用列印，邊寫邊自動存檔，送出後直接看結果。',
        uiHint: '總覽點「開始作答」或「傳給孩子自己寫」',
      }),
      buildOptionCard({
        badge: '印出來',
        title: '喜歡用紙筆也沒問題',
        detail: '可下載乾淨版學生教材 PDF 印出來，解答另外收在家長端。',
        uiHint: '展開「下載 PDF」→「下載學生教材」',
      }),
    ],
    footerButtons: [uriButton('打開本週教材', `${base}/dashboard`, true)],
  })
}

export function buildGradeCurriculumFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '主要為國小高年級到國中生設計，會考方向且依實際程度調整',
    quickReply: buildQuickReply([
      { label: '3分鐘測程度', text: '3分鐘測程度' },
      { label: '免費試看', text: '免費試看' },
      { label: '覺得太難或太簡單', text: '覺得太難或太簡單' },
      { label: '費用怎麼算', text: '費用怎麼算' },
    ]),
    header: buildBrandHeader('適合幾年級與課本？'),
    bodyContents: [
      buildQA('適合年級', '主要為國小高年級到國中生設計，長期方向是國中英文與會考能力（不是高中產品）。'),
      buildQA('難度怎麼抓', '不按年級死切，會依孩子實際作答表現、選填診斷與你的每週回饋調整。'),
      buildQA('學校課本版本', '可在孩子資料選填學校課本版本（選填），系統編排教材時會一併參考。'),
    ],
    footerButtons: [
      uriButton('3 分鐘弱點體檢', `${base}/checkup`, true),
      uriButton('免費試看樣張', `${base}/sample`, false),
    ],
  })
}

export function buildDifficultyAdjustFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '寫完點選難度回饋，下週教材就會自動微調',
    quickReply: buildQuickReply([
      { label: '本週教材', text: '本週教材' },
      { label: '3分鐘測程度', text: '3分鐘測程度' },
      { label: '快段考了', text: '快段考了' },
      { label: '常見問題', text: '常見問題' },
    ]),
    header: buildBrandHeader('覺得太難或太簡單？'),
    bodyContents: [
      buildStepRow('1', '寫完打開家長回饋', '在本週教材頁面下方就能看到家長回饋區。'),
      buildStepRow('2', '點「太簡單／剛剛好／太難」', '也可補一句觀察，例如「單字懂但閱讀常卡住」。'),
      buildStepRow('3', '下週教材自動微調', '系統會依回饋與本週作答表現調整下一週深度。'),
    ],
    footerButtons: [uriButton('打開本週教材', `${base}/dashboard`, true)],
  })
}

export function buildCancelRefundFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '隨時可於訂閱管理取消續訂，本期權益保留至期滿',
    quickReply: buildQuickReply([
      { label: '費用怎麼算', text: '費用怎麼算' },
      { label: '本週教材', text: '本週教材' },
      { label: '找真人', text: '找真人' },
    ]),
    header: buildBrandHeader('取消續訂與退費說明'),
    bodyContents: [
      buildStepRow('1', '隨時可取消次期續訂', '登入後台前往「訂閱管理」點「取消續訂」即可。'),
      buildStepRow('2', '本期權益完整保留', '取消後到計費期滿前仍可正常使用，次期起不再扣款。'),
      buildStepRow('3', '年繳提前終止／退費', '請寄信至 paperbond@jjmowlab.com，附上帳號 Email 與孩子名字。'),
    ],
    footerButtons: [
      uriButton('前往訂閱管理', `${base}/billing`, true),
      uriButton('看完整退款說明', `${base}/refund`, false),
    ],
  })
}

export function buildAccountBindingFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '同一帳號可加多位孩子、進度分開算；LINE 登入即自動綁定通知',
    quickReply: buildQuickReply([
      { label: '本週教材', text: '本週教材' },
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '找真人', text: '找真人' },
    ]),
    header: buildBrandHeader('登入、通知與多個孩子'),
    bodyContents: [
      buildQA('兩個小孩可以一起用嗎？', '可以！同一帳號可以新增多位孩子檔案，程度、進度與回饋都分開算。'),
      buildQA('沒收到 LINE 通知怎麼辦？', '用 LINE 登入網站會自動綁定通知；也請確認沒有封鎖本官方帳號。'),
      buildQA('換手機怎麼登入？', '使用原本登入的 LINE 或 Email 登入即可，教材與紀錄都在。'),
    ],
    footerButtons: [uriButton('打開總覽檢查', `${base}/dashboard`, true)],
  })
}

export function buildGreetingFlexMessage({
  siteUrl = DEFAULT_SITE_URL,
  displayName,
  kind = 'greeting',
}: {
  siteUrl?: string
  displayName?: string | null
  kind?: 'greeting' | 'thanks'
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const isThanks = kind === 'thanks'
  const title = isThanks
    ? '不客氣 😊'
    : displayName
    ? `嗨 ${displayName} 👋`
    : '嗨，你好 👋'
  const body = isThanks
    ? '陪孩子學英文辛苦了！有需要查教材或有任何問題，隨時打字喊我。'
    : '我是紙屬英文 24 小時小幫手，想問什麼直接打字就好（例如「孩子怎麼寫」「費用怎麼算」）；需要團隊真人回覆也可以直接說「找真人」。'

  return buildBubbleMessage({
    altText: isThanks ? '不客氣！有需要隨時喊我' : '嗨！想問什麼直接打字就好',
    quickReply: buildDefaultQuickReply(),
    bodyContents: [
      {
        type: 'text',
        text: title,
        weight: 'bold',
        size: 'lg',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: body,
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
    ],
    footerButtons: [uriButton('打開本週教材', `${base}/dashboard`, true)],
  })
}

export function buildHumanHandoffFlexMessage(): Record<string, unknown> {
  return buildBubbleMessage({
    altText: '已轉給團隊真人，直接把狀況打在這裡，會盡快回覆你',
    quickReply: buildQuickReply([{ label: '先看小幫手選單', text: '先看小幫手選單' }]),
    header: buildBrandHeader('已幫你轉給真人 🙋'),
    bodyContents: [
      {
        type: 'text',
        text: '拍謝，剛剛沒幫上忙 🙏',
        weight: 'bold',
        size: 'md',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: '直接把想問的狀況打在這裡（也可以直接傳截圖），團隊真人看到後會盡快在這裡回覆你。',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
      {
        type: 'box',
        layout: 'vertical',
        backgroundColor: COLOR_CARD,
        cornerRadius: '10px',
        paddingAll: '12px',
        spacing: 'xs',
        contents: [
          {
            type: 'text',
            text: '接下來 30 分鐘小幫手會先安靜，不打擾你們聊天。',
            size: 'xs',
            weight: 'bold',
            color: COLOR_INK,
            wrap: true,
          },
          {
            type: 'text',
            text: '帳務急件也可寄：paperbond@jjmowlab.com',
            size: 'xs',
            color: COLOR_MUTED,
            wrap: true,
          },
        ],
      },
    ],
  })
}

const CANONICAL_INTENT_BUTTON: Partial<Record<CorpusIntent, { label: string; text: string }>> = {
  study_desk: { label: '孩子怎麼寫教材？', text: '孩子怎麼寫' },
  answer_security: { label: '會不會偷看答案？', text: '會不會偷看答案' },
  print_vs_online: { label: '沒印表機怎麼辦？', text: '沒印表機怎麼辦' },
  grade_curriculum: { label: '適合幾年級與課本？', text: '適合幾年級' },
  difficulty_adjust: { label: '覺得太難或太簡單？', text: '覺得太難或太簡單' },
  exam_sprint: { label: '快段考了怎麼辦？', text: '快段考了' },
  checkup: { label: '3 分鐘弱點體檢', text: '3分鐘測程度' },
  materials: { label: '打開本週教材', text: '本週教材' },
  guide: { label: '怎麼使用紙屬英文？', text: '怎麼用' },
  sample: { label: '免費試看樣張', text: '免費試看' },
  billing: { label: '方案與費用怎麼算？', text: '費用怎麼算' },
  cancel_refund: { label: '怎麼取消續訂或退費？', text: '怎麼取消續訂' },
  account_binding: { label: '兩個小孩／通知問題', text: '兩個小孩怎麼用' },
  faq: { label: '看全部常見問題', text: '常見問題' },
}

export function buildSmartFallbackFlexMessage({
  runnerUp,
}: {
  runnerUp?: CorpusIntent
}): Record<string, unknown> {
  const buttons: Array<Record<string, unknown>> = []
  const seen = new Set<string>()
  const addChoice = (item: { label: string; text: string }) => {
    if (seen.has(item.text)) return
    seen.add(item.text)
    buttons.push(messageButton(item.label, item.text, 'secondary'))
  }

  if (runnerUp && CANONICAL_INTENT_BUTTON[runnerUp]) {
    addChoice(CANONICAL_INTENT_BUTTON[runnerUp]!)
  }
  addChoice({ label: '孩子怎麼寫教材？', text: '孩子怎麼寫' })
  addChoice({ label: '費用怎麼算？', text: '費用怎麼算' })
  addChoice({ label: '看常見問題', text: '常見問題' })

  return buildBubbleMessage({
    altText: '這題我怕答不準，點下面常見問題或說「找真人」',
    quickReply: buildQuickReply([
      { label: '找真人', text: '找真人' },
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '費用怎麼算', text: '費用怎麼算' },
      { label: '常見問題', text: '常見問題' },
    ]),
    bodyContents: [
      {
        type: 'text',
        text: '這題我怕答不準 🤔',
        weight: 'bold',
        size: 'lg',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: '你可以點下面最常問的主題，或直接打「找真人」，團隊看到會在這裡回你。',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
      ...buttons.slice(0, 3),
    ],
    footerButtons: [messageButton('請真人來回覆', '找真人', 'primary')],
  })
}

export function buildReplyForIntent(
  intent: LineIntent,
  {
    siteUrl = DEFAULT_SITE_URL,
    isLinked = false,
    displayName,
    runnerUp,
  }: {
    siteUrl?: string
    isLinked?: boolean
    displayName?: string | null
    runnerUp?: CorpusIntent
  },
): Record<string, unknown> {
  switch (intent) {
    case 'study_desk':
      return buildStudyDeskHelpFlexMessage(siteUrl)
    case 'answer_security':
      return buildAnswerSecurityFlexMessage(siteUrl)
    case 'print_vs_online':
      return buildPrintVsOnlineFlexMessage(siteUrl)
    case 'grade_curriculum':
      return buildGradeCurriculumFlexMessage(siteUrl)
    case 'difficulty_adjust':
      return buildDifficultyAdjustFlexMessage(siteUrl)
    case 'exam_sprint':
      return buildExamSprintShortcutFlexMessage({ siteUrl })
    case 'checkup':
      return buildCheckupFlexMessage(siteUrl)
    case 'materials':
      return buildMaterialsShortcutFlexMessage({ siteUrl, isLinked, displayName })
    case 'guide':
      return buildGuideFlexMessage(siteUrl)
    case 'sample':
      return buildSampleFlexMessage(siteUrl)
    case 'billing':
      return buildBillingFlexMessage(siteUrl)
    case 'cancel_refund':
      return buildCancelRefundFlexMessage(siteUrl)
    case 'account_binding':
      return buildAccountBindingFlexMessage(siteUrl)
    case 'faq':
      return buildFaqFlexMessage(siteUrl)
    case 'greeting':
      return buildGreetingFlexMessage({ siteUrl, displayName, kind: 'greeting' })
    case 'thanks':
      return buildGreetingFlexMessage({ siteUrl, displayName, kind: 'thanks' })
    case 'human_handoff':
      return buildHumanHandoffFlexMessage()
    case 'wake':
      return buildMenuFlexMessage({ siteUrl, displayName })
    case 'fallback':
    default:
      return buildSmartFallbackFlexMessage({ runnerUp })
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
  const result = classifyLineIntent(text)
  return buildReplyForIntent(result.intent, {
    siteUrl,
    isLinked,
    displayName,
    runnerUp: result.runnerUp?.intent,
  })
}

export function buildMaterialReadyFlexMessage({
  link,
  childName,
}: {
  link: string
  childName?: string
}): Record<string, unknown> {
  const heading = childName ? `${childName} 本週教材準備好了` : '本週紙屬英文教材準備好了'
  return buildBubbleMessage({
    altText: `${heading}，點此立即查看與列印！`,
    header: buildBrandHeader('本週教材通知'),
    bodyContents: [
      {
        type: 'text',
        text: heading,
        weight: 'bold',
        size: 'lg',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: '今天先安排約 10 分鐘，可直接在網頁閱讀作答，或一鍵下載列印紙本教材。',
        wrap: true,
        size: 'sm',
        color: COLOR_BODY,
      },
    ],
    footerButtons: [uriButton('查看本週教材', link, true)],
  })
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
  const reportUrl = `${cleanSiteUrl(siteUrl)}${path}`
  const titleText = materialTitle?.trim()
    ? `${childName} 完成了《${materialTitle.trim()}》`
    : `${childName} 完成了本週英文教材`

  const statsRow = (label: string, value: string, valueColor = COLOR_INK) => ({
    type: 'box',
    layout: 'horizontal',
    contents: [
      { type: 'text', text: label, size: 'sm', color: COLOR_BODY, flex: 3 },
      { type: 'text', text: value, size: 'sm', weight: 'bold', color: valueColor, align: 'end', flex: 2 },
    ],
  })

  const bodyContents: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: titleText,
      weight: 'bold',
      size: 'lg',
      color: COLOR_INK,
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
        statsRow('待複習觀念', `${objectiveIncorrect} 題`, objectiveIncorrect > 0 ? COLOR_HINT : COLOR_BODY),
        ...(unanswered > 0 ? [statsRow('未作答', `${unanswered} 題`, COLOR_MUTED)] : []),
        ...(openReview > 0 ? [statsRow('寫作題（對照參考答案）', `${openReview} 題`, COLOR_MUTED)] : []),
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
      color: COLOR_BODY,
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
          color: COLOR_HINT,
        },
        {
          type: 'text',
          text: parentConversationStarterZh.trim(),
          size: 'sm',
          color: COLOR_BODY,
          wrap: true,
        },
      ],
    })
  }

  return buildBubbleMessage({
    altText: `${titleText}｜答對 ${objectiveCorrect} 題、待複習 ${objectiveIncorrect} 題`,
    header: buildBrandHeader('本次學習報告'),
    bodyContents,
    footerButtons: [uriButton('查看詳細結果與回饋', reportUrl, true)],
  })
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
