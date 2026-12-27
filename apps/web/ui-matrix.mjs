// From apps/web run node ui-matrix.mjs. All network responses are local synthetic fixtures.
import { build } from 'vite'
import { chromium } from 'playwright'
import ts from 'typescript'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const kid = {
  id: 'kid',
  display_name: '小宇',
  grade: 7,
  textbook_version: '翰林',
  profile: { preferences: { interests: ['海洋'] }, weekly_minutes: 60 },
  subscription: { status: 'trialing' },
}
const mat = {
  id: 'book',
  child_id: 'kid',
  child_name: '小宇',
  material_week: '2026-11-10',
  week_number: 1,
  revision: 1,
  release_at: '2026-11-10',
  created_at: '2026-11-10',
  student_pdf_path: 'synthetic.pdf',
  answer_unlock_requires_submission: true,
  generation_summary: {
    title: 'The Sound of the Sea',
    learningFocus: '從海洋的聲音找出線索，練習問句與代名詞。',
  },
}
const proj = {
  ...mat,
  material_id: 'book',
  title: mat.generation_summary.title,
  student_lesson: {
    vocabulary: [{ id: 'v1', word: 'sound', meaningZh: '聲音' }],
    reading: {
      title: 'Under the waves',
      blocks: [
        {
          type: 'paragraph',
          text: 'Close your eyes and listen. Can you hear the sound of the ocean? Under the waves, a blue whale sings to its family.',
        },
      ],
    },
    practice: [
      {
        id: 'stage',
        titleZh: '閱讀理解',
        questions: [
          { id: 'q1', prompt: 'What can you hear?', options: ['A song', 'A train', 'A plane'] },
          { id: 'q2', prompt: 'Write a sentence.' },
        ],
      },
    ],
    homework: { estimatedMinutes: 9, questions: [
      { id: 'h1', prompt: 'Describe the sound.' }, { id: 'h2', prompt: 'What sings?', options: ['Whale', 'Rock'] },
    ] },
    selfCheckZh: ['已閱讀'],
  },
}
const fam = {
  children: [kid],
  materialHasMore: {},
  releasedMaterialCounts: { kid: 1 },
  loadingMoreMaterials: {},
}
const api = 'https://api.invalid'
process.env.VITE_SUPABASE_URL = api
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'synthetic'
const { output } = await build({
  configFile: false,
  envDir: false,
  logLevel: 'error',
  esbuild: { jsx: 'automatic' },
  oxc: { jsx: { runtime: 'automatic' } },
  build: { write: false, copyPublicDir: false, minify: false },
  plugins: [
    {
      name: 'test-data',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/hooks/use-parent-data.ts'))
          return code.replace(
            'export function useParentData(',
            'export function useParentData(){return {...' +
              JSON.stringify(fam) +
              ',getMaterialsForChild:()=>[' +
              JSON.stringify(mat) +
              ']}}; function realParentData(',
          )
      },
    },
  ],
})
// Exercise successful zero-count responses using the admin response types.
const source = ts.createSourceFile(
  'types.ts',
  readFileSync('../admin/src/client/types.ts', 'utf8'),
  ts.ScriptTarget.Latest,
  true,
)
function emptyValue(type) {
  if (ts.isUnionTypeNode(type)) return emptyValue(type.types[0])
  if (ts.isLiteralTypeNode(type)) return type.literal.text ?? null
  if (type.members)
    return Object.fromEntries(
      type.members.filter((m) => !m.questionToken).map((m) => [m.name.getText(), emptyValue(m.type)]),
    )
  if (type.kind === ts.SyntaxKind.NumberKeyword) return 0
  if (type.kind === ts.SyntaxKind.BooleanKeyword) return false
  if (ts.isArrayTypeNode(type) || type.getText().startsWith('Array<')) return []
  if (type.getText().startsWith('Record<')) return {}
  return 'synthetic'
}
const emptyAdmin = Object.fromEntries(
  Object.entries({
    overview: 'OperationsOverview',
    funnel: 'ConversionFunnelData',
    announcements: 'AnnouncementsAdminData',
    subscriptions: 'SubscriptionRevenueData',
    failures: 'FailureIntelligence',
    feedback: 'ParentFeedbackIntelligence',
    timeline: 'ChildWeekTimeline',
    productFeedback: 'ProductFeedbackIntelligence',
    waitlist: 'WaitlistData',
    aiExport: 'AiExportDataset',
  }).map(([key, name]) => [key, emptyValue(source.statements.find((s) => s.name?.text === name))]),
)
Object.assign(emptyAdmin.timeline, { targetWeek: '2026-12-07', grade: 7, childPseudonym: '合成驗收' })
const adminBuild = await build({
  root: '../admin',
  configFile: false,
  envDir: false,
  logLevel: 'error',
  build: { write: false, copyPublicDir: false },
  plugins: [
    {
      name: 'admin-fixture',
      enforce: 'pre',
      transform(_, id) {
        if (id.endsWith('/client/use-admin-data.ts'))
          return (
            'export function useAdminData(){return {...' +
            JSON.stringify(emptyAdmin) +
            ",loading:location.search.includes('loading'),error:location.search.includes('error')?'合成資料載入失敗'.repeat(10):null,qualityEra:'current',announcementsFilter:'all',timelineChildId:'',timelineWeek:''}}"
          )
      },
    },
  ],
})
let failures = 0
const browser = await chromium.launch()
async function check(path, width, logged, extra = async () => {}) {
  const page = await browser.newPage({
    viewport: { width, height: 820 },
    deviceScaleFactor: width < 600 ? 0.88 : 0.54,
    isMobile: width < 600,
    hasTouch: width < 600,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(2500)
  const errors = []
  let failBilling = path.includes('billing?failure')
  page.on('pageerror', (e) => errors.push(e.message))
  if (logged)
    await page.addInitScript(() =>
      localStorage.setItem(
        'sb-api-auth-token',
        JSON.stringify({
          access_token: 'synthetic',
          refresh_token: 'synthetic',
          expires_at: Date.now() / 1000 + 3600,
          token_type: 'bearer',
          user: { id: 'synthetic', email: 'synthetic@example.invalid' },
        }),
      ),
    )
  const sub = path.includes('submitted')
    ? {
        submitted_at: '2026-12-15T08:30Z',
        results: [
          { question_id: 'q1', status: 'correct', correct_answer: 'A song' },
          { question_id: 'q2', status: 'unanswered' },
        ],
        next_requested: false,
        can_request_next: false,
        submitted_via: 'study_desk',
        answers: { q1: 'A song' },
      }
    : null
  const draft = {
    answers: {},
    version: 1,
    self_check: [],
    updated_at: path.includes('newbook') ? null : '2026-12-10',
  }
  await page.route('**/*', async (r) => {
    const req = r.request(),
      u = new URL(req.url()),
      name = u.pathname.split('/').at(-1)
    if (u.origin === api) {
      const a = req.method() === 'POST' && req.postData() ? req.postDataJSON() : {}
      const child = { displayName: '小宇', grade: 7, revealResults: !path.includes('hidden') }
      if (name === 'otp') return r.fulfill({ status: 400, json: { message: 'synthetic' } })
      if (failBilling && name === 'subscriptions')
        return r.fulfill({ status: 400, json: { message: 'synthetic error' } })
      if (name === 'get_enrollment_state' && path.includes('unavailable'))
        return r.fulfill({ status: 400, json: { message: 'synthetic error' } })
      const response = {
        announcements: [
          {
            id: '1',
            title: '系統更新',
            body: '測試用內容',
            category: 'feature',
            published_at: '2026-12-20T08:00Z',
          },
        ],
        children: [kid],
        profiles: path.includes('childId=kid') ? { terms_version: '2026-12-26-v1', privacy_version: '2026-12-26-v1' } : {},
        subscriptions: [{
          id: 'trial', child_id: kid.id, status: 'trialing', price_twd: null, plan_code: null,
          billing_interval: null, current_period_end: null, cancel_at_period_end: false,
        }],
        child_profiles: [],
        get_owned_released_material: [mat],
        materials: [mat],
        get_student_material_projection: [proj],
        get_student_homework_submission: null,
        get_material_draft: [draft],
        get_student_material_submission: sub,
        can_open_parent_answer: !!sub,
        feedback: [],
        parent_line_bindings: [],
        get_enrollment_state: [
          {
            status: path.includes('closed') ? 'closed' : path.includes('full') ? 'waitlist' : 'open',
            capacity: 100,
            active_count: 1,
            remaining: 99,
          },
        ],
        get_child_assessment_overview: {
          childId: '00000000-0000-4000-8000-000000000001',
          status: 'not_started',
          sessionId: null,
          itemsCompleted: 0,
          targetItemCount: 15,
          completedAt: null,
        },
        'child-line-binding':
          a.action === 'status'
            ? { bound: false }
            : {
                code: '000000',
                expiresAt: new Date(Date.now() + 900000).toISOString(),
                shareText: 'synthetic',
                lineShareUrl: 'https://line.invalid/',
              },
        'study-desk-link': a.action === 'create'
          ? { enabled: true, url: 'https://demo.invalid/study?t=demo' }
          : path.includes('reshare') ? { enabled: true, createdAt: '2026-11-11', lastUsedAt: null } : { enabled: false },
        'word-lookup': { found: true, word: a.word, headword: a.word, meaningZh: '海洋' },
        'study-desk':
          a.action === 'overview'
            ? {
                child,
                materials: [
                  {
                    ...mat,
                    title: proj.title,
                    material_id: 'book',
                    draft_answered_count: 1,
                    total_question_count: 2,
                  },
                ],
              }
            : { child, projection: proj, draft, submission: path.includes('hidden') ? { submitted_at: sub.submitted_at, reveal_results: false } : sub, navigation: null },
        'material-access': {
          material: { childName: '小宇', weekNumber: 1, materialWeek: mat.material_week },
          studentPdfUrl: 'https://demo.invalid/fixture.pdf',
        },
        'synthetic.pdf': { signedURL: '/synthetic.pdf' },
      }
      return r.fulfill({
        json: name in response ? response[name] : [],
        headers: { 'access-control-allow-origin': '*' },
      })
    }
    if (u.origin !== 'https://demo.invalid') return r.abort()
    const file = (path.startsWith('/admin') ? adminBuild.output : output).find(
      (f) => f.fileName === (req.isNavigationRequest() ? 'index.html' : u.pathname.slice(1)),
    )
    if (file)
      return r.fulfill({
        body: file.code ?? file.source,
        contentType: file.fileName.endsWith('html')
          ? 'text/html; charset=utf-8'
          : name.endsWith('css')
            ? 'text/css'
            : 'text/javascript',
      })
    const publicFile = join('public', u.pathname)
    if (existsSync(publicFile) && u.pathname !== '/') return r.fulfill({ path: publicFile })
    return r.abort()
  })
  try {
    if (path === '/dashboard?newbook') {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw Error('denied') } } })
      })
    }
    await page.goto('https://demo.invalid' + path, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(450)
    // A visible button can still send taps to a floating navigation link.
    if (logged && (path === '/dashboard?newbook' || path === '/billing?childId=kid')) {
      const handoff = path.startsWith('/dashboard')
      const action = page.getByRole('button', { name: handoff ? '分享書桌連結給孩子' : '核對年繳付款明細' })
      await action.waitFor()
      await action.evaluate((el) => {
        const rect = el.getBoundingClientRect()
        const x = rect.left + rect.width / 2
        const y = rect.top + rect.height / 2
        if (y >= 0 && y < innerHeight && !el.contains(document.elementFromPoint(x, y)))
          throw Error('Initial action covered by another element')
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
      })
      await action.click()
      if (handoff) {
        await page.getByRole('link', { name: /用 LINE 傳給孩子/ }).waitFor()
        await page.getByLabel('書桌分享連結', { exact: true }).waitFor()
        if (await action.count()) throw Error('Duplicate invitation creation')
        await page.locator('.handoff-share-result').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      } else {
        await page.locator('.payment-review').waitFor()
      }
    }
    if (logged && path.includes('reshare')) {
      await page.getByRole('button', { name: '再次分享書桌' }).waitFor({ timeout: 5000 })
    }
    if (logged && path === '/materials/book?submitted#results') {
      const card = page.locator('.week2-blueprint-card')
      await card.waitFor({ timeout: 5000 })
      if (!(await card.innerText()).includes('未作答 1 題') ||
          (await page.locator('.paper-reader-container a[href^="/billing"]').count()) !== 1) {
        throw Error('Expected partial evidence and one billing action')
      }
    }
    if (path.startsWith('/study/') && await page.locator('.week2-blueprint-card').count()) throw Error('Parent blueprint on child desk')
    if (path.endsWith('submitted#stage-3')) {
      await page.getByText('隔天複習・共 2 題', { exact: true }).waitFor({ timeout: 5000 })
      const wordBox = page.locator('#chapter-homework .review-words')
      await wordBox.locator('summary').click()
      for (const name of ['The', 'sound', '.']) await wordBox.getByRole('button', { name, exact: true }).click()
      if (await page.locator('#chapter-homework textarea').inputValue() !== 'The sound.') throw Error('Word tiles failed')
      const undo = wordBox.getByRole('button', { name: '復原上一步' })
      await undo.click()
      const written = page.locator('#chapter-homework textarea')
      if (await written.inputValue() !== 'The sound') throw Error('Undo must preserve earlier words')
      await wordBox.getByRole('button', { name: '.', exact: true }).click()
      await written.fill('The sound is soft.')
      if (await undo.count()) throw Error('Undo must not overwrite manual edits')
      await page.getByText('還有 1 題', { exact: true }).waitFor({ timeout: 5000 })
    }
    if (path.includes('submitted&hidden')) {
      await page.locator('.desk-hidden-results-banner').waitFor()
      if (await page.getByText(/爸媽也會收到你的完成通知/).count()) throw Error('Unverified notification')
      const steps = page.getByRole('button', { name: '查看綁定步驟' })
      await steps.click()
      await page.getByRole('link', { name: '加入紙屬英文好友' }).waitFor()
      await page.getByRole('button', { name: '收起綁定步驟' }).click()
    }
    if (path === '/study?t=demo') {
      const start = page.locator('.study-desk-hero-actions button')
      await start.waitFor()
      const box = await start.boundingBox()
      if (!box || box.y < 0 || box.y + box.height > 820) throw Error('Study action below first screen')
    }
    if (path.startsWith('/dashboard')) {
      const panel = page.locator('.weekly-panel').first()
      await panel.locator('.study-desk-control-card').waitFor()
      const checkSpacing = async () => {
        const gaps = await panel.evaluate((root) => {
          const cards = [...root.querySelectorAll(':scope > :not(.weekly-tools), :scope > .weekly-tools > *')]
            .map((el) => el.getBoundingClientRect()).filter((rect) => rect.height > 0)
          return cards.slice(1).map((rect, i) => ({
            gap: rect.top - cards[i].bottom,
            offset: Math.max(Math.abs(rect.left - cards[0].left), Math.abs(rect.right - cards[0].right)),
          }))
        })
        if (gaps.length < 2 || gaps.some(({gap, offset}) => Math.abs(gap - 16) > 1 || offset > 1))
          throw Error('Weekly panel spacing: ' + JSON.stringify(gaps))
      }
      await checkSpacing()
      if (path === '/dashboard') {
        const handoff = panel.getByRole('region', { name: '交給孩子作答' })
        await handoff.getByRole('button', { name: '分享書桌連結給孩子' }).waitFor()
        await handoff.getByRole('button', { name: '在這台裝置繼續寫' }).waitFor()
        if (await handoff.getByRole('link', { name: '查看學習進度' }).count()) throw Error('Parent progress inside child handoff')
        const cover = panel.locator('.weekly-copy')
        await cover.locator('h2').evaluate(el => { el.textContent = '從 Ocean Sounds 到深海探索：追蹤聲音的科學與歷史（2022–2026）' })
        await cover.locator('.weekly-cover-art').evaluate(async el => {
          await el.decode()
          const art = el.getBoundingClientRect()
          const cover = el.parentElement.getBoundingClientRect()
          if (Math.abs(art.height - art.width * 640 / 900) > 1 ||
              art.top < cover.top || art.right > cover.right + 1 || art.bottom > cover.bottom + 1 || art.left < cover.left - 1) {
            throw Error('Cover artwork clipped or distorted')
          }
        })
        if (process.env.UI_SCREENSHOTS) {
          await cover.screenshot({ path: join(process.env.UI_SCREENSHOTS, width + '-handoff.png') })
        }
      }
      if (path === '/dashboard') {
        const history = page.locator('.desk-history-link').first()
        const card = page.locator('.child-dashboard-card').first()
        if (await history.evaluate(el => getComputedStyle(el).textDecorationLine !== 'none'))
          throw Error('History link has a persistent underline')
        await history.hover()
        const edge = await card.evaluate(el => {
          const style = getComputedStyle(el)
          return { shadow: style.boxShadow, border: style.borderRightWidth, fill: style.backgroundColor }
        })
        if (edge.shadow !== 'none' || edge.border !== '0px' || edge.fill !== 'rgba(0, 0, 0, 0)')
          throw Error('Visible outer dashboard card edge on hover: ' + JSON.stringify(edge))
        if (process.env.UI_SCREENSHOTS) {
          await page.mouse.move(0, 0)
          await history.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
          await page.screenshot({ path: join(process.env.UI_SCREENSHOTS, width + '-card-edges.png') })
        }
      }
      if (path === '/dashboard' && process.env.UI_SCREENSHOTS) {
        await page.locator('.child-card-body').first().screenshot({ path: join(process.env.UI_SCREENSHOTS, width + '-weekly.png') })
      }
      if (path !== '/dashboard?newbook') {
        await extra(page)
        await checkSpacing()
      }
    }
    if (logged && path === '/materials/book') {
      const passage = page.locator('#chapter-reading .reading-lookup-surface')
      const core = passage.getByRole('button', { name: 'sound', exact: true })
      await core.click()
      const card = page.getByRole('dialog', { name: 'sound 翻譯與發音' })
      const reveal = card.getByRole('button', { name: '仍想看中文提示' })
      await reveal.waitFor()
      if (await card.getByText('聲音', { exact: true }).count()) throw Error('Core meaning revealed before request')
      await reveal.click()
      await card.getByText('聲音', { exact: true }).waitFor()
      await card.getByRole('button', { name: '關閉查字卡' }).click()
      const lookup = page.waitForRequest(req => req.url().endsWith('/word-lookup') && req.postDataJSON()?.word === 'ocean', { timeout: 5000 })
      await passage.evaluate(element => {
        const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
        while (nodes.nextNode()) {
          const node = nodes.currentNode
          const start = node.textContent.indexOf('ocean')
          if (start === -1) continue
          getSelection().setBaseAndExtent(node, start, node, start + 'ocean'.length)
          return
        }
        throw Error('Missing test selection')
      })
      await lookup
      const selectionCard = page.getByRole('dialog', { name: 'ocean 翻譯與發音' })
      await selectionCard.getByText('海洋', { exact: true }).waitFor()
      const speak = await selectionCard.getByRole('button', { name: '聽發音' }).boundingBox()
      const close = await selectionCard.getByRole('button', { name: '關閉查字卡' }).boundingBox()
      if (!speak || !close || speak.y !== close.y || speak.width < 44 || close.width < 44) {
        throw Error('Lookup actions are not aligned at reachable sizes')
      }
      if (process.env.UI_SCREENSHOTS) {
        await page.screenshot({ path: join(process.env.UI_SCREENSHOTS, width + '-lookup.png') })
      }
      await selectionCard.getByRole('button', { name: '關閉查字卡' }).click()
      await page.getByRole('button', { name: '看原文', exact: true }).first().click()
      const preview = page.getByRole('dialog', { name: '對照閱讀原文' })
      await preview.getByRole('button', { name: 'sound', exact: true }).click()
      await preview.getByRole('dialog', { name: 'sound 翻譯與發音' }).waitFor()
      await page.keyboard.press('Escape')
      await preview.getByRole('dialog', { name: 'sound 翻譯與發音' }).waitFor({ state: 'detached' })
      await preview.getByRole('button', { name: '回到原位' }).click()
    }
    if (failBilling) {
      await page.getByRole('button', { name: '重新載入訂閱' }).waitFor()
      if (await page.getByText('先新增孩子', { exact: true }).count()) throw Error('False empty state')
      failBilling = false
      await page.getByRole('button', { name: '重新載入訂閱' }).click()
      await page.getByRole('button', { name: '重新載入訂閱' }).waitFor({ state: 'detached' })
    }
    if (logged && ['/guide', '/about'].includes(path)) {
      if (
        (await page.locator('a[href^="/#"]').count()) ||
        !(await page.locator('a[href="/billing"]').count())
      )
        throw Error('Incorrect session navigation')
    }
    if (path.startsWith('/waitlist')) {
      const title = path.includes('closed')
        ? '目前暫停招生'
        : path.includes('full')
          ? '目前名額已滿'
          : path.includes('unavailable')
            ? '暫時無法確認名額'
            : '目前開放申請'
      await page.getByRole('heading', { name: title }).waitFor()
      if (await page.locator('a[href="/waitlist"]').count()) throw Error('Waitlist links to itself')
    }
    if (path.startsWith('/admin')) {
      const active = page.locator('.cockpit-nav .nav-tab-btn.active')
      await active.waitFor()
      if (path.includes('?error')) await page.getByRole('button', { name: '重新載入' }).waitFor()
    }
    if (path === '/children/kid/materials') {
      const item = page.locator('.material-history-item').first()
      await item.waitFor()
      if (
        (await item.locator('a[href^="/materials/"].button').count()) !== 1 ||
        (await item.locator('h3 a').count())
      )
        throw Error('Expected one primary reader link in history')
    }
    if (path.includes('long'))
      await page
        .locator('h1')
        .first()
        .evaluate((el) => (el.textContent = '很長的孩子暱稱與教材標題'.repeat(8)))

    if (path === '/waitlist?closed') {
      await page.locator('input[type=email]').fill('fixture@example.invalid')
      await page.locator('button[type=submit]').click()
      await page.getByText('目前無法寄送登入信，請稍後再試。').waitFor()
      if (await page.locator('button[type=submit]').isDisabled()) throw Error('Login retry unavailable')
    }
    if (process.env.UI_SCREENSHOTS && !path.startsWith('/admin?')) {
      const key = path.replace(/[^a-z0-9]+/gi, '-')
      await page.screenshot({ path: join(process.env.UI_SCREENSHOTS, width + '-' + logged + key + '.png') })
    }
    const obs = await page.evaluate(() => {
      const normal = document.documentElement.scrollWidth - innerWidth
      document.documentElement.style.fontSize = '200%'
      void document.body.offsetHeight
      const zoom = document.documentElement.scrollWidth - innerWidth
      const bad = [...document.querySelectorAll('body *')]
        .filter((e) => e.getBoundingClientRect().right > innerWidth + 2 && !e.closest('svg'))
        .slice(0, 4)
        .map((e) => e.className)

      const inputs = [
        ...document.querySelectorAll(
          'a,button,summary,[role="button"],input:not([type=hidden]),select,textarea,[aria-disabled=true]',
        ),
      ].filter(
        (i) =>
          i.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
          i.offsetWidth &&
          !i.closest('[inert]'),
      )
      const label = (i) =>
        (i.getAttribute('aria-label') || i.innerText || i.placeholder || i.className || '?')
          .trim()
          .slice(0, 17)
      const fake = inputs
        .filter(
          (i) => i.matches(':disabled,[aria-disabled=true]') && getComputedStyle(i).cursor === 'pointer',
        )
        .map(label)
      const heads =
        [...document.querySelectorAll('h1')]
          .map((i) => i.innerText)
          .join()
          .slice(0, 26) || document.body.innerText.slice(0, 32)
      return [
        heads,
        normal,
        zoom,
        zoom > 1 ? bad : [],
        fake.slice(0, 5),
        inputs
          .filter((i) => i.matches('button') && getComputedStyle(i).borderTopStyle === 'outset')
          .map(label),
      ]
    })
    if (!obs[0] || obs[1] > 1 || obs[2] > 1 || obs[4].length || obs[5].length || errors.length) failures++
    console.log(width, path, JSON.stringify(obs), errors[0] || '')
  } catch (e) {
    failures++
    console.log(path, e.message.slice(0, 600), errors[0] || '', (await page.locator('body').innerText()).slice(-450))
  } finally {
    await page.close()
  }
}

try {
  const publicPaths = [
    '/',
    '/about',
    '/guide',
    '/sample',
    '/waitlist',
    '/checkup',
    '/material',
    '/material?t=demo',
    '/study',
    '/study?t=demo',
    '/study/book?t=demo',
    '/study/book?t=demo&submitted&hidden#results',
    '/study/book?t=demo&submitted#stage-3',
    '/pay',
    '/auth/callback',
    '/privacy',
    '/terms',
    '/refund',
    '/materials/book#results',
    '/billing?childId=kid',
    '/waitlist?full',
    '/waitlist?closed',
  ]
  const paths = [
    ...publicPaths,
    '/dashboard',
    '/dashboard?newbook',
    '/dashboard?submitted',
    '/dashboard?newbook&reshare',
    '/assessment',
    '/children/new',
    '/children',
    '/children/kid/edit',
    '/children/kid/materials',
    '/children/kid/assessment',
    '/feedback/book',
    '/parent-guide-feedback',
    '/billing',
    '/billing?childId=kid',
    '/announcements',
    '/announcements/1',
    '/materials/book',
    '/materials/book?submitted#results',
  ]
  paths.push(
    '/billing?failure',
    '/children/kid/materials?long',
    '/waitlist?unavailable',
    '/guide',
    '/about',
    '/waitlist',
    ...[
      'overview',
      'funnel',
      'announcements',
      'subscriptions',
      'failures',
      'feedback',
      'product',
      'timeline',
      'waitlist',
      'export',
    ].flatMap((tab) => ['', '?error', '?loading'].map((q) => '/admin' + q + '#' + tab)),
  )
  async function more(p) {
    if (new URL(p.url()).pathname === '/dashboard') {
      await p.locator('.learning-disclosure-trigger').first().click()
      await p.locator('.study-desk-control-summary').click()
      await p.waitForTimeout(270)
    }
  }
  for (const width of [390, 320, 768, 1440])
    for (let i = 0; i < paths.length; i += 4)
      await Promise.all(
        paths.slice(i, i + 4).map((path, j) => {
          if (process.env.UI_MATCH && !path.includes(process.env.UI_MATCH)) return
          return check(path, width, i + j >= publicPaths.length, more)
        }),
      )
} finally {
  await browser.close()
  console.log({ failures })
  if (failures) process.exitCode = 1
}
