export const CHILD_BIND_CODE_TTL_SECONDS = 15 * 60
export const CHILD_BIND_MAX_FAILED_ATTEMPTS = 5
export const CHILD_BIND_LOCKOUT_MS = 15 * 60 * 1000
export const LINE_OA_ID = '@931kxayl'
export const LINE_OA_ADD_FRIEND_URL = 'https://line.me/R/ti/p/%40931kxayl'

const encoder = new TextEncoder()

export function generateChildBindCode(): string {
  // Rejection sampling in [0, 4_294_000_000) keeps uniform modulo 1_000_000 without bias.
  const limit = 4_294_000_000
  const buf = new Uint32Array(1)
  while (true) {
    crypto.getRandomValues(buf)
    if (buf[0] < limit) {
      return String(buf[0] % 1_000_000).padStart(6, '0')
    }
  }
}

export async function hashChildBindCode(code: string): Promise<string> {
  const normalized = code.trim()
  const digest = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(`paperbond/child-bind-code/v1/${normalized}`),
  )
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function generateChildLineAccessToken(): string {
  const bytes = new Uint8Array(48)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/u, '')
}

export async function hashChildLineAccessToken(token: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode('paper-english/child-line-token-hash/v1'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(token))
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function extractSixDigitBindCode(text: string): string | null {
  const normalized = text.normalize('NFKC').trim()
  if (!normalized) return null

  const compact = normalized.replace(/[\s-]+/g, '')
  if (/^\d{6}$/.test(compact)) {
    return compact
  }

  const prefixed = normalized.match(/^(?:綁定碼?|code)\s*[:：]?\s*(\d{6})$/iu)
  if (prefixed) {
    return prefixed[1]
  }

  return null
}

export function buildChildBindShareText(
  childName: string,
  code: string,
  oaAddFriendUrl = LINE_OA_ADD_FRIEND_URL,
): string {
  const cleanName = childName.trim() || '寶貝'
  return [
    `${cleanName}，這是你的「紙屬英文」LINE 學習綁定碼，綁定後每週新教材會直接送到你的 LINE！`,
    '',
    `1️⃣ 點這裡加入「紙屬英文」官方帳號好友：`,
    oaAddFriendUrl,
    `2️⃣ 點聊天室裡的「我是小孩，要綁定帳號」`,
    `3️⃣ 輸入這組 6 碼綁定碼（15 分鐘內有效）：`,
    `👉 ${code}`,
  ].join('\n')
}

export function buildChildBindLineShareUrl(
  childName: string,
  code: string,
  oaAddFriendUrl = LINE_OA_ADD_FRIEND_URL,
): string {
  return `https://line.me/R/msg/text/?${encodeURIComponent(
    buildChildBindShareText(childName, code, oaAddFriendUrl),
  )}`
}
