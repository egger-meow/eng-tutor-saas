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
    for (const id of ['walkthrough', 'faq', 'reviewer', 'pricing']) {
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
    await page.locator('.hero-tour').click()
    const tour = page.locator('#walkthrough')
    const scenes = tour.locator('.tour-scenes > li')
    assert.equal(await scenes.count(), 5)
    await page.waitForFunction(() => Math.abs(document.getElementById('walkthrough').getBoundingClientRect().top) < 110)
    await tour.locator('.tour-index button').first().waitFor()
    for (let i = 0; i < 5; i++) {
      await scenes.nth(i).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      if (width === 1440) await tour.locator('nav button[aria-current="step"]').filter({hasText: '0' + (i + 1)}).waitFor()
      await scenes.nth(i).evaluate(el => Promise.all([...el.querySelectorAll('img')].map(img => img.decode())))
      await page.screenshot({ path: `${output}/${width}-tour-${i + 1}.png`, animations: 'disabled' })
    }
    const jump = tour.locator('nav button').nth(2)
    if (width === 1440) await jump.press('Enter')
    else await jump.tap()
    await tour.locator('nav button[aria-current="step"]').filter({hasText: '03'}).waitFor()
    assert.equal(await tour.locator('del').textContent(), 'dropped')
    const choice = tour.locator('.option-card').nth(1)
    if (width === 390) await choice.tap()
    else await choice.press('Enter')
    assert.equal(await tour.locator('.tour-review strong').textContent(), '答對了')
    await tour.getByRole('button', {name: /清除|取消選取/}).click()
    assert.match(await tour.locator('.tour-review strong').textContent(), /未作答/)
    await tour.locator('summary').click()
    assert.equal(await tour.locator('details[open]').count(), 1)
    await tour.locator('.tour-actions .button').click()
    await page.locator('#onboarding').waitFor({state: 'visible'})
    await page.waitForFunction(() => {
      const rect = document.querySelector('#onboarding').getBoundingClientRect()
      return location.hash === '#onboarding' && rect.top < innerHeight / 2 && rect.bottom > 0
    })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.locator('.hero-guide a[href="#edition"]').click()
    await page.waitForFunction(() => {
      const top = document.getElementById('edition').getBoundingClientRect().top
      return top >= 0 && top < innerHeight / 3
    })
    await page.getByRole('tab', { name: '家長視角' }).click()
    await page.getByText('本週練習重點', { exact: false }).waitFor()
    await page.screenshot({ path: `${output}/${width}-edition.png`, animations: 'disabled' })
    await page.locator('.preview-caption a').click({ trial: true })
    await page.locator('a[href="#reviewer"]').first().click()
    await page.waitForFunction(() => {
      const top = document.querySelector('#reviewer').getBoundingClientRect().top
      return top >= 0 && top < innerHeight / 3
    })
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
