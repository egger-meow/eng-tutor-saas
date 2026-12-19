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
    background: #fffdf7;
    font-family: "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "Segoe UI", sans-serif;
    color: #173f35;
  }
  .frame {
    position: relative;
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    display: flex;
    flex-direction: column;
    background: linear-gradient(180deg, #fffdf7 0%, #f8f3e8 100%);
  }
  .topbar {
    height: 112px;
    background: #173f35;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 76px;
    border-bottom: 6px solid #c96c43;
  }
  .brand {
    display: flex;
    align-items: baseline;
    gap: 24px;
  }
  .brand-zh {
    font-family: "Noto Serif TC", "PMingLiU", "Georgia", serif;
    font-size: 48px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #fffdf7;
  }
  .brand-en {
    font-size: 28px;
    font-weight: 600;
    letter-spacing: 0.22em;
    color: #cfe0d7;
    text-transform: uppercase;
  }
  .brand-tag {
    font-size: 30px;
    font-weight: 500;
    letter-spacing: 0.06em;
    color: #e9e2d2;
  }
  .grid {
    flex: 1;
    display: grid;
    grid-template-columns: 833px 834px 833px;
  }
  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 40px 56px 48px;
    text-align: center;
  }
  .tile + .tile {
    border-left: 3px solid #dfd7c5;
  }
  .tile.primary {
    background: linear-gradient(180deg, rgba(201,108,67,0.06) 0%, rgba(201,108,67,0.02) 100%);
  }
  .icon-wrap {
    width: 196px;
    height: 196px;
    border-radius: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 42px;
    box-shadow: 0 18px 36px rgba(23, 63, 53, 0.09);
  }
  .tile.primary .icon-wrap {
    background: #c96c43;
    box-shadow: 0 18px 38px rgba(201, 108, 67, 0.26);
  }
  .tile.secondary .icon-wrap {
    background: #173f35;
  }
  .tile.tertiary .icon-wrap {
    background: #f1eadb;
    border: 4px solid #173f35;
    box-shadow: 0 14px 30px rgba(23, 63, 53, 0.08);
  }
  .label {
    font-size: 72px;
    font-weight: 800;
    letter-spacing: 0.05em;
    color: #173f35;
    line-height: 1.15;
    margin-bottom: 20px;
  }
  .sub {
    font-size: 38px;
    font-weight: 500;
    color: #56655d;
    letter-spacing: 0.03em;
    line-height: 1.3;
  }
  .pill {
    margin-top: 30px;
    display: inline-block;
    padding: 12px 34px;
    border-radius: 999px;
    font-size: 28px;
    font-weight: 700;
    letter-spacing: 0.06em;
  }
  .tile.primary .pill {
    background: #f7e4da;
    color: #9e4823;
  }
  .tile.secondary .pill {
    background: #e4ede8;
    color: #173f35;
  }
  .tile.tertiary .pill {
    background: #ece5d5;
    color: #3d4d44;
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="topbar">
      <div class="brand">
        <span class="brand-zh">紙屬英文</span>
        <span class="brand-en">PaperBond</span>
      </div>
      <div class="brand-tag">每週量身編排 · 紙本與線上雙軌學習</div>
    </div>
    <div class="grid">
      <div class="tile primary">
        <div class="icon-wrap">
          <svg width="102" height="102" viewBox="0 0 24 24" fill="none" stroke="#fffdf7" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 0 2 22V5.5Z"/>
            <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5A2.5 2.5 0 0 1 22 22V5.5Z"/>
            <path d="M5.5 7.5h3"/>
            <path d="M5.5 11h3"/>
            <path d="M15.5 7.5h3"/>
            <path d="M15.5 11h3"/>
          </svg>
        </div>
        <div class="label">本週教材</div>
        <div class="sub">查看進度・下載列印</div>
        <div class="pill">家長控制台</div>
      </div>
      <div class="tile secondary">
        <div class="icon-wrap">
          <svg width="98" height="98" viewBox="0 0 24 24" fill="none" stroke="#fffdf7" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>
            <rect x="9" y="3" width="6" height="4" rx="1"/>
            <path d="m9 14 2 2 4-4"/>
          </svg>
        </div>
        <div class="label">使用說明</div>
        <div class="sub">3 步驟輕鬆陪讀</div>
        <div class="pill">快速指南</div>
      </div>
      <div class="tile tertiary">
        <div class="icon-wrap">
          <svg width="98" height="98" viewBox="0 0 24 24" fill="none" stroke="#173f35" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/>
            <path d="M14 2v6h6"/>
            <path d="M8 13h8"/>
            <path d="M8 17h5"/>
          </svg>
        </div>
        <div class="label">免費樣張</div>
        <div class="sub">免登入先看排版</div>
        <div class="pill">立即預覽</div>
      </div>
    </div>
  </div>
</body>
</html>`
}

function buildRichMenuPayload() {
  return {
    size: { width: WIDTH, height: HEIGHT },
    selected: true,
    name: 'PaperBond Default Menu v1',
    chatBarText: '快速選單',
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
          label: '使用說明',
          text: '使用說明',
        },
      },
      {
        bounds: { x: 1667, y: 0, width: 833, height: HEIGHT },
        action: {
          type: 'uri',
          label: '免費樣張',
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

  // Clean up previous PaperBond menus created by this script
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
