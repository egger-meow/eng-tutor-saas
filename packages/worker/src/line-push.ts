export function isSyntheticLineEmail(email: string): boolean {
  return /@line\.paperbond\.internal$/i.test(email.trim())
}

export function appendExternalBrowserParam(rawUrl: string): string {
  const url = new URL(rawUrl)
  url.searchParams.set('openExternalBrowser', '1')
  return url.toString()
}

export function buildWorkerMaterialReadyFlexMessage(link: string): Record<string, unknown> {
  const targetUrl = appendExternalBrowserParam(link)
  return {
    type: 'flex',
    altText: '本週紙屬英文教材準備好了，點此立即查看與列印！',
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
            text: '本週紙屬英文教材準備好了',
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

export async function sendLineMaterialReadyPush({
  accessToken,
  lineUserId,
  link,
}: {
  accessToken: string
  lineUserId: string
  link: string
}): Promise<void> {
  const response = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      to: lineUserId,
      messages: [buildWorkerMaterialReadyFlexMessage(link)],
    }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`LINE push failed (${response.status}): ${body.slice(0, 300)}`)
  }
}
