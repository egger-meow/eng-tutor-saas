export function isSyntheticLineEmail(email: string): boolean {
  return /@line\.paperbond\.internal$/i.test(email.trim())
}

export function appendExternalBrowserParam(rawUrl: string): string {
  const url = new URL(rawUrl)
  url.searchParams.set('openExternalBrowser', '1')
  return url.toString()
}

export type MaterialReadyPushDetails = {
  title?: string | null
  reasons?: string[]
  serialEpisodeNumber?: 1 | 2 | 3 | null
  serialArcTitleZh?: string | null
}

export function buildWorkerMaterialReadyFlexMessage(
  link: string,
  details?: MaterialReadyPushDetails,
): Record<string, unknown> {
  const targetUrl = appendExternalBrowserParam(link)
  const cleanTitle = details?.title?.trim() || null
  const epNum = details?.serialEpisodeNumber
  const epTag = epNum ? `EP.0${epNum}` : null
  const serialArcTitle = details?.serialArcTitleZh?.trim() || null
  const headingText = epTag && epNum && epNum >= 2
    ? `《${epTag}》${cleanTitle ? `${cleanTitle}：` : ''}你選的劇情準備好了！`
    : epTag
      ? `《${epTag}》${serialArcTitle ?? cleanTitle ?? '專屬英文連載'} 開播囉！`
      : cleanTitle
        ? `《${cleanTitle}》`
        : '本週紙屬英文教材準備好了'
  const altTextValue = epTag && epNum && epNum >= 2
    ? `《${epTag}》你選的劇情線準備好了，點此立即展開！`
    : epTag
      ? `《${epTag}》${serialArcTitle ?? '專屬英文連載'} 開始了，點此立即閱讀！`
      : cleanTitle
        ? `本週教材《${cleanTitle}》準備好了，點此立即查看！`
        : '本週紙屬英文教材準備好了，點此立即查看與列印！'
  const cleanReasons = (details?.reasons ?? [])
    .map((r) => r.trim())
    .filter(Boolean)
    .slice(0, 2)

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
      text: '今天先安排約 10 分鐘，可直接在網頁閱讀作答，或一鍵下載列印紙本教材。',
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

  return {
    type: 'flex',
    altText: altTextValue,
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
              label: '查看本週教材',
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
