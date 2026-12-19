import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const outputDir = path.join(repoRoot, 'output', 'line')
const imagePath = path.join(outputDir, 'rich-menu.png')

const SITE_URL = 'https://paperbond.jjmowlab.com'
const WIDTH = 2500
const HEIGHT = 843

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

function buildRichMenuHtml() {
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
    grid-template-columns: 833px 834px 833px;
    gap: 0;
  }
  .tile {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 48px;
    padding: 40px;
  }
  .tile.primary {
    background: #c96c43;
    color: #fffdf7;
  }
  .tile.secondary {
    background: #173f35;
    color: #fffdf7;
  }
  .tile.tertiary {
    background: #f4efe2;
    color: #173f35;
    border-left: 4px solid #dfd7c5;
  }
  .icon-circle {
    width: 280px;
    height: 280px;
    border-radius: 76px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .tile.primary .icon-circle {
    background: rgba(255, 253, 247, 0.2);
  }
  .tile.secondary .icon-circle {
    background: rgba(255, 253, 247, 0.16);
  }
  .tile.tertiary .icon-circle {
    background: #e6dfd0;
  }
  .label {
    font-size: 132px;
    font-weight: 900;
    letter-spacing: 0.04em;
    line-height: 1;
  }
</style>
</head>
<body>
  <div class="grid">
    <div class="tile primary">
      <div class="icon-circle">
        <svg width="156" height="156" viewBox="0 0 24 24" fill="none" stroke="#fffdf7" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 0 2 22V5.5Z"/>
          <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5A2.5 2.5 0 0 1 22 22V5.5Z"/>
        </svg>
      </div>
      <div class="label">本週教材</div>
    </div>
    <div class="tile secondary">
      <div class="icon-circle">
        <svg width="152" height="152" viewBox="0 0 24 24" fill="none" stroke="#fffdf7" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="9"/>
          <path d="M9.6 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.3 1-1.3 2"/>
          <circle cx="12" cy="17.2" r="0.6" fill="#fffdf7"/>
        </svg>
      </div>
      <div class="label">怎麼用</div>
    </div>
    <div class="tile tertiary">
      <div class="icon-circle">
        <svg width="152" height="152" viewBox="0 0 24 24" fill="none" stroke="#173f35" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/>
          <path d="M14 2v6h6"/>
          <path d="M8 13h8"/>
          <path d="M8 17h5"/>
        </svg>
      </div>
      <div class="label">免費試看</div>
    </div>
  </div>
</body>
</html>`
}

function buildRichMenuPayload() {
  return {
    size: { width: WIDTH, height: HEIGHT },
    selected: true,
    name: 'PaperBond Default Menu v2',
    chatBarText: '打開選單',
    areas: [
      {
        bounds: { x: 0, y: 0, width: 833, height: HEIGHT },
        action: {
          type: 'uri',
          label: '本週教材',
          uri: `${SITE_URL}/dashboard?openExternalBrowser=1`,
        },
      },
      {
        bounds: { x: 833, y: 0, width: 834, height: HEIGHT },
        action: {
          type: 'message',
          label: '怎麼用',
          text: '怎麼用',
        },
      },
      {
        bounds: { x: 1667, y: 0, width: 833, height: HEIGHT },
        action: {
          type: 'uri',
          label: '免費試看',
          uri: `${SITE_URL}/sample?openExternalBrowser=1`,
        },
      },
    ],
  }
}

async function renderImage() {
  fs.mkdirSync(outputDir, { recursive: true })
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    })
    await page.setContent(buildRichMenuHtml(), { waitUntil: 'load' })
    await page.screenshot({ path: imagePath, type: 'png' })
  } finally {
    await browser.close()
  }
  const stat = fs.statSync(imagePath)
  console.log(`Rendered Rich Menu image: ${imagePath} (${stat.size} bytes)`)
}

async function deployRichMenu() {
  const accessToken = readEnvValue([
    'LINE_MSG_CHANNEL_ACCESS_TOKEN',
    'CHANNEL_ACCESS_TOKEN_MSG',
    'CHANNEL_ACCESS_TOKEN',
  ])
  if (!accessToken) {
    throw new Error('Missing LINE Messaging API access token in env or .env')
  }

  const authHeaders = {
    authorization: `Bearer ${accessToken}`,
  }

  // List existing menus so we can remove old versions after switching
  const listRes = await fetch('https://api.line.me/v2/bot/richmenu/list', {
    headers: authHeaders,
  })
  if (!listRes.ok) {
    throw new Error(`richmenu_list_failed_${listRes.status}: ${await listRes.text()}`)
  }
  const { richmenus = [] } = await listRes.json()

  // 1. Create new rich menu
  const createRes = await fetch('https://api.line.me/v2/bot/richmenu', {
    method: 'POST',
    headers: {
      ...authHeaders,
      'content-type': 'application/json',
    },
    body: JSON.stringify(buildRichMenuPayload()),
  })
  if (!createRes.ok) {
    throw new Error(`richmenu_create_failed_${createRes.status}: ${await createRes.text()}`)
  }
  const { richMenuId } = await createRes.json()
  console.log(`Created Rich Menu: ${richMenuId}`)

  // 2. Upload image
  const imageBytes = fs.readFileSync(imagePath)
  const uploadRes = await fetch(`https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, {
    method: 'POST',
    headers: {
      ...authHeaders,
      'content-type': 'image/png',
    },
    body: imageBytes,
  })
  if (!uploadRes.ok) {
    throw new Error(`richmenu_upload_failed_${uploadRes.status}: ${await uploadRes.text()}`)
  }
  console.log('Uploaded Rich Menu PNG successfully')

  // 3. Set as default for all users
  const defaultRes = await fetch(`https://api.line.me/v2/bot/user/all/richmenu/${richMenuId}`, {
    method: 'POST',
    headers: authHeaders,
  })
  if (!defaultRes.ok) {
    throw new Error(`richmenu_set_default_failed_${defaultRes.status}: ${await defaultRes.text()}`)
  }
  console.log(`Set default Rich Menu to: ${richMenuId}`)

  // 4. Delete superseded menus with same prefix
  for (const existing of richmenus) {
    if (existing.richMenuId && existing.richMenuId !== richMenuId && String(existing.name || '').startsWith('PaperBond Default Menu')) {
      const delRes = await fetch(`https://api.line.me/v2/bot/richmenu/${existing.richMenuId}`, {
        method: 'DELETE',
        headers: authHeaders,
      })
      if (delRes.ok) {
        console.log(`Deleted superseded Rich Menu: ${existing.richMenuId}`)
      }
    }
  }
}

const apply = process.argv.includes('--apply')
await renderImage()
if (apply) {
  await deployRichMenu()
} else {
  console.log('Dry run complete. Payload preview:')
  console.log(JSON.stringify(buildRichMenuPayload(), null, 2))
}
