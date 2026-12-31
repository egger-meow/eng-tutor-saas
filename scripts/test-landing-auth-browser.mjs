// Synthetic public-only regression: never sends login email or creates a child.
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const requireWeb = createRequire(resolve('apps/web/package.json'))
const { createServer } = await import(pathToFileURL(requireWeb.resolve('vite')).href)
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:54321'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'synthetic-landing-auth-regression'
const server = await createServer({ root: resolve('apps/web'), server: { host: '127.0.0.1', port: 5186, strictPort: true } })
await server.listen()
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) })
const output = resolve('output/landing-auth-regression')
await mkdir(output, { recursive: true })
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 1000 }, hasTouch: width === 390 })
    await page.route('**/rest/v1/rpc/record_funnel_event', route => route.fulfill({contentType:'application/json',body:'null'}))
    await page.route('**/rest/v1/rpc/get_enrollment_state', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify([{status:'open',capacity:100,active_count:1,remaining:99,free_pilot_active:true}]) }))
    // Open each shared link from a fresh document, before the app has mounted.
    for (const id of ['edition', 'walkthrough', 'faq', 'reviewer', 'pricing']) {
      await page.goto('about:blank')
      await page.goto('http://127.0.0.1:5186/#' + id)
      await page.waitForFunction(anchor => {
        const top = document.getElementById(anchor)?.getBoundingClientRect().top
        return top >= 0 && top < innerHeight / 3
      }, id)
    }
    await page.goto('about:blank')
    await page.goto('http://127.0.0.1:5186/')
    if (width === 1440) {
      const header = page.locator('.public-header')
      await header.waitFor()
      for (const wide of [1745, 2880]) {
        await page.setViewportSize({ width: wide, height: 1000 })
        await page.evaluate(() => scrollTo({ top: 240, behavior: 'instant' }))
        await page.locator('.public-header.site-header-hidden').waitFor({ state: 'attached' })
        await page.evaluate(() => scrollTo({ top: 56, behavior: 'instant' }))
        await page.waitForFunction(() => {
          const nav = document.querySelector('.public-header')
          return !nav.classList.contains('site-header-hidden') && Math.abs(nav.getBoundingClientRect().top) < 1
        })
        assert.ok(await header.evaluate(nav => {
          const bg = getComputedStyle(nav, '::before')
          const rect = nav.getBoundingClientRect()
          return bg.display !== 'none' && rect.left + parseFloat(bg.left) <= 0 && rect.right - parseFloat(bg.right) >= innerWidth
        }), 'Returning sticky header must cover both edges')
        assert.ok(await page.locator('.landing-hero').evaluate(hero => {
          const rect = hero.getBoundingClientRect()
          return rect.left <= 0 && rect.right >= innerWidth && getComputedStyle(hero).borderRadius === '0px'
            && parseFloat(getComputedStyle(hero, '::before').width) <= 1100
        }), 'Only the illustration should be bounded on wide screens')
        await page.screenshot({ path: `${output}/${wide}-return.png` })
      }
      await page.setViewportSize({ width, height: 1000 })
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    }
    assert.equal(await page.locator('#pricing del').textContent(), 'NT$3,588')
    assert.match(await page.locator('.pricing-offer-annual .price').textContent(), /NT\$2,190.*現省 NT\$1,398/)
    assert.match(await page.locator('#founder .teacher-identity').textContent(), /國中英文家教/)
    assert.equal(await page.locator('.landing-hero').getByText('為什麼叫「紙屬英文」？').count(), 0)
    assert.equal(await page.locator('.hero-intro').count(), 0)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `${output}/${width}-cover.png`, animations: 'disabled' })
    const links = page.locator('#highlights a')
    assert.equal(await links.count(), 6)
    const columns = await links.evaluateAll(items => new Set(items.map(el => el.offsetLeft)).size)
    assert.equal(columns, width === 390 ? 1 : 3)
    const activate = async target => width === 390 ? target.tap() : target.press('Enter')
    const expectAnchor = async id => page.waitForFunction(anchor => {
      const top = document.getElementById(anchor).getBoundingClientRect().top
      return location.hash === '#' + anchor && top >= 0 && top < innerHeight / 3
    }, id)
    await activate(page.locator('.hero-tour'))
    await expectAnchor('edition')
    await page.locator('#edition[data-in-view]').waitFor()
    await page.locator('.floating-line-trigger').waitFor({ state: 'visible', timeout: 3000 })
    const art = page.locator('.preview-art')
    const selector = page.locator('.preview-topics button')
    const initialArt = await art.elementHandle()
    const scenes = ['shot', 'carriage', 'air circle']
    const stories = ['last-shot', 'last-train', 'deep-blue']
    // Check actual transforms in the illustration, not just the paper entrance.
    for (const index of [0, 1, 2, 0, 0]) {
      await activate(selector.nth(index))
      assert.equal(await page.locator('.preview-excerpt').evaluate(el => getComputedStyle(el).animationName), 'none')
      await page.waitForFunction(scene => {
        const node = document.querySelector('.preview-art .' + scene)
        return node?.getAnimations().some(a => a.playState === 'running') &&
          getComputedStyle(node).transform !== 'none'
      }, scenes[index])
      assert.ok(await initialArt.evaluate(el => el.isConnected))
      assert.equal(await art.locator('svg:visible').count(), 1)
      assert.equal(await art.locator('.' + scenes[index]).first().evaluate(el => getComputedStyle(el).animationDelay), '0s')
      assert.equal(await selector.nth(index).getAttribute('aria-pressed'), 'true')
      assert.equal(await page.locator('.preview-caption a').getAttribute('href'), '/sample?story=' + stories[index])
      await page.screenshot({path: `${output}/${width}-${stories[index]}.png`})
    }
    await art.evaluate(el => el.getAnimations({subtree:true}).forEach(a => a.finish()))
    await activate(selector.first())
    await page.waitForFunction(() => document.querySelector('.preview-art .shot').getAnimations().some(a => a.playState === 'running'))
    if (width === 390) {
      const session = await page.context().newCDPSession(page)
      const box = await art.boundingBox()
      const y = box.y + box.height / 2
      // Move and release like a finger, not a one-frame fling. Chromium suppresses
      // clicks immediately after a fling while waiting for it to stop.
      for (const [type, x] of [['touchStart', 280], ['touchMove', 195], ['touchMove', 100], ['touchEnd', 0]]) {
        await page.waitForTimeout(type === 'touchEnd' ? 140 : 55)
        await session.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{x, y}] : [] })
      }
      await page.getByText('One More Frame').waitFor()
      assert.equal(await selector.nth(1).getAttribute('aria-pressed'), 'true')
    }
    await activate(page.locator('.preview-hint summary'))
    await page.locator('.preview-hint[open] p').waitFor()
    await page.getByRole('tab', { name: '家長視角' }).click()
    await page.getByText('本週練習重點', { exact: false }).waitFor()
    await page.screenshot({ path: `${output}/${width}-edition.png`, animations: 'disabled' })
    await page.locator('.preview-caption a').click({ trial: true })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await activate(page.locator('#hero-tab-student'))
    await page.locator('#hero-preview-student[aria-hidden=false]').waitFor()
    await activate(selector.nth(2))
    await art.locator('.air circle').first().waitFor()
    assert.equal(await art.locator('svg:visible').evaluate(el => el.getAnimations({subtree:true}).length), 0)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await activate(page.locator('.edition-cta'))
    await expectAnchor('onboarding')
    await page.locator('#onboarding input').first().waitFor()
    await activate(page.locator('.hero-guide a[href="#walkthrough"]'))
    await expectAnchor('walkthrough')
    const tour = page.locator('#walkthrough')
    assert.equal(await tour.locator('li').count(), 0)
    assert.ok(await tour.evaluate(el => el.offsetHeight < innerHeight))
    await page.screenshot({ path: `${output}/${width}-tour.png`, animations: 'disabled' })
    const actions = page.locator('#onboarding .onboarding-actions').first()
    assert.equal(await actions.evaluate(el => getComputedStyle(el).position), 'static')
    await actions.evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}))
    await page.screenshot({path: `${output}/${width}-actions.png`, animations:'disabled'})
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.locator('#highlights a[href="#reviewer"]').click()
    await expectAnchor('reviewer')
    for (const [i, text] of [[1, '星期五去'], [2, '社團改期'], [0, 'but 後面']]) {
      await activate(page.locator('.reviewer-switch button').nth(i))
      await page.locator('.reviewer-advice').filter({hasText: text}).waitFor()
    }
    await page.locator('#reviewer').screenshot({ path: `${output}/${width}-reviewer.png`, animations: 'disabled' })
    const topics = page.locator('.faq-topics button')
    for (const [index, question] of ['為什麼叫「紙屬英文」', '紙本寫完', '沒收到 LINE', '訂閱後會每週'].entries()) {
      await topics.nth(index).click()
      assert.equal(await topics.nth(index).getAttribute('aria-pressed'), 'true')
      const trigger = page.locator('.faq-trigger').filter({ hasText: question })
      await trigger.press('Enter')
      assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
      await page.waitForFunction(() => {
        const panel = document.querySelector('.faq-item.is-open .faq-answer')
        return panel?.clientHeight && panel.clientHeight === panel.scrollHeight &&
          panel.getBoundingClientRect().bottom < innerHeight - 70
      })
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const steps = page.locator('.story-stage-btn')
    const signals = page.locator('.paper-signals-panel')
    await steps.first().scrollIntoViewIfNeeded()
    for (const index of [1, 2, 3, 0]) {
      await steps.nth(index).click()
      // Let the smooth scroll and its 750ms selection lock finish before checking.
      await page.waitForTimeout(width === 1440 ? 1000 : 350)
      assert.equal(await steps.nth(index).getAttribute('aria-current'), 'step')
      assert.equal(await signals.evaluate(el => el.classList.contains('is-active')), index === 0)
    }
    if (width === 390) {
      await signals.evaluate(el => el.scrollIntoView({ block: 'end', behavior: 'instant' }))
      await page.waitForTimeout(350)
    }
    await page.waitForFunction(() => {
      const panel = document.querySelector('.paper-signals-panel')
      return panel.classList.contains('is-active') && getComputedStyle(panel).opacity === '1' &&
        getComputedStyle(panel.querySelector('.alert-chip')).backgroundColor !==
        getComputedStyle(panel.querySelector('.signal-chip:not(.alert-chip)')).backgroundColor
    })
    await page.screenshot({ path: `${output}/${width}-story.png` })
    assert.equal(await steps.first().getAttribute('aria-current'), 'step')
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    const headerLogin = async () => {
      const menu = page.getByRole('button', { name: '開啟導覽選單', exact: true })
      if (await menu.isVisible()) await menu.click()
      await page.getByRole('link', { name: '已有帳號？登入', exact: true }).click()
      await page.locator('#login-email').waitFor({ state: 'visible' })
      await page.waitForFunction(() => { const y = document.getElementById('login')?.getBoundingClientRect().top; return y >= 0 && y < innerHeight * 0.35 && document.activeElement?.id === 'login-email' }).catch(async error => { console.log(await page.evaluate(() => ({ url: location.href, y: document.getElementById('login')?.getBoundingClientRect().top, focus: document.activeElement?.outerHTML.slice(0,180) }))); await page.screenshot({path: `${output}/${width}-failure.png`}); throw error })
    }
    await headerLogin() // Fresh onboarding state, login card does not exist yet.
    for (let repeat = 0; repeat < 2; repeat++) {
      await page.getByRole('button', { name: /首次使用？點此返回/ }).click()
      await page.locator('#onboarding').waitFor({ state: 'visible' })
      assert.equal(new URL(page.url()).hash, '#login') // The formerly broken same-hash path.
      await headerLogin()
    }
    await page.reload()
    await page.locator('#login-email').waitFor({ state: 'visible' })
    await page.getByRole('button', { name: /首次使用？點此返回/ }).click()
    await page.getByRole('button', { name: '點此登入查看教材 →', exact: true }).click()
    await page.waitForFunction(() => document.activeElement?.id === 'login-email')
    await page.screenshot({ path: `${output}/${width}-login.png` })
    await page.evaluate(() => { dispatchEvent(new WheelEvent('wheel')); scrollBy({top:200,behavior:'instant'}) })
    const userScroll = await page.evaluate(() => scrollY)
    await page.evaluate(() => { document.querySelector('main').style.paddingBottom = '100px' })
    await page.waitForTimeout(100)
    assert.equal(await page.evaluate(() => scrollY), userScroll, 'layout alignment stops after user scroll')
    await page.goto('http://127.0.0.1:5186/sample')
    await headerLogin() // Cross-route entry must also mount login mode.
    await page.goBack()
    await page.waitForURL('**/sample')
    await page.goForward()
    await page.locator('#login-email').waitFor({ state: 'visible' })
    await page.goto('http://127.0.0.1:5186/material')
    await page.getByRole('button', {name:'登入紙屬英文',exact:true}).click()
    await page.locator('#login-email').waitFor({state:'visible'})
    assert.equal(new URL(page.url()).hash, '#login')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    console.log(`${width}px: fresh header, same-hash repeats, reload, inline, cross-route and history passed`)
    await page.close()
  }
} finally { await browser.close(); await server.close() }
