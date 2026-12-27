import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const cutoutPath = resolve('apps/web/public/founder/jjmow-portrait-cutout.png')
const outputPath = resolve('apps/web/public/founder/jjmow-brand.png')

const cutoutBase64 = (await readFile(cutoutPath)).toString('base64')
const cutoutDataUri = `data:image/png;base64,${cutoutBase64}`

const html = `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@500;600;700;900&family=Playfair+Display:ital,wght@1,700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1536px;
      height: 1024px;
      background: transparent;
      overflow: hidden;
      -webkit-font-smoothing: antialiased;
    }
    .canvas {
      position: relative;
      width: 1536px;
      height: 1024px;
      background: transparent;
    }
    .copy {
      position: relative;
      z-index: 2;
      width: 740px;
      height: 100%;
      padding: 48px 0 36px 76px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      color: #0e2c15;
      font-family: 'Noto Serif TC', serif;
    }
    .eyebrow {
      font-size: 38px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #173a20;
      margin-bottom: 4px;
    }
    .name-row {
      display: flex;
      align-items: baseline;
      gap: 12px;
      line-height: 1.04;
      margin-bottom: 12px;
    }
    .name-en {
      font-family: Georgia, 'Noto Serif TC', serif;
      font-style: italic;
      font-weight: 700;
      font-size: 98px;
      letter-spacing: -0.02em;
      color: #0e2c15;
    }
    .name-zh {
      font-family: 'Noto Serif TC', serif;
      font-weight: 900;
      font-size: 74px;
      letter-spacing: 0.02em;
      color: #0e2c15;
    }
    .role {
      font-size: 38px;
      font-weight: 700;
      letter-spacing: 0.05em;
      color: #173a20;
      margin-bottom: 18px;
    }
    .quote {
      font-size: 138px;
      font-weight: 900;
      line-height: 1.07;
      letter-spacing: -0.02em;
      color: #0e2c15;
      margin-bottom: 20px;
      white-space: nowrap;
    }
    .quote span {
      display: block;
    }
    .subquote {
      font-size: 44px;
      font-weight: 700;
      line-height: 1.36;
      color: #14361d;
      margin-bottom: 20px;
    }
    .subquote span {
      display: block;
    }
    .credentials {
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 18px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      white-space: nowrap;
      padding: 9px 20px;
      border-radius: 999px;
      font-size: 24px;
      font-weight: 700;
      letter-spacing: 0.02em;
      line-height: 1.25;
      border: 1.5px solid rgba(19, 52, 27, 0.28);
      background: rgba(255, 252, 245, 0.72);
      color: #13341b;
    }
    .badge.primary {
      background: #14361d;
      border-color: #14361d;
      color: #f8f4ea;
    }
    .badge.gold {
      border-color: rgba(162, 118, 42, 0.55);
      background: rgba(250, 242, 224, 0.85);
      color: #5b3e11;
    }
    .academic {
      font-size: 26px;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: #214429;
      white-space: nowrap;
    }
    .portrait-wrap {
      position: absolute;
      top: 0;
      right: 0;
      width: 880px;
      height: 1024px;
      overflow: hidden;
      z-index: 1;
      pointer-events: none;
      -webkit-mask-image: linear-gradient(to bottom, #000 84%, transparent 100%);
      mask-image: linear-gradient(to bottom, #000 84%, transparent 100%);
    }
    .portrait {
      position: absolute;
      top: -183px;
      right: 0;
      width: 860px;
      height: 1290px;
      display: block;
      -webkit-mask-image: linear-gradient(to right, transparent 0%, #000 3.5%);
      mask-image: linear-gradient(to right, transparent 0%, #000 3.5%);
    }
  </style>
</head>
<body>
  <div class="canvas">
    <div class="copy">
      <p class="eyebrow">紙屬英文創作者</p>
      <div class="name-row">
        <span class="name-en">JJmow</span>
        <span class="name-zh">老師</span>
      </div>
      <p class="role">英文家教 × 系統開發</p>
      <h1 class="quote">
        <span>我可以，</span>
        <span>你也可以。</span>
      </h1>
      <p class="subquote">
        <span>把學習的方法，</span>
        <span>做成陪你進步的系統。</span>
      </p>
      <div class="credentials">
        <span class="badge primary">會考英文 A++</span>
        <span class="badge">學測頂標</span>
        <span class="badge gold">多益金色證書</span>
      </div>
      <p class="academic">陽明交大數據所碩士班 ｜ 管科 × 資工雙主修</p>
    </div>
    <div class="portrait-wrap">
      <img class="portrait" src="${cutoutDataUri}" alt="" />
    </div>
  </div>
</body>
</html>`

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 1536, height: 1024 },
    deviceScaleFactor: 1,
  })
  await page.setContent(html, { waitUntil: 'networkidle' })
  await page.evaluate(async () => {
    await document.fonts.ready
    const loaded = [...document.fonts].filter(f => f.status === 'loaded').map(f => `${f.family}:${f.weight}:${f.style}`)
    console.log('Loaded fonts:', [...new Set(loaded)].join(', '))
  })
  await page.screenshot({ path: outputPath, omitBackground: true })
  console.log('Generated:', outputPath)
} finally {
  await browser.close()
}
