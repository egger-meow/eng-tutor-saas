import { createHmac, randomBytes } from 'node:crypto'

export function isSyntheticLineEmail(email: string): boolean {
  return /@line\.paperbond\.internal$/i.test(email.trim())
}

export function generateChildLineAccessToken(): string {
  return randomBytes(48).toString('base64url')
}

export function hashChildLineAccessToken(token: string): string {
  return createHmac('sha256', 'paper-english/child-line-token-hash/v1').update(token).digest('hex')
}

export type MaterialReadyPushDetails = {
  childName?: string | null
  weekNumber?: number | null
  title?: string | null
  reasons?: string[]
  estimatedMinutes?: number | null
  serialEpisodeNumber?: 1 | 2 | 3 | null
  serialArcTitleZh?: string | null
  examSprintActive?: boolean
  examLabel?: string | null
  childLineDelivered?: boolean
  siteUrl?: string
}

const INTERNAL_JARGON_RE =
  /\b(?:feedbackMissing|ruleVersion|inputFingerprint|production packet|cap-transfer|scaffolding|baseline|token|CAP)\b|feedback-missing|fallback rule|rule version|規格規則|可量測基準|可觀察基線/iu

export function sanitizeParentNotificationReasons(reasons: string[] | undefined): string[] {
  if (!Array.isArray(reasons)) return []
  return reasons
    .map((r) => (typeof r === 'string' ? r.trim() : ''))
    .filter((r) => r.length > 0 && !INTERNAL_JARGON_RE.test(r))
    .slice(0, 2)
}

function clampLabel(label: string): string {
  const chars = Array.from(label.trim())
  return chars.length <= 20 ? label.trim() : chars.slice(0, 20).join('')
}

function buildContextTag(details?: MaterialReadyPushDetails): string | null {
  const epNum = details?.serialEpisodeNumber
  const tags: string[] = []
  if (details?.examSprintActive) {
    tags.push(details.examLabel?.trim() ? `🔥 ${details.examLabel.trim()}衝刺` : '🔥 段考衝刺模式')
  }
  if (epNum) {
    tags.push(`📖 連載 EP.0${epNum}`)
  }
  if (tags.length === 0 && details?.weekNumber) {
    tags.push(`Week ${details.weekNumber}`)
  }
  return tags.length > 0 ? tags.join(' · ') : null
}

export function buildWorkerMaterialReadyFlexMessage(
  link: string,
  details?: MaterialReadyPushDetails,
): Record<string, unknown> {
  const targetUrl = new URL(link).toString()
  const baseSiteUrl = (details?.siteUrl?.trim() || new URL(targetUrl).origin).replace(/\/$/, '')
  const cleanChildName = details?.childName?.trim() || null
  const cleanTitle = details?.title?.trim() || null
  const epNum = details?.serialEpisodeNumber
  const epTag = epNum ? `EP.0${epNum}` : null
  const serialArcTitle = details?.serialArcTitleZh?.trim() || null
  const contextTag = buildContextTag(details)

  const headingText = epTag && epNum && epNum >= 2
    ? `《${epTag}》${cleanTitle ? `${cleanTitle}：` : ''}孩子選的劇情準備好了！`
    : epTag
      ? `《${epTag}》${serialArcTitle ?? cleanTitle ?? '專屬英文連載'} 開播囉！`
      : cleanTitle
        ? `《${cleanTitle}》`
        : cleanChildName
          ? `${cleanChildName} 本週教材準備好了`
          : '本週紙屬英文教材準備好了'

  const altTextValue = epTag && epNum && epNum >= 2
    ? `《${epTag}》${cleanChildName ? `${cleanChildName} 的` : ''}新劇情準備好了！`
    : cleanTitle
      ? `${cleanChildName ? `${cleanChildName} 的` : ''}本週教材《${cleanTitle}》準備好了！`
      : '本週紙屬英文教材準備好了，點此立即查看！'

  const cleanReasons = sanitizeParentNotificationReasons(details?.reasons)
  const minutesText = details?.estimatedMinutes && details.estimatedMinutes > 0
    ? `約 ${details.estimatedMinutes} 分鐘`
    : '約 10 分鐘'

  const headerEyebrow = cleanChildName
    ? `${cleanChildName} 的本週教材${contextTag ? ` · ${contextTag}` : ''}`
    : contextTag
      ? `紙屬英文 PaperBond · ${contextTag}`
      : '紙屬英文 PaperBond'

  const bodyContents: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: headingText,
      weight: 'bold',
      size: 'lg',
      color: '#173f35',
      wrap: true,
    },
    {
      type: 'text',
      text: `${minutesText} · 可直接在網頁閱讀作答，或下載列印紙本教材。`,
      wrap: true,
      size: 'sm',
      color: '#47574e',
    },
  ]

  if (cleanReasons.length > 0) {
    bodyContents.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#f7f3e8',
      cornerRadius: '8px',
      paddingAll: '10px',
      spacing: 'xs',
      margin: 'md',
      contents: [
        {
          type: 'text',
          text: '這次為什麼這樣安排',
          size: 'xs',
          weight: 'bold',
          color: '#173f35',
        },
        ...cleanReasons.map((reason) => ({
          type: 'text',
          text: `• ${reason}`,
          size: 'xs',
          color: '#47574e',
          wrap: true,
        })),
      ],
    })
  }

  if (details?.childLineDelivered) {
    bodyContents.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#ecfdf5',
      cornerRadius: '8px',
      paddingAll: '10px',
      margin: 'md',
      contents: [
        {
          type: 'text',
          text: `✅ 已同步送到 ${cleanChildName ?? '孩子'} 的 LINE，他點開就能直接寫！`,
          size: 'xs',
          weight: 'bold',
          color: '#166534',
          wrap: true,
        },
      ],
    })
  }

  const footerContents: Array<Record<string, unknown>> = details?.childLineDelivered
    ? [
        {
          type: 'button',
          style: 'primary',
          color: '#c96c43',
          height: 'sm',
          action: {
            type: 'uri',
            label: clampLabel('查看教材與家長資訊'),
            uri: targetUrl,
          },
        },
        {
          type: 'button',
          style: 'secondary',
          color: '#f4efe2',
          height: 'sm',
          action: {
            type: 'uri',
            label: clampLabel('前往家長總覽'),
            uri: `${baseSiteUrl}/dashboard`,
          },
        },
      ]
    : [
        {
          type: 'button',
          style: 'primary',
          color: '#c96c43',
          height: 'sm',
          action: {
            type: 'uri',
            label: clampLabel('查看本週教材'),
            uri: targetUrl,
          },
        },
        {
          type: 'button',
          style: 'secondary',
          color: '#f4efe2',
          height: 'sm',
          action: {
            type: 'message',
            label: clampLabel('綁定孩子 LINE 自動送'),
            text: '綁定孩子LINE',
          },
        },
      ]

  return {
    type: 'flex',
    altText: altTextValue.slice(0, 400),
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#173f35',
        paddingAll: '16px',
        spacing: 'xs',
        contents: [
          {
            type: 'text',
            text: headerEyebrow,
            color: '#c8ddd3',
            size: 'xs',
            weight: 'bold',
            wrap: true,
          },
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
        backgroundColor: '#fffdf7',
        spacing: 'sm',
        contents: bodyContents,
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        spacing: 'sm',
        contents: footerContents,
      },
    },
  }
}

export function buildChildMaterialReadyFlexMessage(
  studyLink: string,
  details?: MaterialReadyPushDetails,
): Record<string, unknown> {
  const targetUrl = new URL(studyLink).toString()
  const cleanChildName = details?.childName?.trim() || '同學'
  const cleanTitle = details?.title?.trim() || null
  const epNum = details?.serialEpisodeNumber
  const epTag = epNum ? `EP.0${epNum}` : null
  const contextTag = buildContextTag(details)
  const minutesText = details?.estimatedMinutes && details.estimatedMinutes > 0
    ? `約 ${details.estimatedMinutes} 分鐘`
    : '約 10 分鐘'

  const headingText = epTag && epNum && epNum >= 2
    ? `《${epTag}》${cleanTitle ? `${cleanTitle}：` : ''}你選的下一集來了！`
    : cleanTitle
      ? `《${cleanTitle}》`
      : '本週英文教材準備好了！'

  const altTextValue = cleanTitle
    ? `${cleanChildName}，這週的英文教材《${cleanTitle}》來囉！點開直接開始寫`
    : `${cleanChildName}，你的本週英文教材來囉！點開直接開始寫`

  return {
    type: 'flex',
    altText: altTextValue.slice(0, 400),
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#173f35',
        paddingAll: '16px',
        spacing: 'xs',
        contents: [
          {
            type: 'text',
            text: contextTag ? `紙屬英文兒童書桌 · ${contextTag}` : '紙屬英文兒童書桌',
            color: '#c8ddd3',
            size: 'xs',
            weight: 'bold',
            wrap: true,
          },
          {
            type: 'text',
            text: `嗨 ${cleanChildName}，這週的教材來囉！`,
            color: '#fffdf7',
            weight: 'bold',
            size: 'md',
            wrap: true,
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: headingText,
            weight: 'bold',
            size: 'lg',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: `${minutesText} · 免登入，點下面就能直接讀文章和寫題目，系統會自動存檔喔！`,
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
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'sm',
            action: {
              type: 'uri',
              label: clampLabel('開始寫本週教材'),
              uri: targetUrl,
            },
          },
        ],
      },
    },
  }
}

export async function sendLineMaterialReadyPush({
  accessToken,
  lineUserId,
  link,
  details,
}: {
  accessToken: string
  lineUserId: string
  link: string
  details?: MaterialReadyPushDetails
}): Promise<void> {
  const response = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      to: lineUserId,
      messages: [buildWorkerMaterialReadyFlexMessage(link, details)],
    }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`LINE push failed (${response.status}): ${body.slice(0, 300)}`)
  }
}

export async function sendChildLineMaterialReadyPush({
  accessToken,
  lineUserId,
  studyLink,
  details,
}: {
  accessToken: string
  lineUserId: string
  studyLink: string
  details?: MaterialReadyPushDetails
}): Promise<void> {
  const response = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      to: lineUserId,
      messages: [buildChildMaterialReadyFlexMessage(studyLink, details)],
    }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`Child LINE push failed (${response.status}): ${body.slice(0, 300)}`)
  }
}

export function buildChildNextDayHomeworkFlexMessage(
  studyLink: string,
  details?: { childName?: string | null; materialTitle?: string | null },
): Record<string, unknown> {
  const targetUrl = new URL(studyLink).toString()
  const cleanChildName = details?.childName?.trim() || '同學'
  const cleanTitle = details?.materialTitle?.trim() || null
  const heading = cleanTitle
    ? `還記得昨天的《${cleanTitle}》嗎？`
    : '昨天的英文文章，今天來花 3 分鐘複習一下！'
  const altText = `${cleanChildName}，花 3 分鐘把昨天的隔天複習寫完吧！`

  return {
    type: 'flex',
    altText: altText.slice(0, 400),
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#173f35',
        paddingAll: '16px',
        spacing: 'xs',
        contents: [
          {
            type: 'text',
            text: '紙屬英文兒童書桌 · 隔天 3 分鐘複習',
            color: '#c8ddd3',
            size: 'xs',
            weight: 'bold',
            wrap: true,
          },
          {
            type: 'text',
            text: `嗨 ${cleanChildName}，來試試今天的小複習 👋`,
            color: '#fffdf7',
            weight: 'bold',
            size: 'md',
            wrap: true,
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: heading,
            weight: 'bold',
            size: 'md',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: '不用重讀整篇文章，今天只要花 3 分鐘回答幾題提取複習，記憶會更穩喔！',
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
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'sm',
            action: {
              type: 'uri',
              label: clampLabel('花 3 分鐘完成複習'),
              uri: targetUrl,
            },
          },
        ],
      },
    },
  }
}

export async function sendChildLineNextDayHomeworkPush({
  accessToken,
  lineUserId,
  studyLink,
  details,
}: {
  accessToken: string
  lineUserId: string
  studyLink: string
  details?: { childName?: string | null; materialTitle?: string | null }
}): Promise<void> {
  const response = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      to: lineUserId,
      messages: [buildChildNextDayHomeworkFlexMessage(studyLink, details)],
    }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`Child next-day homework LINE push failed (${response.status}): ${body.slice(0, 300)}`)
  }
}

export type ParentUnlockNudgeInput = {
  variant: 'day3' | 'day7'
  childId: string
  materialId: string
  childName: string
  materialTitle?: string | null
  objectiveCorrect: number
  objectiveIncorrect: number
  missedConcepts: string[]
  difficultyFeel?: 'easy' | 'just_right' | 'hard' | null
  nextTopicWish?: 'keep_interest' | 'try_new' | 'exam_sprint' | 'custom' | null
  customTopicNote?: string | null
  homeworkCompleted: boolean
  siteUrl: string
}

function formatWishPhrase(
  wish?: 'keep_interest' | 'try_new' | 'exam_sprint' | 'custom' | null,
  customNote?: string | null,
): string | null {
  if (wish === 'custom' && customNote?.trim()) return `「${customNote.trim()}」`
  if (wish === 'keep_interest') return '繼續同一系列興趣主題'
  if (wish === 'try_new') return '換一個全新閱讀主題'
  if (wish === 'exam_sprint') return '配合段考重點加強'
  return null
}

export function buildParentUnlockNudgeFlexMessage(input: ParentUnlockNudgeInput): Record<string, unknown> {
  const base = input.siteUrl.replace(/\/$/, '')
  const billingUrl = `${base}/billing?childId=${encodeURIComponent(input.childId)}`
  const resultsUrl = `${base}/materials/${encodeURIComponent(input.materialId)}#results`
  const titleLabel = input.materialTitle?.trim() ? `《${input.materialTitle.trim()}》` : '第 1 份體驗教材'
  const totalObj = input.objectiveCorrect + input.objectiveIncorrect
  const wishPhrase = formatWishPhrase(input.nextTopicWish, input.customTopicNote)
  const cleanMissed = input.missedConcepts.map((s) => s.trim()).filter(Boolean).slice(0, 2)

  const headerEyebrow = input.variant === 'day3'
    ? '第 2 份專屬教材設計單 · 學習黃金期提醒'
    : '最後一封學習接續提醒 · 紙屬英文'

  const heading = input.variant === 'day3'
    ? `${input.childName} 完成第 1 份後，第 2 份設計單已整理好了`
    : `幫 ${input.childName} 保留第 1 份的學習紀錄與第 2 份設計方向`

  const leadBody = input.variant === 'day3'
    ? `${input.childName} 在${titleLabel}${totalObj > 0 ? `答對 ${input.objectiveCorrect}/${totalObj} 題` : '已完成作答'}${input.homeworkCompleted ? '，也回來完成了隔天複習' : ''}。趁這週的記憶還在，系統已經整理好第 2 份的個人化調整方向：`
    : `這是第 1 份體驗後的最後一次提醒：${input.childName} 在${titleLabel}的學習紀錄已完整保留，只要隨時解鎖，系統就會依這次表現開始製作第 2 份。`

  const evidenceLines: string[] = []
  if (cleanMissed.length > 0) {
    evidenceLines.push(`• 錯題加強重點：${cleanMissed[0].slice(0, 72)}`)
  } else if (totalObj > 0 && input.objectiveIncorrect === 0) {
    evidenceLines.push('• 客觀題全對，第 2 份將把難度往上微調，加入新的閱讀推論練習')
  }
  if (wishPhrase) {
    evidenceLines.push(`• ${input.childName}許願下次：${wishPhrase}`)
  }
  if (input.difficultyFeel === 'hard') {
    evidenceLines.push('• 孩子覺得上次有點難，第 2 份會增加中文引導與鷹架')
  } else if (input.difficultyFeel === 'easy') {
    evidenceLines.push('• 孩子覺得上次有點簡單，第 2 份會適度提升挑戰度')
  }
  if (evidenceLines.length === 0) {
    evidenceLines.push('• 延續孩子目前的年級與興趣檔案，安排全新閱讀與應用練習')
  }

  return {
    type: 'flex',
    altText: heading.slice(0, 400),
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#173f35',
        paddingAll: '16px',
        spacing: 'xs',
        contents: [
          {
            type: 'text',
            text: headerEyebrow,
            color: '#c8ddd3',
            size: 'xs',
            weight: 'bold',
            wrap: true,
          },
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
        backgroundColor: '#fffdf7',
        paddingAll: '20px',
        spacing: 'md',
        contents: [
          {
            type: 'text',
            text: heading,
            weight: 'bold',
            size: 'md',
            color: '#173f35',
            wrap: true,
          },
          {
            type: 'text',
            text: leadBody,
            size: 'sm',
            color: '#47574e',
            wrap: true,
          },
          {
            type: 'box',
            layout: 'vertical',
            backgroundColor: '#ecfdf5',
            borderColor: '#a7f3d0',
            borderWidth: '1px',
            cornerRadius: '10px',
            paddingAll: '12px',
            spacing: 'xs',
            contents: [
              {
                type: 'text',
                text: '🔒 第 2 份專屬教材設計單',
                size: 'xs',
                weight: 'bold',
                color: '#065f46',
              },
              ...evidenceLines.map((line) => ({
                type: 'text',
                text: line,
                size: 'xs',
                color: '#47574e',
                wrap: true,
              })),
            ],
          },
          {
            type: 'text',
            text: '回覆「停止提醒」可隨時關閉此類通知。',
            size: 'xxs',
            color: '#617068',
            wrap: true,
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#fffdf7',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#c96c43',
            height: 'sm',
            action: {
              type: 'uri',
              label: clampLabel('🔓 解鎖並啟動製作第 2 份'),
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
              label: clampLabel('查看第 1 份學習成果'),
              uri: resultsUrl,
            },
          },
        ],
      },
    },
  }
}

export async function sendParentUnlockNudgePush({
  accessToken,
  lineUserId,
  input,
}: {
  accessToken: string
  lineUserId: string
  input: ParentUnlockNudgeInput
}): Promise<void> {
  const response = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      to: lineUserId,
      messages: [buildParentUnlockNudgeFlexMessage(input)],
    }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`Parent unlock nudge LINE push failed (${response.status}): ${body.slice(0, 300)}`)
  }
}
