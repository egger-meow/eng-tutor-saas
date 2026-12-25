import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const outputDir = path.join(repoRoot, 'output', 'line')

const SITE_URL = 'https://paperbond.jjmowlab.com'
const WIDTH = 2500
const HEIGHT = 843

const PARENT_ALIAS = 'paperbond-parent-menu'
const CHILD_ALIAS = 'paperbond-child-menu'

function readEnvValue(keys) {
  for (const key of keys) {
    if (process.env[key]?.trim()) return process.env[key].trim()
  }
  const envPath = path.join(repoRoot, '.env')
  if (!fs.existsSync(envPath)) return null
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
  for (const key of keys) {
    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      const eqIdx = line.indexOf('=')
      if (eqIdx === -1) continue
      const name = line.slice(0, eqIdx).trim()
      if (name !== key) continue
      let value = line.slice(eqIdx + 1).trim()
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1)
      }
      if (value) return value
    }
  }
  return null
}

const ICONS = {
  book: `<svg width="116" height="116" viewBox="0 0 24 24" fill="none" stroke="CURRENT_COLOR" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 0 2 22V5.5Z"/>
    <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5A2.5 2.5 0 0 1 22 22V5.5Z"/>
  </svg>`,
  help: `<svg width="112" height="112" viewBox="0 0 24 24" fill="none" stroke="CURRENT_COLOR" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="9"/>
    <path d="M9.6 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.3 1-1.3 2"/>
    <circle cx="12" cy="17.2" r="0.6" fill="CURRENT_COLOR"/>
  </svg>`,
  doc: `<svg width="112" height="112" viewBox="0 0 24 24" fill="none" stroke="CURRENT_COLOR" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/>
    <path d="M14 2v6h6"/>
    <path d="M8 13h8"/>
    <path d="M8 17h5"/>
  </svg>`,
  link: `<svg width="112" height="112" viewBox="0 0 24 24" fill="none" stroke="CURRENT_COLOR" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
  </svg>`,
  sparkle: `<svg width="112" height="112" viewBox="0 0 24 24" fill="none" stroke="CURRENT_COLOR" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    <path d="M9.6 9.2a2.2 2.2 0 0 1 4.4.3c0 1.4-2 1.8-2 2.9"/>
    <circle cx="12" cy="14.9" r="0.5" fill="CURRENT_COLOR"/>
  </svg>`,
  desk: `<svg width="118" height="118" viewBox="0 0 24 24" fill="none" stroke="CURRENT_COLOR" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>
    <path d="M8 7h8"/>
    <path d="M8 11h6"/>
  </svg>`,
}

function buildMenuHtml(tiles) {
  const columns = tiles.map((t) => `${t.width}px`).join(' ')
  const tilesHtml = tiles.map((t) => {
    const iconSvg = ICONS[t.icon].replaceAll('CURRENT_COLOR', t.fg)
    const borderStyle = t.borderLeft ? `border-left: 4px solid #dfd7c5;` : ''
    return `
    <div class="tile" style="background: ${t.bg}; color: ${t.fg}; ${borderStyle}">
      <div class="icon-circle" style="background: ${t.circleBg};">
        ${iconSvg}
      </div>
      <div class="label">${t.label}</div>
      <div class="subtitle" style="color: ${t.subColor};">${t.subtitle}</div>
    </div>`
  }).join('\n')

  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    overflow: hidden;
    background: #f6f1e6;
    font-family: "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "Segoe UI", sans-serif;
  }
  .grid {
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    display: grid;
    grid-template-columns: ${columns};
    gap: 0;
  }
  .tile {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 28px;
    padding: 36px 28px;
  }
  .icon-circle {
    width: 210px;
    height: 210px;
    border-radius: 62px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .label {
    font-size: 112px;
    font-weight: 900;
    letter-spacing: 0.04em;
    line-height: 1.05;
  }
  .subtitle {
    font-size: 52px;
    font-weight: 600;
    letter-spacing: 0.02em;
    line-height: 1.15;
    text-align: center;
  }
</style>
</head>
<body>
  <div class="grid">
    ${tilesHtml}
  </div>
</body>
</html>`
}

const MENUS = [
  {
    key: 'default',
    imagePath: path.join(outputDir, 'rich-menu.png'),
    isDefault: true,
    aliasId: null,
    namePrefix: 'PaperBond Default Menu',
    payload: {
      size: { width: WIDTH, height: HEIGHT },
      selected: true,
      name: 'PaperBond Default Menu v5',
      chatBarText: '打開選單',
      areas: [
        {
          bounds: { x: 0, y: 0, width: 833, height: HEIGHT },
          action: { type: 'message', label: '本週教材', text: '本週教材' },
        },
        {
          bounds: { x: 833, y: 0, width: 834, height: HEIGHT },
          action: { type: 'message', label: '怎麼用', text: '怎麼用' },
        },
        {
          bounds: { x: 1667, y: 0, width: 833, height: HEIGHT },
          action: { type: 'uri', label: '免費試看', uri: `${SITE_URL}/sample` },
        },
      ],
    },
    tiles: [
      {
        width: 833,
        icon: 'book',
        label: '本週教材',
        subtitle: '家長總覽 · 孩子書桌',
        bg: '#c96c43',
        fg: '#fffdf7',
        circleBg: 'rgba(255, 253, 247, 0.2)',
        subColor: 'rgba(255, 253, 247, 0.9)',
      },
      {
        width: 834,
        icon: 'help',
        label: '怎麼用',
        subtitle: '3 步驟 · 常見問題',
        bg: '#173f35',
        fg: '#fffdf7',
        circleBg: 'rgba(255, 253, 247, 0.16)',
        subColor: 'rgba(255, 253, 247, 0.88)',
      },
      {
        width: 833,
        icon: 'doc',
        label: '免費試看',
        subtitle: '免登入體驗讀本',
        bg: '#f4efe2',
        fg: '#173f35',
        circleBg: '#e6dfd0',
        subColor: '#47574e',
        borderLeft: true,
      },
    ],
  },
  {
    key: 'parent',
    imagePath: path.join(outputDir, 'rich-menu-parent.png'),
    isDefault: false,
    aliasId: PARENT_ALIAS,
    namePrefix: 'PaperBond Parent Menu',
    payload: {
      size: { width: WIDTH, height: HEIGHT },
      selected: true,
      name: 'PaperBond Parent Menu v1',
      chatBarText: '家長選單',
      areas: [
        {
          bounds: { x: 0, y: 0, width: 833, height: HEIGHT },
          action: { type: 'message', label: '本週教材', text: '本週教材' },
        },
        {
          bounds: { x: 833, y: 0, width: 834, height: HEIGHT },
          action: { type: 'message', label: '綁定孩子', text: '綁定孩子LINE' },
        },
        {
          bounds: { x: 1667, y: 0, width: 833, height: HEIGHT },
          action: { type: 'message', label: '常見問題', text: '常見問題' },
        },
      ],
    },
    tiles: [
      {
        width: 833,
        icon: 'book',
        label: '本週教材',
        subtitle: '看進度 · 開總覽',
        bg: '#c96c43',
        fg: '#fffdf7',
        circleBg: 'rgba(255, 253, 247, 0.2)',
        subColor: 'rgba(255, 253, 247, 0.9)',
      },
      {
        width: 834,
        icon: 'link',
        label: '綁定孩子',
        subtitle: '一鍵產生 6 碼',
        bg: '#173f35',
        fg: '#fffdf7',
        circleBg: 'rgba(255, 253, 247, 0.16)',
        subColor: 'rgba(255, 253, 247, 0.88)',
      },
      {
        width: 833,
        icon: 'sparkle',
        label: '常見問題',
        subtitle: '段考 · 操作 · 客服',
        bg: '#f4efe2',
        fg: '#173f35',
        circleBg: '#e6dfd0',
        subColor: '#47574e',
        borderLeft: true,
      },
    ],
  },
  {
    key: 'child',
    imagePath: path.join(outputDir, 'rich-menu-child.png'),
    isDefault: false,
    aliasId: CHILD_ALIAS,
    namePrefix: 'PaperBond Child Menu',
    payload: {
      size: { width: WIDTH, height: HEIGHT },
      selected: true,
      name: 'PaperBond Child Menu v1',
      chatBarText: '打開書桌選單',
      areas: [
        {
          bounds: { x: 0, y: 0, width: 1250, height: HEIGHT },
          action: { type: 'message', label: '本週教材', text: '本週教材' },
        },
        {
          bounds: { x: 1250, y: 0, width: 1250, height: HEIGHT },
          action: { type: 'message', label: '學習小幫手', text: '怎麼寫' },
        },
      ],
    },
    tiles: [
      {
        width: 1250,
        icon: 'desk',
        label: '本週教材',
        subtitle: '點這裡打開專屬書桌',
        bg: '#c96c43',
        fg: '#fffdf7',
        circleBg: 'rgba(255, 253, 247, 0.2)',
        subColor: 'rgba(255, 253, 247, 0.92)',
      },
      {
        width: 1250,
        icon: 'help',
        label: '學習小幫手',
        subtitle: '怎麼寫 · 怎麼交卷',
        bg: '#173f35',
        fg: '#fffdf7',
        circleBg: 'rgba(255, 253, 247, 0.16)',
        subColor: 'rgba(255, 253, 247, 0.9)',
      },
    ],
  },
]

async function renderImages() {
  fs.mkdirSync(outputDir, { recursive: true })
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    })
    for (const menu of MENUS) {
      await page.setContent(buildMenuHtml(menu.tiles), { waitUntil: 'load' })
      await page.screenshot({ path: menu.imagePath, type: 'png' })
      const stat = fs.statSync(menu.imagePath)
      console.log(`Rendered ${menu.key} Rich Menu: ${menu.imagePath} (${stat.size} bytes)`)
    }
  } finally {
    await browser.close()
  }
}

async function upsertAlias(authHeaders, existingAliasIds, aliasId, richMenuId) {
  if (existingAliasIds.has(aliasId)) {
    const res = await fetch(`https://api.line.me/v2/bot/richmenu/alias/${encodeURIComponent(aliasId)}`, {
      method: 'POST',
      headers: { ...authHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ richMenuId }),
    })
    if (!res.ok) {
      throw new Error(`richmenu_alias_update_failed_${aliasId}_${res.status}: ${await res.text()}`)
    }
    console.log(`Updated alias ${aliasId} -> ${richMenuId}`)
    return
  }

  const res = await fetch('https://api.line.me/v2/bot/richmenu/alias', {
    method: 'POST',
    headers: { ...authHeaders, 'content-type': 'application/json' },
    body: JSON.stringify({ richMenuAliasId: aliasId, richMenuId }),
  })
  if (!res.ok) {
    throw new Error(`richmenu_alias_create_failed_${aliasId}_${res.status}: ${await res.text()}`)
  }
  console.log(`Created alias ${aliasId} -> ${richMenuId}`)
}

async function deployRichMenus() {
  const accessToken = readEnvValue([
    'LINE_MSG_CHANNEL_ACCESS_TOKEN',
    'CHANNEL_ACCESS_TOKEN_MSG',
    'CHANNEL_ACCESS_TOKEN',
  ])
  if (!accessToken) {
    throw new Error('Missing LINE Messaging API access token in env or .env')
  }

  const authHeaders = { authorization: `Bearer ${accessToken}` }

  const [listRes, aliasListRes] = await Promise.all([
    fetch('https://api.line.me/v2/bot/richmenu/list', { headers: authHeaders }),
    fetch('https://api.line.me/v2/bot/richmenu/alias/list', { headers: authHeaders }),
  ])
  if (!listRes.ok) {
    throw new Error(`richmenu_list_failed_${listRes.status}: ${await listRes.text()}`)
  }
  if (!aliasListRes.ok) {
    throw new Error(`richmenu_alias_list_failed_${aliasListRes.status}: ${await aliasListRes.text()}`)
  }
  const { richmenus = [] } = await listRes.json()
  const { aliases = [] } = await aliasListRes.json()
  const existingAliasIds = new Set(aliases.map((a) => a.richMenuAliasId))

  const createdIds = new Map()
  for (const menu of MENUS) {
    const createRes = await fetch('https://api.line.me/v2/bot/richmenu', {
      method: 'POST',
      headers: { ...authHeaders, 'content-type': 'application/json' },
      body: JSON.stringify(menu.payload),
    })
    if (!createRes.ok) {
      throw new Error(`richmenu_create_failed_${menu.key}_${createRes.status}: ${await createRes.text()}`)
    }
    const { richMenuId } = await createRes.json()
    console.log(`Created ${menu.key} Rich Menu: ${richMenuId}`)

    const imageBytes = fs.readFileSync(menu.imagePath)
    const uploadRes = await fetch(`https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, {
      method: 'POST',
      headers: { ...authHeaders, 'content-type': 'image/png' },
      body: imageBytes,
    })
    if (!uploadRes.ok) {
      throw new Error(`richmenu_upload_failed_${menu.key}_${uploadRes.status}: ${await uploadRes.text()}`)
    }
    console.log(`Uploaded ${menu.key} Rich Menu PNG successfully`)
    createdIds.set(menu.key, richMenuId)
  }

  for (const menu of MENUS) {
    const richMenuId = createdIds.get(menu.key)
    if (menu.isDefault) {
      const defaultRes = await fetch(`https://api.line.me/v2/bot/user/all/richmenu/${richMenuId}`, {
        method: 'POST',
        headers: authHeaders,
      })
      if (!defaultRes.ok) {
        throw new Error(`richmenu_set_default_failed_${defaultRes.status}: ${await defaultRes.text()}`)
      }
      console.log(`Set default Rich Menu to: ${richMenuId}`)
    }
    if (menu.aliasId) {
      await upsertAlias(authHeaders, existingAliasIds, menu.aliasId, richMenuId)
    }
  }

  const activeSet = new Set(createdIds.values())
  const managedPrefixes = MENUS.map((m) => m.namePrefix)
  for (const existing of richmenus) {
    const name = String(existing.name || '')
    if (
      existing.richMenuId &&
      !activeSet.has(existing.richMenuId) &&
      managedPrefixes.some((prefix) => name.startsWith(prefix))
    ) {
      const delRes = await fetch(`https://api.line.me/v2/bot/richmenu/${existing.richMenuId}`, {
        method: 'DELETE',
        headers: authHeaders,
      })
      if (delRes.ok) {
        console.log(`Deleted superseded Rich Menu (${name}): ${existing.richMenuId}`)
      } else {
        console.warn(`Failed to delete superseded Rich Menu (${name}): ${delRes.status}`)
      }
    }
  }
}

const apply = process.argv.includes('--apply')
await renderImages()
if (apply) {
  await deployRichMenus()
} else {
  console.log('Dry run complete. Payloads preview:')
  console.log(JSON.stringify(MENUS.map((m) => ({ key: m.key, aliasId: m.aliasId, isDefault: m.isDefault, payload: m.payload })), null, 2))
}
