import { annualPrice, monthlySchedule, monthlyPrice, annualSavingsPercent, annualMonthlyEquivalentTwd } from './billing-catalog.ts'
import { classifyLineIntent, type LineIntent } from './line-nlp.ts'
import type { CorpusIntent } from './line-intent-corpus.ts'

const encoder = new TextEncoder()

export const DEFAULT_SITE_URL = 'https://paperbond.jjmowlab.com'
export const CHILD_RICH_MENU_ALIAS = 'paperbond-child-menu'
export const PARENT_RICH_MENU_ALIAS = 'paperbond-parent-menu'

const richMenuAliasCache = new Map<string, { id: string; expires: number }>()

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
    { label: '綁定孩子LINE', text: '綁定孩子LINE' },
    { label: '孩子怎麼用', text: '孩子怎麼用' },
    { label: '一份教材有什麼', text: '一份教材有什麼' },
    { label: '快段考了', text: '快段考了' },
    { label: '免費試看', text: '免費試看' },
    { label: '費用怎麼算', text: '費用怎麼算' },
    { label: '常見問題', text: '常見問題' },
  ])
}

export function buildParentQuickReply(): Record<string, unknown> {
  return buildQuickReply([
    { label: '本週教材', text: '本週教材' },
    { label: '孩子寫到哪了', text: '孩子寫到哪了' },
    { label: '綁定孩子LINE', text: '綁定孩子LINE' },
    { label: '覺得太難或太簡單', text: '覺得太難或太簡單' },
    { label: '快段考了', text: '快段考了' },
    { label: '常見問題', text: '常見問題' },
    { label: '找真人', text: '找真人' },
  ])
}

export function buildChildQuickReply(): Record<string, unknown> {
  return buildQuickReply([
    { label: '打開本週教材', text: '本週教材' },
    { label: '怎麼寫', text: '怎麼寫' },
  ])
}

function buildBrandHeader(
  title: string,
  eyebrow = '紙屬英文 PaperBond ↗',
  headerUrl = DEFAULT_SITE_URL,
): Record<string, unknown> {
  return {
    type: 'box',
    layout: 'vertical',
    backgroundColor: COLOR_HEADER,
    paddingAll: '16px',
    spacing: 'xs',
    action: {
      type: 'uri',
      label: '前往紙屬英文官網',
      uri: cleanSiteUrl(headerUrl),
    },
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
      uri: rawUrl,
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

function buildBubble({
  header,
  bodyContents,
  footerButtons,
}: {
  header?: Record<string, unknown>
  bodyContents: Array<Record<string, unknown>>
  footerButtons?: Array<Record<string, unknown>>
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
  return bubble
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
  return {
    type: 'flex',
    altText: altText.slice(0, 400),
    ...(quickReply ? { quickReply } : {}),
    contents: buildBubble({ header, bodyContents, footerButtons }),
  }
}

export function buildWelcomeFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '嗨！歡迎來到紙屬英文，教材做好我會立刻在這裡叫你',
    quickReply: buildParentQuickReply(),
    header: buildBrandHeader('嗨，歡迎加入紙屬英文 👋', '紙屬英文 PaperBond ↗', base),
    bodyContents: [
      {
        type: 'text',
        text: '家長綁定並保持好友狀態，就能收到教材通知與交卷報告。',
        wrap: true,
        size: 'sm',
        color: COLOR_BODY,
      },
      {
        type: 'text',
        text: '有問題直接打字問我，例如「孩子怎麼寫」「費用怎麼算」，也可以說「找真人」。',
        wrap: true,
        size: 'xs',
        color: COLOR_MUTED,
      },
    ],
    footerButtons: [
      uriButton('打開我的教材', `${base}/dashboard`, true),
      messageButton('綁定孩子 LINE', '綁定孩子LINE', 'secondary'),
    ],
  })
}

export function buildUnboundWelcomeFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '歡迎加入紙屬英文！為國小高年級～國中生打造的個人化英文讀本，第一份免費免綁卡。',
    quickReply: buildDefaultQuickReply(),
    header: buildBrandHeader('歡迎加入！每天 10 分鐘讀喜歡的英文', '紙屬英文 PaperBond ↗', base),
    bodyContents: [
      {
        type: 'text',
        text: '為國小高年級～國中生打造的個人化英文讀本：線上寫或印出來都行，第一份免費免綁卡，先試過喜歡再決定。',
        wrap: true,
        size: 'sm',
        color: COLOR_BODY,
      },
      {
        type: 'text',
        text: '有問題直接打字問我，或說「找真人」。',
        wrap: true,
        size: 'xs',
        color: COLOR_MUTED,
      },
    ],
    footerButtons: [
      uriButton('領取第一份免費教材', `${base}/`, true),
      uriButton('免登入先試看樣張', `${base}/sample`, false),
      messageButton('🎒 我是小孩，要綁定帳號', '我是小孩，要綁定帳號', 'secondary'),
      {
        type: 'button',
        style: 'link',
        color: COLOR_INK,
        height: 'sm',
        action: {
          type: 'uri',
          label: '已有帳號？點此登入綁定',
          uri: `${base}/dashboard`,
        },
      },
    ],
  })
}

export function buildMenuFlexMessage({
  siteUrl = DEFAULT_SITE_URL,
  displayName,
  isLinked = false,
}: {
  siteUrl?: string
  displayName?: string | null
  isLinked?: boolean
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const greeting = displayName ? `嗨 ${displayName} 👋` : '嗨，有什麼可以幫你？ 👋'
  return buildBubbleMessage({
    altText: '紙屬英文小幫手選單：點一下看教材或常見問題',
    quickReply: isLinked ? buildParentQuickReply() : buildDefaultQuickReply(),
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

export type ParentMaterialChildSummary = {
  name: string
  bound: boolean
  isFriend?: boolean
  latestWeek?: number | null
  latestTitle?: string | null
  progress?: string | null
  resultsId?: string | null
}

export function buildMaterialsShortcutFlexMessage({
  siteUrl = DEFAULT_SITE_URL,
  isLinked = false,
  displayName,
  childrenSummary = [],
  mode = 'materials',
}: {
  siteUrl?: string
  isLinked?: boolean
  displayName?: string | null
  childrenSummary?: ParentMaterialChildSummary[]
  mode?: 'materials' | 'progress'
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const title = isLinked
    ? mode === 'progress'
      ? `${displayName ? `${displayName}，` : ''}孩子目前的作答進度 📋`
      : `${displayName ? `${displayName}，` : ''}教材在這裡 📚`
    : '領取第一週免費教材 🎁'
  const hasChildren = isLinked && childrenSummary.length > 0
  const allBound = hasChildren && childrenSummary.every((c) => c.bound && c.isFriend !== false)

  const bodyContents: Array<Record<string, unknown>> = []
  if (hasChildren) {
    bodyContents.push({
      type: 'text',
      text: mode === 'progress'
        ? '以下是最新一份教材的作答狀態（孩子存好草稿就會更新）：'
        : '點下方打開家長總覽查看教材與報告，也可綁定孩子 LINE 自動直送：',
      wrap: true,
      size: 'xs',
      color: COLOR_BODY,
    })
    for (const child of childrenSummary.slice(0, 3)) {
      const statusText = !child.bound
        ? '尚未綁定孩子 LINE'
        : child.isFriend === false
          ? '⚠️ 孩子未加好友或已封鎖'
          : '✅ 已綁定孩子 LINE'
      const materialText = child.latestTitle?.trim()
        ? `${child.latestWeek ? `Week ${child.latestWeek} · ` : ''}${child.latestTitle.trim()}`
        : '尚無已發布教材'
      bodyContents.push({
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
            spacing: 'sm',
            contents: [
              { type: 'text', text: child.name, size: 'sm', weight: 'bold', color: COLOR_INK, flex: 2, wrap: true },
              {
                type: 'text',
                text: statusText,
                size: 'xxs',
                weight: 'bold',
                color: child.bound && child.isFriend !== false ? '#166534' : COLOR_HINT,
                align: 'end',
                flex: 3,
                wrap: true,
              },
            ],
          },
          {
            type: 'text',
            text: [materialText, child.progress].filter(Boolean).join('\n'),
            size: 'xs',
            color: COLOR_BODY,
            wrap: true,
          },
        ],
      })
    }
    if (childrenSummary.length > 3) {
      bodyContents.push({
        type: 'text',
        text: `還有另外 ${childrenSummary.length - 3} 位孩子，請至家長總覽查看。`,
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      })
    }
  } else {
    bodyContents.push({
      type: 'text',
      text: isLinked
        ? '點下面打開總覽：可線上作答、綁定孩子 LINE 自動送教材，或下載學生教材列印。'
        : '用 LINE 登入填一下孩子年級，就能領取第一份完整教材；如果是孩子要開書桌，請點下方綁定按鈕。',
      wrap: true,
      size: 'sm',
      color: COLOR_BODY,
    })
  }

  const footerButtons: Array<Record<string, unknown>> = isLinked
    ? [
        ...(childrenSummary?.length === 1 && childrenSummary[0].resultsId
          ? [uriButton('查看成果與下一步', `${base}/materials/${encodeURIComponent(childrenSummary[0].resultsId)}#results`, true)]
          : []),
        uriButton('打開家長總覽', `${base}/dashboard`, !childrenSummary?.[0]?.resultsId || childrenSummary.length > 1),
        messageButton(allBound ? '管理／換綁孩子 LINE' : '綁定孩子 LINE', '綁定孩子LINE', 'secondary'),
      ]
    : [
        uriButton('開始領免費教材', `${base}/dashboard`, true),
        messageButton('🎒 我是小孩，要綁定帳號', '我是小孩，要綁定帳號', 'secondary'),
      ]

  return buildBubbleMessage({
    altText: title,
    quickReply: buildQuickReply([
      { label: '綁定孩子LINE', text: '綁定孩子LINE' },
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '怎麼列印', text: '怎麼列印' },
      { label: '快段考了', text: '快段考了' },
      { label: '常見問題', text: '常見問題' },
    ]),
    header: buildBrandHeader(title, '紙屬英文 PaperBond ↗', base),
    bodyContents,
    footerButtons,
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
      buildStepRow('1', '選一種寫法', '線上直接寫、綁定孩子 LINE 自動送教材，或下載 PDF 印出來。'),
      buildStepRow('2', '每天陪 10 分鐘', '一份分幾天讀完、寫完再一起交卷。'),
      buildStepRow('3', '寫完點選難度感受', '孩子交卷後直接點「太簡單／剛剛好／有點難」與想看的主題，下份自動微調。'),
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
    header: buildBrandHeader('先看看教材長什麼樣 👀', '紙屬英文 PaperBond ↗', base),
    bodyContents: [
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
    altText: '第一份完整教材免費，' + monthlySchedule + '，或年繳 ' + annualPrice,
    quickReply: buildQuickReply([
      { label: '為什麼是三期', text: '為什麼是三期' },
      { label: '一個月有什麼', text: '一個月有什麼' },
      { label: '提前終止或退費', text: '怎麼退費' },
      { label: '免費試看', text: '免費試看' },
    ]),
    header: buildBrandHeader('方案與費用'),
    bodyContents: [
      priceRow('第一份完整教材', '免費', '免綁卡，先試過喜歡再決定。'),
      priceRow('月繳方案', monthlyPrice + ' / 月', monthlySchedule + '。期滿停止扣款。'),
      priceRow('年繳方案', annualPrice + ' / 年', '一次付清，平均每月 NT$' + annualMonthlyEquivalentTwd + '，比月繳 12 個月約省 ' + annualSavingsPercent + '%。'),
      buildQA('LINE 學習助理', '綁定並加好友後，孩子可收教材和複習提醒，家長可查作答進度、收交卷摘要。'),
      {
        type: 'text',
        text: '以上皆為每位孩子的費用（兩種方案功能相同）。透過藍新金流安全付款：月繳為信用卡按月扣款；年繳支援信用卡與 Apple Pay／Google Pay（依裝置顯示為準，無超商或轉帳）。',
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      },
    ],
    footerButtons: [uriButton('看方案與費用', `${base}/billing`, true)],
  })
}

export function buildFaqFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const bubbleA = buildBubble({
    header: buildBrandHeader('常見問題｜操作與使用'),
    bodyContents: [
      {
        type: 'text',
        text: '想看哪一題，直接點下面：',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
      messageButton('孩子怎麼寫教材？', '孩子怎麼寫？', 'secondary'),
      messageButton('孩子做了我看得到嗎？', '家長怎麼看進度', 'secondary'),
      messageButton('孩子會不會偷看答案？', '會不會偷看答案？', 'secondary'),
      messageButton('沒印表機怎麼辦？', '沒印表機怎麼辦？', 'secondary'),
      messageButton('兩個小孩可以一起用嗎？', '兩個小孩怎麼用？', 'secondary'),
      messageButton('爸媽英文不好能陪嗎？', '我英文不好可以陪嗎', 'secondary'),
      messageButton('提前終止或退費？', '怎麼退費', 'secondary'),
    ],
    footerButtons: [uriButton('看完整使用說明', `${base}/guide`, false)],
  })

  const bubbleB = buildBubble({
    header: buildBrandHeader('常見問題｜內容與費用'),
    bodyContents: [
      {
        type: 'text',
        text: '左右滑動，看看內容與費用：',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
      messageButton('一份教材有什麼？', '一份教材有什麼', 'secondary'),
      messageButton('一個月會拿到什麼？', '一個月有什麼', 'secondary'),
      messageButton('月繳為什麼是 3 期？', '為什麼是三期', 'secondary'),
      messageButton('費用包含什麼？', '費用包含什麼', 'secondary'),
      messageButton('怎麼做到個人化？', '怎麼個人化', 'secondary'),
      messageButton('有聽力口說嗎？', '有聽力嗎', 'secondary'),
    ],
    footerButtons: [uriButton('看完整使用說明', `${base}/guide`, false)],
  })

  return {
    type: 'flex',
    altText: '家長最常問的問題，左右滑動點一下看解答',
    quickReply: buildQuickReply([
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '一份教材有什麼', text: '一份教材有什麼' },
      { label: '費用怎麼算', text: '費用怎麼算' },
      { label: '適合幾年級', text: '適合幾年級' },
      { label: '找真人', text: '找真人' },
    ]),
    contents: {
      type: 'carousel',
      contents: [bubbleA, bubbleB],
    },
  }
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
    header: buildBrandHeader('3 分鐘弱點體檢 🩺', '紙屬英文 PaperBond ↗', base),
    bodyContents: [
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
    altText: '孩子怎麼用？不用註冊帳號，可共用爸媽手機或綁定孩子自己的 LINE',
    quickReply: buildQuickReply([
      { label: '綁定孩子LINE', text: '綁定孩子LINE' },
      { label: '會不會偷看答案', text: '會不會偷看答案' },
      { label: '沒印表機怎麼辦', text: '沒印表機怎麼辦' },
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
        title: '共用爸媽裝置，或孩子沒手機／沒 LINE',
        detail: '切換到孩子模式後再交給孩子；若孩子有平板或電腦但沒 LINE，也可開啟免登入書桌連結。',
        uiHint: '在家長書桌的「交給孩子作答」點「在這台裝置開始寫」。',
      }),
      buildOptionCard({
        badge: '方法 2',
        title: '綁定孩子自己的 LINE（最推薦）',
        detail: '孩子用自己的 LINE 加好友並輸入 6 碼，教材做好時就能收到通知。後續教材需交卷後申請，不會每週自動產生。',
        uiHint: '點下方「立即產生孩子綁定碼」或總覽「孩子 LINE 綁定與書桌設定」',
      }),
    ],
    footerButtons: [
      messageButton('立即產生孩子綁定碼', '綁定孩子LINE', 'primary'),
      uriButton('打開總覽去操作', `${base}/dashboard`, false),
      uriButton('看 1 分鐘圖解', `${base}/guide#study-desk`, false),
    ],
  })
}

export function buildLearningProgressFlexMessage(siteUrl = DEFAULT_SITE_URL, isLinked = false): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '孩子在書桌作答，家長可以看進度；綁定 LINE 可收交卷摘要',
    header: buildBrandHeader('孩子做了我看得到嗎？'),
    bodyContents: [
      buildQA('存好草稿就能查進度', '孩子從 LINE 或分享連結開啟的是同一份教材。作答存好後，家長重新開啟總覽就看得到進度。家長 LINE 已綁定時，也可傳「本週教材」查詢。'),
      buildQA('交卷後收到學習摘要', '家長綁定自己的 LINE 並加官方帳號好友後，主課交卷會收到摘要，可看客觀題答對、答錯與未作答題數，點進去看解析與學習建議。'),
      buildQA('孩子在 LINE 收教材與複習提醒', '孩子用自己的 LINE 綁定並加好友後，新教材開放時會收到連結。符合複習提醒條件時，LINE 也會帶孩子回到複習頁。'),
    ],
    footerButtons: isLinked
      ? [messageButton('查本週教材與進度', '本週教材', 'primary')]
      : [uriButton('打開家長總覽', `${base}/dashboard`, true)],
  })
}

export function buildAnswerSecurityFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '家長可設定交卷後孩子能否看答案，家長解答本不會出現在孩子書桌',
    quickReply: buildQuickReply([
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '怎麼用', text: '怎麼用' },
      { label: '本週教材', text: '本週教材' },
      { label: '常見問題', text: '常見問題' },
    ]),
    header: buildBrandHeader('答案與解答本機制'),
    bodyContents: [
      buildStepRow('1', '交卷前看不到答案', '孩子專屬書桌不會出現家長解答本，作答也會自動存檔。'),
      buildStepRow('2', '交卷後怎麼批改與看答案？', '選擇題交卷立即自動批改；寫作與開放題不計入客觀題分數，會附參考答案與中文解析。家長也可在書桌設定關閉對錯顯示。'),
      buildStepRow('3', '家長怎麼收報告？', '家長另行綁定 LINE 並保持好友狀態，就能接收交卷報告。也能直接到家長書桌查看。'),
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
        uiHint: '書桌點「在這台裝置開始（孩子模式）」或「孩子 LINE 綁定與書桌設定」',
      }),
      buildOptionCard({
        badge: '印出來',
        title: '喜歡用紙筆也沒問題',
        detail: '可下載乾淨版學生教材 PDF 印出來，解答另外收在家長端。',
        uiHint: '展開「下載 PDF」→「下載學生教材」',
      }),
      {
        type: 'text',
        text: '目前不提供郵寄實體紙本。',
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      },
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
      buildStepRow('1', '孩子交卷後直接選難度', '交卷畫面下方可點選難度感受與下次想看的主題；爸媽也能隨時「補充孩子近況」。'),
      buildStepRow('2', '點「太簡單／剛剛好／太難」', '也可補一句觀察，例如「單字懂但閱讀常卡住」。'),
      buildStepRow('3', '下週教材自動微調', '系統會依回饋與本週作答表現調整下一週深度。'),
    ],
    footerButtons: [uriButton('打開本週教材', `${base}/dashboard`, true)],
  })
}

export function buildCancelRefundFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '期滿自動停止不續約，可隨時申請提前終止或退費',
    quickReply: buildQuickReply([
      { label: '費用怎麼算', text: '費用怎麼算' },
      { label: '本週教材', text: '本週教材' },
      { label: '找真人', text: '找真人' },
    ]),
    header: buildBrandHeader('提前終止與退費說明'),
    bodyContents: [
      buildStepRow('1', '期滿自動停止，不自動續約', '月繳扣滿 3 期即停，年繳一次付清，都不會自動續扣。'),
      buildStepRow('2', '停止後續扣款（用完當期）', '月繳可直接在「訂閱管理」點「停止後續扣款」，未開始期數不收費，當期仍可用到結束。'),
      buildStepRow('3', '即時終止並退費', '若需立即終止並依剩餘日數比例退費，請寄信至 paperbond@jjmowlab.com，附上帳號 Email 與孩子名字。'),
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
      buildQA('兩個小孩可以一起用嗎？', '可以！同一帳號可新增多位孩子，程度、進度分開算；費用以每位孩子計算。'),
      buildQA('爸媽都能綁 LINE，或孩子換手機嗎？', '每個家長帳號與每位孩子各自對應 1 個 LINE；若孩子換手機或平板，重新產生 6 碼輸入即可換綁。用 LINE 登入並保持好友即可收通知。'),
      buildQA('換手機登入或修改年級／課本？', '使用原本登入的 LINE 或 Email 登入即可，教材與紀錄都在；孩子的年級、課本與興趣隨時可在總覽「孩子設定」修改。'),
    ],
    footerButtons: [uriButton('打開總覽檢查', `${base}/dashboard`, true)],
  })
}

export function buildGreetingFlexMessage({
  siteUrl = DEFAULT_SITE_URL,
  displayName,
  kind = 'greeting',
  isLinked = false,
}: {
  siteUrl?: string
  displayName?: string | null
  kind?: 'greeting' | 'thanks'
  isLinked?: boolean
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
    quickReply: isLinked ? buildParentQuickReply() : buildDefaultQuickReply(),
    header: buildBrandHeader(title, '紙屬英文 PaperBond ↗', base),
    bodyContents: [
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

export function buildValuePriceFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '費用包含什麼？線上交付、每份依孩子編排、會考規格把關',
    quickReply: buildQuickReply([
      { label: '一份教材有什麼', text: '一份教材有什麼' },
      { label: '一個月有什麼', text: '一個月有什麼' },
      { label: '為什麼是三期', text: '為什麼是三期' },
      { label: '費用怎麼算', text: '費用怎麼算' },
    ]),
    header: buildBrandHeader('費用包含什麼？'),
    bodyContents: [
      {
        type: 'text',
        text: '不是內容縮水，是省掉不必要的成本：',
        size: 'sm',
        weight: 'bold',
        color: COLOR_INK,
        wrap: true,
      },
      buildStepRow('1', '不印刷、不郵寄', '線上交付，喜歡紙筆再自己下載列印。'),
      buildStepRow('2', '每份依孩子重新編排', '依興趣、程度與作答表現決定下一份練什麼。'),
      buildStepRow('3', '品質把關不打折', '會考命題大腦（近五年會考 215 題）＋每週品質檢查。'),
      buildStepRow('4', '為品質設名額上限', '額滿先候補、不收費。'),
      {
        type: 'text',
        text: '第一份完整教材免費、免綁卡，先試再決定。',
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      },
    ],
    footerButtons: [
      uriButton('免費試看樣張', `${base}/sample`, true),
      uriButton('看方案與費用', `${base}/billing`, false),
    ],
  })
}

export function buildContentOverviewFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '一份教材：主課閱讀練習、隔天快速複習、家長中文解析',
    quickReply: buildQuickReply([
      { label: '一個月有什麼', text: '一個月有什麼' },
      { label: '費用怎麼算', text: '費用怎麼算' },
      { label: '怎麼個人化', text: '怎麼個人化' },
      { label: '有聽力嗎', text: '有聽力嗎' },
    ]),
    header: buildBrandHeader('一份教材有什麼？'),
    bodyContents: [
      buildQA('主課（每天約 10 分鐘，分幾天寫完）', '依孩子興趣挑的真實知識文章，搭配本份重點單字、一個文法重點與閱讀、寫作練習。'),
      buildQA('隔天快速複習', '交卷後再做幾題複習，把剛學的記牢。'),
      buildQA('給爸媽', '家長端有解答與中文解析，交卷自動批改，報告附聊天話題。'),
      {
        type: 'text',
        text: '網頁可朗讀英文、自動存檔；交卷後依家長設定顯示答案。',
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      },
    ],
    footerButtons: [uriButton('免費試看完整一份', `${base}/sample`, true)],
  })
}

export function buildMonthlyPlanFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '月繳最多 4 份、年繳最多 48 份，寫完交卷後再申請下一份',
    quickReply: buildQuickReply([
      { label: '一份教材有什麼', text: '一份教材有什麼' },
      { label: '為什麼是三期', text: '為什麼是三期' },
      { label: '提前終止或退費', text: '怎麼退費' },
      { label: '兩個小孩怎麼用', text: '兩個小孩怎麼用' },
    ]),
    header: buildBrandHeader('一個月會拿到什麼？'),
    bodyContents: [
      buildQA(monthlySchedule, '每個服務月最多 4 份（約一週一份），3 期共最多 12 份，第 3 期後自動停止。'),
      buildQA('年繳 ' + annualPrice, '全年最多 48 份，功能和月繳完全一樣。'),
      {
        type: 'text',
        text: '每份怎麼接下一份：',
        size: 'sm',
        weight: 'bold',
        color: COLOR_INK,
        wrap: true,
      },
      buildStepRow('1', '孩子寫完交卷', '家長綁定 LINE 並加入好友可收報告。'),
      buildStepRow('2', '孩子點難度感受', '交卷後點「太簡單／剛剛好／有點難」和下次想看的主題。'),
      buildStepRow('3', '申請下一份', '依作答與回饋重新設計，做好 LINE 通知你。'),
      {
        type: 'text',
        text: '不會每週自動硬塞：寫完交卷後再申請下一份；若當週忙碌也可在總覽點「本週先暫停一次」。費用以每位孩子計算。',
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      },
    ],
    footerButtons: [
      uriButton('打開本週教材', `${base}/dashboard`, true),
      uriButton('看方案與費用', `${base}/billing`, false),
    ],
  })
}

export function buildDeliveryTimingFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '第一份完成資料後自動製作，做好會在這裡通知你',
    quickReply: buildQuickReply([
      { label: '一個月有什麼', text: '一個月有什麼' },
      { label: '沒收到通知', text: '沒收到通知' },
      { label: '找真人', text: '找真人' },
    ]),
    header: buildBrandHeader('教材什麼時候好？'),
    bodyContents: [
      buildStepRow('1', '第一份', '完成孩子資料後自動排入製作。'),
      buildStepRow('2', '之後每份', '交卷後在總覽申請下一份就會開始製作。'),
      buildStepRow('3', '做好會通知', '綁定 LINE 的話，完成就會在這裡通知你。'),
      {
        type: 'text',
        text: '名額額滿時會先候補，有名額再 Email 通知。',
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      },
    ],
    footerButtons: [uriButton('打開總覽看進度', `${base}/dashboard`, true)],
  })
}

export function buildAiTrustFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: 'AI 在幕後協助教材設計，並以會考命題知識與品質檢查把關',
    quickReply: buildQuickReply([
      { label: '一份教材有什麼', text: '一份教材有什麼' },
      { label: '怎麼個人化', text: '怎麼個人化' },
      { label: '費用怎麼算', text: '費用怎麼算' },
    ]),
    header: buildBrandHeader('AI 做的教材可靠嗎？'),
    bodyContents: [
      buildQA('AI 做什麼？', 'AI 在幕後協助找資料與設計題目，孩子仍要自己讀、自己答。'),
      buildQA('品質怎麼把關？', '以近五年國中會考英文 215 題拆解出的命題知識當品質底線，每份還有品質檢查。'),
      buildQA('文章內容', '從可靠的真實資訊篩選，再改寫成孩子讀得懂的英文。'),
    ],
    footerButtons: [uriButton('免費試看樣張', `${base}/sample`, true)],
  })
}

export function buildPersonalizationFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '依孩子興趣、程度、學校進度與每週作答回饋持續調整',
    quickReply: buildQuickReply([
      { label: '一份教材有什麼', text: '一份教材有什麼' },
      { label: '覺得太難或太簡單', text: '覺得太難或太簡單' },
      { label: '適合幾年級', text: '適合幾年級' },
    ]),
    header: buildBrandHeader('怎麼做到專屬個人化？'),
    bodyContents: [
      buildStepRow('1', '從孩子的興趣出發', '喜歡籃球、遊戲、動物，都能變成真實知識文章。'),
      buildStepRow('2', '對齊程度與學校進度', '參考年級、課本版本與起點程度。'),
      buildStepRow('3', '每份都跟著調整', '依作答表現與你的回饋，決定下一份練什麼。'),
      {
        type: 'text',
        text: '孩子興趣變了？在孩子檔案更新興趣主題，下一份會重新搭配。',
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      },
    ],
    footerButtons: [uriButton('打開總覽調整', `${base}/dashboard`, true)],
  })
}

export function buildComparisonFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '每份依孩子興趣與錯題重新設計，每天 10 分鐘可搭配學校或補習',
    quickReply: buildQuickReply([
      { label: '一份教材有什麼', text: '一份教材有什麼' },
      { label: '費用怎麼算', text: '費用怎麼算' },
      { label: '怎麼個人化', text: '怎麼個人化' },
    ]),
    header: buildBrandHeader('跟補習、講義有什麼不同？'),
    bodyContents: [
      buildQA('每份都為孩子做', '依孩子興趣、程度和錯題重新設計，不是同一本講義大家一起寫。'),
      buildQA('家長不用備課', '學生教材＋家長解答一次給，孩子交卷自動批改。'),
      buildQA('在家輕鬆搭配', '每天約 10 分鐘，可以和學校、補習一起用。'),
    ],
    footerButtons: [uriButton('免費試看樣張', `${base}/sample`, true)],
  })
}

export function buildListeningSpeakingFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '網頁支援裝置朗讀英文；目前無口說錄音評分，寫作為文字輸入或印出紙本',
    quickReply: buildQuickReply([
      { label: '一份教材有什麼', text: '一份教材有什麼' },
      { label: '沒印表機怎麼辦', text: '沒印表機怎麼辦' },
      { label: '孩子怎麼用', text: '孩子怎麼用' },
    ]),
    header: buildBrandHeader('有聽力、口說嗎？'),
    bodyContents: [
      buildQA('聽英文', '網頁可用裝置朗讀把英文念出來，孩子可以邊聽邊讀。'),
      buildQA('口說', '目前沒有口說錄音評分，重點放在閱讀、單字、文法與寫作。'),
      buildQA('寫作', '網頁作答是文字輸入；想手寫可以下載學生教材印出來。'),
    ],
    footerButtons: [uriButton('免費試看樣張', `${base}/sample`, true)],
  })
}

export function buildParentSupportFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '爸媽不用很會英文也能陪：有中文解析、自動批改與聊天話題',
    quickReply: buildQuickReply([
      { label: '會不會偷看答案', text: '會不會偷看答案' },
      { label: '孩子怎麼用', text: '孩子怎麼用' },
      { label: '一份教材有什麼', text: '一份教材有什麼' },
    ]),
    header: buildBrandHeader('爸媽英文不好也能陪'),
    bodyContents: [
      buildStepRow('1', '不用會英文也能陪', '家長端有解答與解析，看得懂孩子錯在哪。'),
      buildStepRow('2', '交卷後自動批改', '家長綁定 LINE 並加入好友後可收交卷報告。'),
      buildStepRow('3', '用中文聊就好', '報告有時會附「今天可以跟孩子聊聊」的話題。'),
    ],
    footerButtons: [uriButton('打開本週教材', `${base}/dashboard`, true)],
  })
}

export function buildCapacityWaitlistFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '為維持教材品質設有內部容量上限，額滿可先免費登記候補',
    quickReply: buildQuickReply([
      { label: '免費試看', text: '免費試看' },
      { label: '費用怎麼算', text: '費用怎麼算' },
      { label: '找真人', text: '找真人' },
    ]),
    header: buildBrandHeader('名額與候補'),
    bodyContents: [
      buildQA('為什麼有名額？', '為了維持每份教材品質，系統有容量上限。'),
      buildQA('額滿怎麼辦？', '可以先登記候補，不收費；有名額會 Email 通知你。'),
      buildQA('已經在用的孩子？', '不受影響，照常拿教材。'),
    ],
    footerButtons: [uriButton('看目前名額', `${base}/`, true)],
  })
}

export function buildPlanTermFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '因為台灣線上教學消保規範不能自動續約扣款，月繳採三個月一期短約，到期自動停止，中途也可隨時終止退費',
    quickReply: buildQuickReply([
      { label: '免費試看', text: '免費試看' },
      { label: '一個月有什麼', text: '一個月有什麼' },
      { label: '提前終止或退費', text: '怎麼退費' },
      { label: '找真人', text: '找真人' },
    ]),
    header: buildBrandHeader('月繳為什麼是 3 期？'),
    bodyContents: [
      buildQA('遵循台灣消保規範，不設自動續約', '因為台灣對線上教學服務有消費者保護規範，不能透過自動續約扣款來延長契約。所以我們把月繳設計成三個月一期的短約（' + monthlySchedule + '，按月扣款而非一次預扣）。'),
      buildQA('到期自動停止，不用怕忘記取消', '三個月到期就停止扣款，想繼續再由你決定，不用擔心忘記取消。（第一份完整教材免費、免綁卡，可先試過再決定。）'),
      buildQA('中途不想繼續，隨時可停可退', '沒有綁死：月繳隨時可在「訂閱管理」點「停止後續扣款」（未開始期數不收費）；若需即時終止與按比例退費，也可隨時來信辦理。'),
    ],
    footerButtons: [
      uriButton('看退款與終止說明', `${base}/refund`, true),
      uriButton('看方案與費用', `${base}/billing`, false),
    ],
  })
}

export function buildAiMisuseFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '擔心孩子用 AI 寫答案？可下載空白 PDF 印出來手寫，報告也會標出異常作答與聊天話題',
    quickReply: buildQuickReply([
      { label: '怎麼列印', text: '怎麼列印' },
      { label: '家長怎麼看進度', text: '家長怎麼看進度' },
      { label: '會不會偷看答案', text: '會不會偷看答案' },
      { label: '找真人', text: '找真人' },
    ]),
    header: buildBrandHeader('擔心孩子用 AI 寫答案？'),
    bodyContents: [
      buildQA('想完全不碰螢幕', '下載空白學生 PDF 印出來，讓孩子用紙筆作答。'),
      buildQA('交卷報告幫你留意', '家長端看得到每一題的作答；答案看起來像隨手亂打時，報告會特別標出來。'),
      buildQA('聊兩句最準', '報告常附「今天可以跟孩子聊聊」的話題，用中文問問文章在講什麼，就知道有沒有真的讀進去。'),
      {
        type: 'text',
        text: '我們的立場：先自己想，再用 AI 幫忙解釋，不是拿 AI 交作業。',
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      },
    ],
    footerButtons: [
      messageButton('怎麼印出來寫？', '怎麼列印', 'primary'),
      uriButton('打開本週教材', `${base}/dashboard`, false),
    ],
  })
}

export function buildBotIdentityFlexMessage({
  displayName,
  isLinked = false,
}: {
  displayName?: string | null
  isLinked?: boolean
}): Record<string, unknown> {
  const title = displayName ? `${displayName}，我是紙屬英文小幫手 🤖` : '我是紙屬英文小幫手 🤖'
  return buildBubbleMessage({
    altText: '我是自動小幫手，不是 AI 聊天；需要真人可以點請真人來回覆',
    quickReply: isLinked ? buildParentQuickReply() : buildDefaultQuickReply(),
    header: buildBrandHeader(title),
    bodyContents: [
      {
        type: 'text',
        text: '老實說，我是自動小幫手：照你打的關鍵字找出最相關的說明，不是 AI 聊天，也不會亂編答案。',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
      buildQA('想跟團隊真人聊？', '點下面按鈕，真人看到會盡快在這裡回你。'),
    ],
    footerButtons: [
      messageButton('請真人來回覆', '找真人', 'primary'),
      messageButton('看常見問題', '常見問題', 'secondary'),
    ],
  })
}

const CANONICAL_INTENT_BUTTON: Partial<Record<CorpusIntent, { label: string; text: string }>> = {
  study_desk: { label: '孩子怎麼寫教材？', text: '孩子怎麼寫' },
  learning_progress: { label: '孩子做了我看得到嗎？', text: '家長怎麼看進度' },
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
  value_price: { label: '費用包含什麼？', text: '費用包含什麼' },
  content_overview: { label: '一份教材有什麼？', text: '一份教材有什麼' },
  monthly_plan: { label: '一個月會拿到什麼？', text: '一個月有什麼' },
  delivery_timing: { label: '教材什麼時候好？', text: '教材好了嗎' },
  ai_trust: { label: 'AI 做的可靠嗎？', text: '是AI做的嗎' },
  personalization: { label: '怎麼做到個人化？', text: '怎麼個人化' },
  comparison: { label: '跟補習講義差在哪？', text: '跟補習班差在哪' },
  listening_speaking: { label: '有聽力或口說嗎？', text: '有聽力嗎' },
  parent_support: { label: '爸媽英文不好能陪嗎？', text: '我英文不好可以陪嗎' },
  capacity_waitlist: { label: '還有名額或候補嗎？', text: '還有名額嗎' },
  plan_term: { label: '月繳為什麼是 3 期？', text: '為什麼是三期' },
  ai_misuse: { label: '孩子用 AI 寫怎麼辦？', text: '孩子用AI作答怎麼辦' },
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
    header: buildBrandHeader('這題我怕答不準 🤔'),
    bodyContents: [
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
    case 'learning_progress':
      return buildLearningProgressFlexMessage(siteUrl, isLinked)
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
    case 'value_price':
      return buildValuePriceFlexMessage(siteUrl)
    case 'content_overview':
      return buildContentOverviewFlexMessage(siteUrl)
    case 'monthly_plan':
      return buildMonthlyPlanFlexMessage(siteUrl)
    case 'delivery_timing':
      return buildDeliveryTimingFlexMessage(siteUrl)
    case 'ai_trust':
      return buildAiTrustFlexMessage(siteUrl)
    case 'personalization':
      return buildPersonalizationFlexMessage(siteUrl)
    case 'comparison':
      return buildComparisonFlexMessage(siteUrl)
    case 'listening_speaking':
      return buildListeningSpeakingFlexMessage(siteUrl)
    case 'parent_support':
      return buildParentSupportFlexMessage(siteUrl)
    case 'capacity_waitlist':
      return buildCapacityWaitlistFlexMessage(siteUrl)
    case 'plan_term':
      return buildPlanTermFlexMessage(siteUrl)
    case 'ai_misuse':
      return buildAiMisuseFlexMessage(siteUrl)
    case 'bot_identity':
      return buildBotIdentityFlexMessage({ displayName, isLinked })
    case 'greeting':
      return buildGreetingFlexMessage({ siteUrl, displayName, kind: 'greeting', isLinked })
    case 'thanks':
      return buildGreetingFlexMessage({ siteUrl, displayName, kind: 'thanks', isLinked })
    case 'human_handoff':
      return buildHumanHandoffFlexMessage()
    case 'wake':
      return buildMenuFlexMessage({ siteUrl, displayName, isLinked })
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
  childId,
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
  difficultyFeel = null,
  isFreeWeek1UnlockMode = false,
  nextTopicWish = null,
  customTopicNote = null,
  missedConceptHint = null,
  siteUrl = DEFAULT_SITE_URL,
}: {
  materialId?: string
  childId?: string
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
  difficultyFeel?: 'easy' | 'just_right' | 'hard' | null
  isFreeWeek1UnlockMode?: boolean
  nextTopicWish?: 'keep_interest' | 'try_new' | 'exam_sprint' | 'custom' | null
  customTopicNote?: string | null
  missedConceptHint?: string | null
  siteUrl?: string
}): Record<string, unknown> {
  const path = materialId ? `/materials/${encodeURIComponent(materialId)}#results` : '/dashboard'
  const reportUrl = `${cleanSiteUrl(siteUrl)}${path}`
  const billingUrl = childId
    ? `${cleanSiteUrl(siteUrl)}/billing?childId=${encodeURIComponent(childId)}`
    : `${cleanSiteUrl(siteUrl)}/billing`
  const titleText = materialTitle?.trim()
    ? `${childName} 已交卷《${materialTitle.trim()}》`
    : `${childName} 已提交本週英文教材`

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
        statsRow('客觀題答錯', `${objectiveIncorrect} 題`, objectiveIncorrect > 0 ? COLOR_HINT : COLOR_BODY),
        ...(unanswered > 0 ? [statsRow('未作答', `${unanswered} 題`, COLOR_MUTED)] : []),
        ...(openReview > 0 ? [statsRow('開放題（不計分）', `${openReview} 題`, COLOR_MUTED)] : []),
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

  const difficultyLabel = difficultyFeel === 'easy'
    ? '有點簡單'
    : difficultyFeel === 'just_right'
      ? '剛剛好'
      : difficultyFeel === 'hard'
        ? '有點難'
        : null

  if (difficultyLabel) {
    bodyContents.push({
      type: 'text',
      text: `${childName}覺得這次難度：${difficultyLabel}`,
      size: 'xs',
      color: COLOR_BODY,
      wrap: true,
      margin: 'sm',
    })
  }

  const wishLabel = nextTopicWish === 'custom' && customTopicNote?.trim()
    ? `想看「${customTopicNote.trim()}」`
    : nextTopicWish === 'keep_interest'
      ? '想繼續目前這個興趣主題'
      : nextTopicWish === 'try_new'
        ? '想換一個新主題試試看'
        : nextTopicWish === 'exam_sprint'
          ? '想加強準備即將到來的段考'
          : null

  if (wishLabel) {
    bodyContents.push({
      type: 'text',
      text: `${childName}許願下次：${wishLabel}`,
      size: 'xs',
      color: COLOR_BODY,
      wrap: true,
      margin: 'xs',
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

  if (isFreeWeek1UnlockMode) {
    const blueprintLines: string[] = []
    if (missedConceptHint?.trim()) {
      blueprintLines.push(`• 下一次建議多練一次：${missedConceptHint.trim().slice(0, 70)}`)
    } else if (objectiveCorrect + objectiveIncorrect === 0) {
      blueprintLines.push('• 目前沒有可計分的線上作答，請搭配紙本或開放題內容一起看。')
    } else if (unanswered > 0) {
      blueprintLines.push('• 還有未作答的題目，可以先和孩子確認哪裡卡住。')
    } else if (objectiveIncorrect === 0) {
      blueprintLines.push('• 這次已計分的客觀題都答對了，可以請孩子說說解題方法。')
    }
    if (wishLabel) {
      blueprintLines.push(`• 納入孩子許願：${wishLabel}`)
    }
    if (blueprintLines.length === 0) {
      blueprintLines.push('• 已整理本次作答表現，下一份會依孩子目前步調延續練習')
    }
    bodyContents.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#ecfdf5',
      borderColor: '#a7f3d0',
      borderWidth: '1px',
      cornerRadius: '10px',
      paddingAll: '12px',
      spacing: 'xs',
      margin: 'md',
      contents: [
        {
          type: 'text',
          text: '下一份，我們建議這樣練',
          size: 'xs',
          weight: 'bold',
          color: '#065f46',
          wrap: true,
        },
        ...blueprintLines.map((line) => ({
          type: 'text',
          text: line,
          size: 'xs',
          color: COLOR_BODY,
          wrap: true,
        })),
      ],
    })
  }

  const footerButtons = isFreeWeek1UnlockMode
    ? [
        uriButton('查看作答結果與解析', reportUrl, true),
        uriButton('了解第 2 份續讀方案', billingUrl, false),
      ]
    : [uriButton('查看學習成果', reportUrl, true)]

  return buildBubbleMessage({
    altText: `${titleText}｜答對 ${objectiveCorrect} 題、待複習 ${objectiveIncorrect} 題、未作答 ${unanswered} 題`,
    header: buildBrandHeader('本次學習報告'),
    bodyContents,
    footerButtons,
  })
}

export function buildHomeworkCompletedHookFlexMessage({
  childId,
  materialId,
  childName,
  materialTitle,
  hwCorrect,
  hwTotal,
  isFreeWeek1UnlockMode,
  siteUrl = DEFAULT_SITE_URL,
}: {
  childId: string
  materialId: string
  childName: string
  materialTitle?: string | null
  hwCorrect: number
  hwTotal: number
  isFreeWeek1UnlockMode: boolean
  siteUrl?: string
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const reportUrl = `${base}/materials/${encodeURIComponent(materialId)}#results`
  const billingUrl = `${base}/billing?childId=${encodeURIComponent(childId)}`
  const cleanTitle = materialTitle?.trim() ? `《${materialTitle.trim()}》` : '本份教材'
  const scoreLine = hwTotal > 0 ? `隔天複習選擇題答對 ${hwCorrect} / ${hwTotal} 題。` : '已完成隔天提取複習。'

  const heading = `${childName} 完成隔天複習囉！`

  const bodyContents: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: heading,
      weight: 'bold',
      size: 'md',
      color: COLOR_INK,
      wrap: true,
    },
    {
      type: 'text',
      text: `${cleanTitle}：${scoreLine}`,
      size: 'sm',
      color: COLOR_BODY,
      wrap: true,
      margin: 'sm',
    },
  ]

  if (isFreeWeek1UnlockMode) {
    bodyContents.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#f7f3e8',
      cornerRadius: '8px',
      paddingAll: '10px',
      margin: 'md',
      contents: [
        {
          type: 'text',
          text: `孩子已完成主課和複習。想接著練習，可以先查看第 2 份教材的續讀方案。`,
          size: 'xs',
          color: COLOR_BODY,
          wrap: true,
        },
      ],
    })
  }

  const footerButtons = isFreeWeek1UnlockMode
    ? [
        uriButton('查看作答紀錄', reportUrl, true),
        uriButton('了解第 2 份續讀方案', billingUrl, false),
      ]
    : [uriButton('查看作答紀錄', reportUrl, true)]

  return buildBubbleMessage({
    altText: heading,
    header: buildBrandHeader('隔天複習完成通知'),
    bodyContents,
    footerButtons,
  })
}

export function buildChildBindPromptFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '請直接輸入爸媽給你的 6 位數綁定碼',
    quickReply: buildQuickReply([
      { label: '取消綁定', text: '取消綁定' },
      { label: '我是家長', text: '我是家長' },
    ]),
    header: buildBrandHeader('🎒 孩子 LINE 帳號綁定', '紙屬英文 PaperBond', base),
    bodyContents: [
      {
        type: 'text',
        text: '歡迎來到紙屬英文！綁定完成後，保持好友狀態即可接收新教材，點開就能寫。',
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
            text: '👉 請直接輸入 6 位數綁定碼',
            size: 'sm',
            weight: 'bold',
            color: COLOR_HINT,
            wrap: true,
          },
          {
            type: 'text',
            text: '例如：482916（向爸媽索取，15 分鐘內有效）',
            size: 'xs',
            color: COLOR_BODY,
            wrap: true,
          },
        ],
      },
    ],
    footerButtons: [messageButton('取消，我不是要綁定', '取消綁定', 'secondary')],
  })
}

export function buildChildBindFormatHintFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '請只輸入爸媽給你的 6 個數字喔！',
    quickReply: buildQuickReply([
      { label: '取消綁定', text: '取消綁定' },
      { label: '我是家長', text: '我是家長' },
    ]),
    header: buildBrandHeader('還差一點點！請輸入 6 碼數字', '紙屬英文 PaperBond', base),
    bodyContents: [
      {
        type: 'text',
        text: '剛才收到的不是 6 位數綁定碼喔！請只輸入爸媽傳給你的 6 個數字（例如 482916）。',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
      {
        type: 'text',
        text: '還沒有號碼的話，請爸媽打開紙屬英文點「孩子 LINE 綁定與書桌設定」，或在官方帳號傳「綁定孩子LINE」。',
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      },
    ],
    footerButtons: [messageButton('取消，我不是要綁定', '取消綁定', 'secondary')],
  })
}

export function buildChildBindCancelledFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '已離開孩子綁定模式，有需要隨時再點回來喔',
    quickReply: buildDefaultQuickReply(),
    header: buildBrandHeader('已取消孩子綁定模式', '紙屬英文 PaperBond ↗', base),
    bodyContents: [
      {
        type: 'text',
        text: '沒問題！如果你是家長，可以從下方領取免費教材或先試看樣張；如果之後要幫孩子綁定，隨時再點「我是小孩，要綁定帳號」。',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
    ],
    footerButtons: [
      uriButton('領取第一份免費教材', `${base}/`, true),
      uriButton('免登入先試看樣張', `${base}/sample`, false),
      messageButton('🎒 我是小孩，要綁定帳號', '我是小孩，要綁定帳號', 'secondary'),
    ],
  })
}

export function buildChildBindSuccessFlexMessage({
  childName,
  studyUrl,
  latestMaterialTitle,
}: {
  childName: string
  studyUrl: string
  latestMaterialTitle?: string | null
  siteUrl?: string
}): Record<string, unknown> {
  const hasLatest = Boolean(latestMaterialTitle?.trim())
  return buildBubbleMessage({
    altText: `${childName} 綁定成功！之後新教材會直接送到這裡`,
    quickReply: buildChildQuickReply(),
    header: buildBrandHeader(`嗨 ${childName}，綁定成功！🎉`, '紙屬英文兒童書桌', studyUrl),
    bodyContents: [
      {
        type: 'text',
        text: hasLatest
          ? `你已經連上專屬書桌！目前最新的教材《${latestMaterialTitle!.trim()}》已經準備好了。`
          : '你已經連上專屬書桌！之後新教材做好時，會直接送到這裡給你。',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
      {
        type: 'text',
        text: '點開免登入就能寫，系統會自動存檔，寫完再按交卷就好囉！',
        size: 'xs',
        color: COLOR_MUTED,
        wrap: true,
      },
    ],
    footerButtons: [
      uriButton(hasLatest ? '打開本週教材' : '打開我的專屬書桌', studyUrl, true),
    ],
  })
}

export function buildChildBindErrorFlexMessage(
  reason: 'parent_conflict' | 'invalid_code' | 'locked' | 'inactive',
  siteUrl = DEFAULT_SITE_URL,
): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  if (reason === 'parent_conflict') {
    return buildBubbleMessage({
      altText: '這個 LINE 已綁定家長帳號，請把綁定碼傳到孩子的手機輸入',
      header: buildBrandHeader('這是家長的 LINE 帳號喔'),
      bodyContents: [
        {
          type: 'text',
          text: '你現在使用的 LINE 已經是家長帳號了，沒辦法綁定成孩子。',
          size: 'sm',
          color: COLOR_BODY,
          wrap: true,
        },
        {
          type: 'text',
          text: '請讓孩子用「自己的手機或平板」加入 @931kxayl，再輸入 6 碼綁定碼！',
          size: 'xs',
          color: COLOR_HINT,
          weight: 'bold',
          wrap: true,
        },
      ],
      footerButtons: [uriButton('前往家長總覽', `${base}/dashboard`, true)],
    })
  }

  if (reason === 'locked') {
    return buildBubbleMessage({
      altText: '輸入錯誤次數過多，請 15 分鐘後再試',
      header: buildBrandHeader('先休息 15 分鐘再試'),
      bodyContents: [
        {
          type: 'text',
          text: '綁定碼連續輸入錯誤太多次了，為了保護帳號安全，請 15 分鐘後再請爸媽產生新的一組 6 碼。',
          size: 'sm',
          color: COLOR_BODY,
          wrap: true,
        },
      ],
    })
  }

  if (reason === 'inactive') {
    return buildBubbleMessage({
      altText: '找不到使用中的孩子資料，請聯絡爸媽確認',
      header: buildBrandHeader('目前無法綁定'),
      bodyContents: [
        {
          type: 'text',
          text: '這組綁定碼對應的孩子資料已停用，請爸媽從家長總覽重新產生綁定碼。',
          size: 'sm',
          color: COLOR_BODY,
          wrap: true,
        },
      ],
    })
  }

  return buildBubbleMessage({
    altText: '綁定碼不正確或已過期，請向爸媽索取新的 6 碼',
    header: buildBrandHeader('綁定碼不對或已過期'),
    bodyContents: [
      {
        type: 'text',
        text: '這組 6 碼可能有打錯、已經用過，或超過 15 分鐘了。請爸媽重新按一次「孩子 LINE 綁定與書桌設定」取得新號碼，再傳給我喔！',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
    ],
    footerButtons: [messageButton('重新輸入綁定碼', '我是小孩，要綁定帳號', 'secondary')],
  })
}

export function buildParentChildBindCodeFlexMessage({
  childName,
  code,
  lineShareUrl,
  siteUrl = DEFAULT_SITE_URL,
  alreadyBoundLabel,
  alreadyBoundIsFriend,
}: {
  childName: string
  code: string
  lineShareUrl: string
  siteUrl?: string
  alreadyBoundLabel?: string | null
  alreadyBoundIsFriend?: boolean
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const bodyContents: Array<Record<string, unknown>> = [
    {
      type: 'box',
      layout: 'vertical',
      backgroundColor: COLOR_CARD,
      cornerRadius: '12px',
      paddingAll: '16px',
      spacing: 'xs',
      contents: [
        {
          type: 'text',
          text: '15 分鐘內有效 · 單次使用',
          size: 'xs',
          color: COLOR_MUTED,
          align: 'center',
        },
        {
          type: 'text',
          text: code,
          size: 'xxl',
          weight: 'bold',
          color: COLOR_INK,
          align: 'center',
        },
      ],
    },
  ]

  if (alreadyBoundLabel !== undefined && alreadyBoundLabel !== null) {
    const friendNote = alreadyBoundIsFriend === false ? '（目前未加好友或已封鎖）' : ''
    bodyContents.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#fef3c7',
      cornerRadius: '10px',
      paddingAll: '10px',
      contents: [
        {
          type: 'text',
          text: `提醒：${childName} 目前已綁定${alreadyBoundLabel ? `「${alreadyBoundLabel}」` : '一台裝置'}${friendNote}。在新手機輸入這組新 6 碼後，舊裝置會自動解除綁定。`,
          size: 'xs',
          color: '#92400e',
          wrap: true,
        },
      ],
    })
  }

  bodyContents.push({
    type: 'text',
    text: '點下方「一鍵轉傳給孩子」，訊息裡已經幫你寫好加好友和輸入步驟，直接傳到孩子的 LINE 就行了！',
    size: 'xs',
    color: COLOR_BODY,
    wrap: true,
  })

  return buildBubbleMessage({
    altText: `${childName} 的 6 碼 LINE 綁定碼：${code}（15 分鐘內有效）`,
    header: buildBrandHeader(`給 ${childName} 的綁定碼`, '紙屬英文 PaperBond ↗', base),
    bodyContents,
    footerButtons: [
      uriButton('一鍵轉傳給孩子', lineShareUrl, true),
      uriButton('管理孩子資料', `${base}/children`, false),
    ],
  })
}

export function buildParentChooseChildBindFlexMessage({
  children,
  siteUrl = DEFAULT_SITE_URL,
}: {
  children: Array<{ id: string; name: string; bound?: boolean }>
  siteUrl?: string
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const names = children.map(child => child.name.trim().normalize('NFKC').toLowerCase())
  if (new Set(names).size !== names.length) {
    return buildBubbleMessage({
      altText: '有同名的孩子，請到家長書桌確認後再產生綁定碼',
      header: buildBrandHeader('先確認是哪一位孩子'),
      bodyContents: [{ type: 'text', wrap: true, text: '孩子的暱稱相同，尚未產生綁定碼。請到家長書桌核對年級和教材，在該孩子的「孩子 LINE 綁定與書桌設定」產生綁定碼。' }],
      footerButtons: [uriButton('到家長書桌確認', `${base}/dashboard`, true)],
    })
  }
  const footerButtons: Array<Record<string, unknown>> = children.slice(0, 4).map((child) => {
    const badge = child.bound === true ? '（換綁）' : ''
    return messageButton(`幫 ${child.name} 產生綁定碼${badge}`, `幫 ${child.name} 產生綁定碼`, 'secondary')
  })
  if (children.length > 4) {
    footerButtons.push(uriButton('前往管理全部孩子', `${base}/children`, false))
  }
  return buildBubbleMessage({
    altText: '請選擇要綁定 LINE 的孩子',
    header: buildBrandHeader('要幫哪位孩子綁定 LINE？', '紙屬英文 PaperBond ↗', base),
    bodyContents: [
      {
        type: 'text',
        text: '每位孩子的教材與進度都是獨立的，請點選你要產生綁定碼的孩子：',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
    ],
    footerButtons,
  })
}

export function buildParentNoChildBindFlexMessage(siteUrl = DEFAULT_SITE_URL): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  return buildBubbleMessage({
    altText: '請先新增孩子資料，才能產生 6 碼 LINE 綁定碼',
    header: buildBrandHeader('還沒新增孩子資料喔', '紙屬英文 PaperBond ↗', base),
    bodyContents: [
      {
        type: 'text',
        text: '幫孩子建立基本資料後，就可以產生專屬的 6 碼 LINE 綁定碼，讓新教材自動送到他的手機。',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
    ],
    footerButtons: [uriButton('前往新增孩子資料', `${base}/children/new`, true)],
  })
}

export function buildParentChildBoundNoticeFlexMessage({
  childName,
  childLineDisplayName,
  siteUrl = DEFAULT_SITE_URL,
}: {
  childName: string
  childLineDisplayName?: string | null
  siteUrl?: string
}): Record<string, unknown> {
  const base = cleanSiteUrl(siteUrl)
  const label = childLineDisplayName?.trim()
    ? `${childName}（LINE：${childLineDisplayName.trim()}）`
    : childName
  return buildBubbleMessage({
    altText: `${childName} 的 LINE 已綁定完成！以後新教材會自動送到他的 LINE`,
    header: buildBrandHeader('孩子 LINE 綁定完成 ✅', '紙屬英文 PaperBond ↗', base),
    bodyContents: [
      {
        type: 'text',
        text: `${label} 已經成功綁定專屬書桌！`,
        size: 'md',
        weight: 'bold',
        color: COLOR_INK,
        wrap: true,
      },
      {
        type: 'text',
        text: '孩子保持好友狀態就能收到新教材。家長也需綁定並加入好友才能收到交卷報告。後續教材請在交卷後申請。',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
    ],
    footerButtons: [uriButton('查看孩子設定', `${base}/children`, true)],
  })
}

export function buildChildModeDeskFlexMessage({
  childName,
  studyUrl,
  latestMaterialTitle,
  weekNumber,
  progressLabel,
  ctaLabel,
}: {
  childName: string
  studyUrl: string
  latestMaterialTitle?: string | null
  weekNumber?: number | null
  progressLabel?: string | null
  ctaLabel?: string | null
  siteUrl?: string
}): Record<string, unknown> {
  const hasLatest = Boolean(latestMaterialTitle?.trim())
  const bodyContents: Array<Record<string, unknown>> = []

  if (hasLatest) {
    bodyContents.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: COLOR_CARD,
      cornerRadius: '12px',
      paddingAll: '14px',
      spacing: 'xs',
      contents: [
        ...(weekNumber ? [{
          type: 'text',
          text: `Week ${weekNumber}`,
          size: 'xs',
          weight: 'bold',
          color: COLOR_HINT,
        }] : []),
        {
          type: 'text',
          text: latestMaterialTitle!.trim(),
          size: 'md',
          weight: 'bold',
          color: COLOR_INK,
          wrap: true,
        },
        ...(progressLabel?.trim() ? [{
          type: 'text',
          text: progressLabel.trim(),
          size: 'xs',
          color: COLOR_BODY,
          wrap: true,
        }] : []),
      ],
    })
  } else {
    bodyContents.push({
      type: 'text',
      text: '點下面打開你的專屬書桌，可以查看已發布的教材與作答進度。',
      size: 'sm',
      color: COLOR_BODY,
      wrap: true,
    })
  }

  bodyContents.push({
    type: 'text',
    text: '一次做一小段就好。要換綁 LINE，可以請爸媽幫忙。',
    size: 'xs',
    color: COLOR_MUTED,
    wrap: true,
  })

  return buildBubbleMessage({
    altText: `${childName} 的英文書桌，點下面直接開始學習`,
    quickReply: buildChildQuickReply(),
    header: buildBrandHeader(`${childName} 的英文書桌 📚`, '紙屬英文兒童模式', studyUrl),
    bodyContents,
    footerButtons: [
      uriButton(ctaLabel?.trim() || (hasLatest ? '打開本週教材' : '打開我的專屬書桌'), studyUrl, true),
    ],
  })
}

export function buildChildModeGuideFlexMessage({
  childName,
  studyUrl,
}: {
  childName: string
  studyUrl: string
}): Record<string, unknown> {
  return buildBubbleMessage({
    altText: `${childName} 的書桌使用小抄：讀完、寫完、按交卷`,
    quickReply: buildChildQuickReply(),
    header: buildBrandHeader('書桌怎麼寫？3 步就搞定 💡', '紙屬英文兒童模式', studyUrl),
    bodyContents: [
      buildStepRow('1', '先打開本週教材', '不用登入帳號，點下面按鈕或選單「今天任務」就能寫。'),
      buildStepRow('2', '寫到一半隨時休息', '答案會自動存檔，下次打開會從原本的地方繼續。'),
      buildStepRow('3', '寫完按交卷', '爸媽可以到書桌看結果。能否看參考答案依爸媽的設定。'),
    ],
    footerButtons: [uriButton('打開我的專屬書桌', studyUrl, true)],
  })
}

export function buildChildModeGreetingFlexMessage({
  childName,
  studyUrl,
  latestMaterialTitle,
  weekNumber,
  progressLabel,
}: {
  childName: string
  studyUrl: string
  latestMaterialTitle?: string | null
  weekNumber?: number | null
  progressLabel?: string | null
}): Record<string, unknown> {
  const hasLatest = Boolean(latestMaterialTitle?.trim())
  const description = hasLatest
    ? `今天也來花 10 分鐘讀英文吧！${weekNumber ? `Week ${weekNumber} ` : ''}《${latestMaterialTitle!.trim()}》${progressLabel ? `（${progressLabel}）` : ''}在書桌等你。`
    : '嗨！新教材做好時我會立刻送到這裡給你喔。'
  return buildBubbleMessage({
    altText: `嗨 ${childName}！今天也一起加油`,
    quickReply: buildChildQuickReply(),
    header: buildBrandHeader(`嗨 ${childName}，加油喔！✨`, '紙屬英文兒童模式', studyUrl),
    bodyContents: [
      {
        type: 'text',
        text: description,
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
    ],
    footerButtons: [
      uriButton(hasLatest ? '打開本週教材' : '打開我的專屬書桌', studyUrl, true),
    ],
  })
}

export function buildChildWelcomeBackFlexMessage({
  childName,
  studyUrl,
}: {
  childName: string
  studyUrl: string
  siteUrl?: string
}): Record<string, unknown> {
  return buildBubbleMessage({
    altText: `歡迎回來 ${childName}！新教材做好會直接傳到這裡給你`,
    quickReply: buildChildQuickReply(),
    header: buildBrandHeader(`歡迎回來 ${childName} 👋`, '紙屬英文兒童模式', studyUrl),
    bodyContents: [
      {
        type: 'text',
        text: '之後新教材準備好時，我會直接在這裡傳給你！',
        size: 'sm',
        color: COLOR_BODY,
        wrap: true,
      },
    ],
    footerButtons: [uriButton('打開我的專屬書桌', studyUrl, true)],
  })
}

export async function resolveRichMenuIdByAlias(
  accessToken: string,
  aliasId: string,
): Promise<string | null> {
  const cached = richMenuAliasCache.get(aliasId)
  if (cached && cached.expires > Date.now()) return cached.id
  try {
    const res = await fetch(`https://api.line.me/v2/bot/richmenu/alias/${encodeURIComponent(aliasId)}`, {
      headers: { authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return null
    const data = (await res.json()) as { richMenuId?: unknown }
    if (typeof data.richMenuId === 'string' && data.richMenuId.trim()) {
      const id = data.richMenuId.trim()
      richMenuAliasCache.set(aliasId, { id, expires: Date.now() + 60_000 })
      return id
    }
    return null
  } catch {
    return null
  }
}

export async function linkRichMenuByAlias(
  accessToken: string,
  lineUserId: string,
  aliasId: string,
): Promise<boolean> {
  const richMenuId = await resolveRichMenuIdByAlias(accessToken, aliasId)
  if (!richMenuId) return false
  try {
    const res = await fetch(
      `https://api.line.me/v2/bot/user/${encodeURIComponent(lineUserId)}/richmenu/${encodeURIComponent(richMenuId)}`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${accessToken}` },
      },
    )
    if (!res.ok) {
      if (res.status === 404) richMenuAliasCache.delete(aliasId)
      console.warn(`[line] linkRichMenuByAlias failed (${aliasId}): ${res.status}`)
      return false
    }
    return true
  } catch {
    return false
  }
}

export async function unlinkRichMenuFromUser(
  accessToken: string,
  lineUserId: string,
): Promise<boolean> {
  try {
    const res = await fetch(
      `https://api.line.me/v2/bot/user/${encodeURIComponent(lineUserId)}/richmenu`,
      {
        method: 'DELETE',
        headers: { authorization: `Bearer ${accessToken}` },
      },
    )
    if (!res.ok && res.status !== 404) {
      console.warn(`[line] unlinkRichMenuFromUser failed: ${res.status}`)
      return false
    }
    return true
  } catch {
    return false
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
