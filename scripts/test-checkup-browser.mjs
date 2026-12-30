// Only synthetic, intercepted traffic. Exercise the same sanitizer and grader as the Edge Function.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { gradeCheckupSubmission, sanitizeCheckupItem } from '../supabase/functions/_shared/public-checkup.ts'

const requireWeb = createRequire(resolve('apps/web/package.json'))
const { createServer } = await import(pathToFileURL(requireWeb.resolve('vite')).href)
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:54321'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'synthetic-public-checkup'
const base = 'http://127.0.0.1:5189'
const output = resolve('output/phase-review')
await mkdir(output, { recursive: true })
const passage = { id: 'story', title: 'The Garden', content: 'The children brought water to the school garden every morning. Soon they saw their first flowers.' }
const items = Array.from({ length: 8 }, (_, i) => ({
  id: 'item-' + i, domain: i < 2 ? 'vocabulary' : i < 5 ? 'grammar' : 'reading',
  skill: i < 2 ? 'core_vocabulary' : i < 5 ? 'verb_tense_agreement' : 'explicit_information',
  prompt: i < 5 ? "Mia and Leo ___ at school yesterday." : 'What did the children see in the garden?',
  choices: (i < 5 ? ['were', 'was', 'is', 'are'] : ['Flowers', 'Bikes', 'Bags', 'Chairs'])
    .map((text, n) => ({ text, id: 'ABCD'[n] })),
  passage_id: i < 5 ? null : 'story', correct_choice: 'A', difficulty: 1,
}))

const server = await createServer({ root: resolve('apps/web'), server: { host: '127.0.0.1', port: 5189, strictPort: true } })
await server.listen()
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) })
try {
  for (const width of [1440, 375, 320]) {
    const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 930 : 812 }, reducedMotion: width === 375 ? 'no-preference' : 'reduce' })
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    let full = false
    let startCount = 0
    let postCount = 0
    let firstTry
    const emailRequests = []
    const capture = async name => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
      await page.screenshot({ path: `${output}/${name}-${width}.png`, animations: 'disabled' })
    }
    await page.route('**/*', async route => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin === base) return route.continue()
      if (url.origin !== process.env.VITE_SUPABASE_URL) return route.abort()
      if (url.pathname.endsWith('get_enrollment_state')) {
        return route.fulfill({ json: [{ status: full ? 'waitlist' : 'open', capacity: 100, active_count: full ? 101 : 12, remaining: full ? 0 : 88 }] })
      }
      if (url.pathname.endsWith('/public-checkup')) {
        const data = req.postDataJSON()
        if (data.action === 'start') {
          startCount++
          return route.fulfill({ json: { gradeStage: data.gradeStage, sessionToken: 'test', totalItems: items.length, items: items.map(item => sanitizeCheckupItem(item, passage)) } })
        }
        postCount++
        if (postCount === 1) {
          firstTry = data.responses
          return route.fulfill({ status: 503, json: { error: 'temporarily_unavailable' } })
        }
        if (postCount === 3) return route.fulfill({ status: 410, json: { error: 'session_expired' } })
        assert.deepEqual(data.responses, firstTry)
        return route.fulfill({ json: { result: gradeCheckupSubmission(items, data.responses, 'grade_8') } })
      }
      if (url.pathname.endsWith('/start-landing-onboarding')) {
        emailRequests.push(req.postDataJSON())
        return route.fulfill({ json: { status: 'accepted' } })
      }
      return route.fulfill({ json: null })
    })

    await page.goto(base)
    await page.locator('.hero-cta').filter({ hasText: '填孩子資料，免費開始' }).waitFor()
    await page.waitForFunction(() => document.querySelector('.preview-paper')?.getAnimations().every(a => a.playState === 'finished'))
    const actions = await page.locator('.hero-actions a').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))
    assert.equal(actions.length, 2)
    assert.equal(actions[0].height, actions[1].height)
    assert.ok(Math.abs(actions[0].width - actions[1].width) < 1)
    if (width === 320) {
      assert.equal(actions[0].left, actions[1].left)
      assert.ok(actions[0].bottom < actions[1].top)
    } else {
      assert.equal(actions[0].top, actions[1].top)
      assert.ok(actions[0].right < actions[1].left)
    }
    assert.ok(actions[1].bottom < 812)
    await capture('home')
    await page.locator('.preview-topics button').nth(1).click()
    await page.getByText('One More Frame').waitFor()
    await page.locator('.preview-topics button').nth(2).click()
    await page.getByText('A Breath of Air').waitFor()
    await page.locator('.hero-guide a[href="#walkthrough"]').click()
    await page.locator('.tour-checkup').click()
    await page.getByRole('radio', { name: /國二/ }).check()
    const start = page.getByRole('button', { name: '開始 3 分鐘弱點體檢' })
    const box = await start.boundingBox()
    assert.ok(box.y + box.height < 812)
    await capture('intro')
    await start.click()
    const option = page.locator('.checkup-option-btn')
    await option.nth(1).click()
    await page.reload()
    await page.getByText('第 2 / 8 題').waitFor()
    await page.getByText('回上一題', { exact: false }).click()
    assert.equal(await option.nth(1).getAttribute('aria-pressed'), 'true')
    await option.nth(1).click()
    await page.getByText('不太確定', { exact: false }).click()
    for (let i = 2; i < 8; i++) {
      await page.getByText(`第 ${i + 1} / 8 題`).waitFor()
      if (i === 5) {
        await page.locator('.checkup-passage-body').waitFor()
        await capture('reading')
      }
      await option.first().click()
    }
    await page.getByText('重新送出答案').click()
    await page.locator('#checkup-result-title').waitFor()
    assert.equal(postCount, 2)
    assert.equal(startCount, 1)
    assert.equal(firstTry.length, 8)
    assert.equal(firstTry[1].skipped, true)
    assert.equal(await page.locator('.checkup-bar-fill').first().evaluate(e => e.style.width), '0%')
    const share = decodeURIComponent(await page.locator('.checkup-share-actions a').getAttribute('href'))
    assert.doesNotMatch(share, /國二|6\/8|核心單字|sessionToken/)
    await capture('result')
    await page.locator('#checkup-nickname').fill('合成測試')
    await page.locator('.checkup-chip').first().click()
    await page.getByText('改用 Email 領取').click()
    assert.equal(await page.locator('#onboarding input').first().inputValue(), '合成測試')
    await page.getByText('下一步，選擇登入方式').click()
    await page.locator('#landing-onboarding-email').fill('synthetic@example.invalid')
    await page.getByRole('button', { name: '開始準備第一週教材', exact: true }).click()
    await page.getByText('已收到孩子資料，請查看信箱').waitFor()
    assert.equal(emailRequests.length, 1)
    assert.equal(emailRequests[0].email, 'synthetic@example.invalid')
    const emailDraft = emailRequests[0].draft
    assert.equal(emailDraft.grade, 8)
    assert.ok(emailDraft.interests.includes('籃球 / NBA'))
    assert.match(emailDraft.knownWeaknesses, /核心單字/)
    assert.equal(await page.locator('.week1-fast-progress').count(), 0)
    await page.goto(base + '/checkup')
    await page.getByText('再做一次體檢').click()
    await start.click()
    for (let i = 0; i < 8; i++) await option.first().click()
    await page.getByText('重新開始體檢').click()
    await start.waitFor()
    full = true
    await page.goto(base + '/#login')
    await page.getByRole('link', { name: '登記候補' }).first().waitFor()
    await page.locator('#login-email').waitFor()
    assert.equal(await page.locator('#onboarding').count(), 0)
    assert.equal(await page.locator('.hero-cta').getAttribute('href'), '/waitlist')
    assert.deepEqual(errors, [])
    console.log(`PASS ${width}px: CTA alignment, topic switch, quiz, resume, retry, share privacy, draft, expiry, waitlist login`)
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
