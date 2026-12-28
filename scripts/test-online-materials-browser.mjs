// Synthetic UI acceptance fixture. RPC behavior is mocked here; authorization,
// grading and transactional invariants are verified by test:db separately.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const requireWeb = createRequire(resolve('apps/web/package.json'))
const { createServer } = await import(pathToFileURL(requireWeb.resolve('vite')).href)
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:54321'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'synthetic-browser-fixture'
const fixtureDir = resolve('apps/web/.runtime')
await mkdir(fixtureDir, { recursive: true })
await writeFile(resolve(fixtureDir, 'online-reader.html'), '<div id="root"></div><script type="module" src="/\.runtime/online-reader.tsx"></script>')
await writeFile(resolve(fixtureDir, 'online-reader.tsx'), `
import React from 'react'; import {createRoot} from 'react-dom/client';
import {PaperReader} from '../src/components/materials/renderer/PaperReader';
import {useSubmissionReview} from '../src/components/materials/renderer/use-submission-review';
import {ParentGuideFeedbackPage} from '../src/routes/ParentGuideFeedbackPage';
import {Week2UnlockBlueprintCard} from '../src/components/dashboard/Week2UnlockBlueprintCard';
import {SubmissionReview} from '../src/components/materials/renderer/SubmissionReview';
import {MaterialActions} from '../src/components/materials/MaterialActions';
import {AppShell} from '../src/components/layout/AppShell';
import {ParentNavigation} from '../src/components/layout/ParentNavigation';
import {useRoute,navigate} from '../src/app/use-route';
import '../src/index.css'; import '../src/App.css';
function Fixture(){const route=useRoute();window.__readerNavigate=navigate;return <AppShell header={<ParentNavigation email="synthetic@example.invalid" onSignOut={()=>{}}/>}><div className="container scoped-material-page">{route.name==='dashboard'?<h1>Synthetic dashboard</h1>:<><MaterialActions childName="合成驗收教材" showPreviewLink material={{id:'synthetic-material',child_id:'synthetic-child',material_week:'2026-09-30',revision:1,student_pdf_path:'',parent_answer_pdf_path:'',generation_summary:{},created_at:'2026-09-30',release_at:'2026-09-30',feedback:null}}/><PaperReader studentPdfUrl="https://expired.invalid/old-signed.pdf" projection={{
 material_id:'synthetic-material',child_id:'synthetic-child',child_name:'合成驗收教材',
 material_week:'2026-09-30',week_number:1,revision:1,title:'Synthetic UI fixture',
 student_pdf_path:'',release_at:'2026-09-30',student_lesson:{
 vocabulary:[{id:'v1',word:'sound',meaningZh:'聲音'}],
 reading:{title:'Read and listen',blocks:[{type:'paragraph',text:'We hear a sound.'}]},
 practice:[{id:'stage',titleZh:'練習',questions:[
 {id:'q1',prompt:'Choose a sound.',options:['Music','Silence']},
 {id:'q2',prompt:'Write a sentence.'},
 {id:'q3',prompt:'Complete a table.',responseLayout:{type:'table',headers:['Clue','Response'],rows:[{label:'Sound',cells:[{responseUnitId:'q3-cell',placeholder:'Your observation'}]}]}},
 {id:'q4',prompt:'Explain a new format.',responseLayout:{type:'custom',title:'Compare these observations',items:['A long unfamiliar lesson description']}}]}],selfCheckZh:['已閱讀']
 }}}/></>}</div></AppShell>};
function Child(){return <div className="paper-sheet paper-completion"><SubmissionReview review={useSubmissionReview('synthetic-material','synthetic-token',true)} questionNumbers={{q2:2}} onJump={id=>window.__jump=id}/></div>}
function CitedReview(){
 const analysis={questionId:'detail',focus:'經過和停下的差別',text:'孩子選了圖書館。火車經過圖書館，直到公園才停下。哪個動詞告訴我們火車停了？',quote:'The train passes the library and stops at the park.',practice:'換成公車路線，找出經過的站和停靠的站。'}
 const questions=[{id:'detail',prompt:'Where does the train stop?',itemType:'detail',options:['At the library.','At the park.']}]
 const submission={answers:{detail:'A'},results:[{question_id:'detail',status:'incorrect',correct_answer:'B',explanation_zh:'車子經過圖書館，直到公園才停下。注意 stops 和 passes 的差別。',likely_misconception_zh:'容易把「經過的地方」當成「停下的地方」。'}]}
 return <div className="paper-reader-container"><div className="paper-sheet paper-completion">
   <SubmissionReview submission={submission} questions={questions} questionNumbers={{detail:1}} review={{child:false,result:{source:'analysis',questionId:'detail',focus:analysis.focus,text:analysis.text,analyses:[analysis]}}}/>
   <Week2UnlockBlueprintCard analysis={analysis} questions={questions} childName="小安" childId="synthetic-child" materialId="synthetic-material" submission={submission} reflection={{difficulty_feel:'just_right',next_topic_wish:'try_new'}}/>
 </div></div>
}
createRoot(document.getElementById('root')).render(location.search==='?guide'?<ParentGuideFeedbackPage session={{user:{}}}/>:location.search==='?cited'?<CitedReview/>:location.search==='?child'?<Child/>:<Fixture/>);
`)
const server = await createServer({ root: resolve('apps/web'), server: { host: '127.0.0.1', port: 5178, strictPort: true } })
await server.listen()
const browser = await chromium.launch({ headless: true })
const evidence = []
try {
  for (const [device, viewport] of [['small-phone', { width: 320, height: 844 }], ['phone', { width: 390, height: 844 }], ['tablet', { width: 820, height: 1180 }], ['desktop', { width: 1440, height: 1000 }]]) {
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 1000 })
    await context.addInitScript(() => {
      class Utterance { constructor(text) { this.text = text } }
      window.SpeechSynthesisUtterance = Utterance
      let current = null
      const events = new EventTarget()
      Object.defineProperty(window, 'speechSynthesis', { value: {
        getVoices: () => [{ voiceURI: 'synthetic-english', name: 'Synthetic English', lang: 'en-US' }],
        addEventListener: (...args) => events.addEventListener(...args),
        removeEventListener: (...args) => events.removeEventListener(...args),
        cancel: () => { const prior = current; current = null; prior?.onerror?.({ error: 'canceled' }) },
        speak: (utterance) => { current = utterance; utterance.onstart?.() },
      }, configurable: true })
    })
    let draft = { answers: {}, self_check: [], version: 0, updated_at: null }
    let submission = null
    let reviewReads = 0, reviewEnabled = true
    let requests = 0
    let feedback = 0
    let delaySave = false
    let quota = false
    let temporarilyUnavailable = false
    let failSubmissionRead = true
    let savedFeedback = null
    let pdfRequests = 0
    const learningEvents = []
    await context.route('http://127.0.0.1:54321/**', async (route) => {
      const name = new URL(route.request().url()).pathname.split('/').at(-1)
      const body = route.request().method() === 'POST' ? route.request().postDataJSON() : null
      let response
      if (name === 'material-pdf') {
        assert.equal(body.materialId, 'synthetic-material')
        assert.equal(body.kind, 'student')
        assert.equal(body.path, undefined, 'browser cannot select a storage object')
        pdfRequests++
        await new Promise((done) => setTimeout(done, 400))
        response = pdfRequests === 1 ? { state: 'queued' } : { state: 'ready', url: 'http://127.0.0.1:54321/synthetic.pdf' }
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response) })
        return
      }
      if (name === 'synthetic.pdf') {
        await route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-synthetic-download-fixture' })
        return
      }
      if (name === 'feedback') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ difficulty: 3, completion_rate: savedFeedback?.p_completion_rate ?? null, weak_area: 'reading', parent_comments: savedFeedback?.p_parent_comments ?? 'Existing observation', mistakes_text: 'Preserved mistakes', child_comments: savedFeedback?.p_child_comments ?? 'Preserved child voice' }) })
        return
      }
      if (name === 'get_student_material_submission' && failSubmissionRead) {
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'synthetic read failure' }) })
        return
      }
      if (name === 'get_enrollment_state') response = [{ status: 'open', capacity: 100, active_count: 1, remaining: 99, free_pilot_active: true }]
      else if (name === 'record_funnel_event') response = null
      else if (name === 'get_material_learning_navigation') response = null
      else if (name === 'save_material_learning_navigation') response = { success: true, version: body.p_client_version + 1, chapter_id: body.p_chapter_id, question_id: body.p_question_id }
      else if (name === 'get_material_draft') response = [draft]
      else if (name === 'can_open_parent_answer') response = false
      else if (name === 'get_student_material_submission') response = submission
      else if (name === 'read_submission_review') {
        assert.ok(submission)
        assert.deepEqual(body, { p_material_id: 'synthetic-material' })
        response = !reviewEnabled ? null : reviewReads++ ? { text: '請孩子指出文中的聲音線索。', questionId:'q2', focus:'說出想法', source:'assisted' } : { pending: true }
      }
      else if (name === 'get_student_homework_submission') response = null
      else if (name === 'get_student_homework_draft') response = { answers: {}, updated_at: null }
      else if (name === 'save_student_homework_draft') response = { answers: body.p_answers ?? {}, updated_at: new Date().toISOString() }
      else if (name === 'save_material_draft') {
        if (delaySave) await new Promise((done) => setTimeout(done, 1200))
        if (body.p_client_version !== draft.version) response = { conflict: true, ...draft }
        else {
          draft = { answers: body.p_answers, self_check: body.p_self_check, version: draft.version + 1, updated_at: new Date().toISOString() }
          response = { success: true, ...draft }
        }
      } else if (name === 'submit_student_material') {
        submission ??= { ...draft, submitted_at: new Date().toISOString(), results: [
          { question_id: 'q1', status: 'incorrect', correct_answer: 'Music', explanation_zh: 'Music 是聽得到的音樂，silence 是沒有聲音的狀態。' },
          { question_id: 'q2', status: 'open_review', correct_answer: 'Sample sentence.' },
        ], next_requested: false }
        response = submission
      } else if (name === 'save_student_parent_feedback') { feedback++; savedFeedback = body; response = true }
      else if (name === 'request_next_after_student_submission') {
        if (temporarilyUnavailable) response = { requested: false }
        else if (quota) response = { requested: false, reason: 'MONTHLY_LIMIT', used: 4, limit: 4 }
        else { requests++; submission.next_requested = true; response = { requested: true } }
      } else if (name === 'record_material_learning_event') {
        assert.equal(typeof body.p_event_name, 'string')
        assert.ok(Object.keys(body).every((k) => k === 'p_event_name' || k === 'p_material_id' || k === 'p_stage_id'))
        assert.equal(body.p_material_id, 'synthetic-material')
        learningEvents.push(body.p_event_name)
        response = null
      } else if (name === 'line-completion-report') {
        response = { ok: true }
      } else if (name === 'child_material_reflections' || name === 'save_child_material_reflection') {
        response = null
      } else throw new Error(`Unexpected fixture RPC: ${name}`)
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response), headers: { 'access-control-allow-origin': '*' } })
    })
    const page = await context.newPage()
    const url = 'http://127.0.0.1:5178/.runtime/online-reader.html'
    await page.goto(url)
    const submit = page.getByRole('button', { name: '提交整份教材', exact: true })
    await submit.waitFor()
    await page.getByRole('button', { name: '下載學生教材', exact: true }).click()
    await page.getByRole('button', { name: '準備中…', exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: '準備中…', exact: true }).isDisabled(), true)
    await page.getByText('PDF 正在準備', { exact: false }).waitFor()
    const downloadEvent = page.waitForEvent('download')
    await page.getByRole('button', { name: '下載學生教材', exact: true }).click()
    const downloaded = await downloadEvent
    assert.match(downloaded.suggestedFilename(), /學生教材\.pdf$/)
    assert.equal(pdfRequests, 2)
    await page.waitForFunction(() => !document.querySelector('.paper-reader-container')?.inert)
    await page.getByRole('button', { name: '重試提交狀態', exact: true }).waitFor()
    assert.equal(await submit.isDisabled(), true)
    assert.equal(await page.getByRole('textbox', { name: 'Write a sentence.', exact: true }).getAttribute('readonly'), '')
    failSubmissionRead = false
    await page.getByRole('button', { name: '重試提交狀態', exact: true }).click()
    await page.waitForFunction(() => !document.querySelector('.paper-reader-container')?.inert)
    await page.getByRole('button', { name: '重試進度', exact: true }).click()
    await page.getByText('今天先讀 10 分鐘', { exact: false }).waitFor()
    await page.evaluate(() => window.__readerNavigate('/materials/synthetic-material'))
    // Reader download must obtain a fresh URL rather than opening the stale prop.
    const readerDownload = page.waitForEvent('download')
    await page.getByRole('button', { name: '⬇ 下載學生教材', exact: true }).click()
    await readerDownload
    assert.equal(pdfRequests, 3)
    await mkdir(resolve('.runtime/layout-review/after'), { recursive: true })
    await page.screenshot({ path: resolve(`.runtime/layout-review/after/${device}-reader-top.png`) })
    await page.locator('#q-card-q3').scrollIntoViewIfNeeded()
    await page.screenshot({ path: resolve(`.runtime/layout-review/after/${device}-reader-practice.png`) })
    await page.evaluate(() => window.scrollBy({top:-32,behavior:'instant'}))
    const pause = page.getByRole('button', {name:'儲存並離開'})
    await pause.waitFor()
    await page.waitForFunction(() => {
      const button = document.querySelector('.reader-pause button')
      const box = button.getBoundingClientRect()
      return button.contains(document.elementFromPoint(box.x + box.width/2,box.y + box.height/2))
    })
    if (device !== 'desktop') {
      await page.waitForFunction(() => {
        const bar = document.querySelector('.reader-pause').getBoundingClientRect()
        const menu = document.querySelector('.mobile-menu-toggle').getBoundingClientRect()
        const header = document.querySelector('.parent-header').getBoundingClientRect()
        return bar.right <= menu.left && bar.bottom <= header.bottom && menu.top >= 0
      }, null, {timeout:3000})
    }
    await page.screenshot({path:resolve(`.runtime/layout-review/after/${device}-pause.png`)})
    await page.evaluate(() => window.scrollBy({top:32,behavior:'instant'}))
    await pause.waitFor({state:'hidden'})
    await page.getByRole('button', { name: '朗讀整篇文章', exact: true }).click()
    await page.getByRole('button', { name: '停止朗讀整篇文章', exact: true }).waitFor()
    await page.getByRole('button', { name: '聆聽 sound 發音', exact: true }).click()
    assert.equal(await page.getByRole('button', { name: '朗讀整篇文章', exact: true }).count(), 1, 'switching sections resets prior speaking state')
    await page.getByRole('button', { name: '停止 sound 發音', exact: true }).click()
    await page.getByRole('textbox', { name: 'Complete a table.', exact: false }).fill('Structured observation')
    await page.getByRole('textbox', { name: 'Explain a new format.', exact: true }).fill('Fallback observation')
    await page.getByText('Compare these observations', { exact: true }).waitFor()
    if (device === 'phone') assert.equal(await page.locator('.paper-reader-toolbar').evaluate((element) => getComputedStyle(element).position), 'static')
    assert.equal(await page.getByText('正解：').count(), 0)
    delaySave = true
    const nextTop = () => page.locator('#q-card-q2').evaluate(el => el.getBoundingClientRect().top - document.querySelector('#q-card-q1').getBoundingClientRect().top)
    const beforeChoice = await nextTop()
    await page.getByRole('button', { name: 'B Silence' }).click()
    const afterChoice = await nextTop()
    assert.ok(Math.abs(afterChoice - beforeChoice) < 2, `selection shifted the next item from ${beforeChoice} to ${afterChoice}`)
    await page.getByRole('textbox', { name: 'Write a sentence.', exact: true }).fill('My saved sentence.')
    assert.equal(await submit.isDisabled(), true, 'cannot submit while saving')
    assert.equal(await page.evaluate(() => window.dispatchEvent(new Event('paper-english:before-navigate', { cancelable: true }))), false, 'pending saves block internal navigation')
    await page.locator('.paper-navigation-notice').waitFor({ state: 'visible' })
    await page.screenshot({ path: resolve(`.runtime/layout-review/after/${device}-navigation-save-notice.png`) })
    await page.waitForFunction(() => document.querySelector('.paper-save-status')?.classList.contains('status-saved'))
    delaySave = false
    assert.equal(draft.answers.q2, 'My saved sentence.', 'in-flight edits persist')
    assert.equal(draft.answers.q1, 'B', 'immediate selection saves the new answer')
    // A second tab writes the same server draft; the first must resolve conflict.
    const tab = await context.newPage(); await tab.goto(url)
    await tab.waitForFunction(() => !document.querySelector('.paper-reader-container')?.inert)
    await tab.getByRole('textbox', { name: 'Write a sentence.', exact: true }).fill('Other tab sentence.')
    await tab.locator('#q-card-q3').scrollIntoViewIfNeeded()
    await tab.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await tab.evaluate(() => window.scrollBy({top:-32,behavior:'instant'}))
    await tab.route('**/dashboard', route => route.fulfill({contentType:'text/html',body:'Dashboard'}))
    tab.once('dialog', dialog => dialog.accept())
    await tab.getByRole('button', {name:'儲存並離開'}).click({timeout:5000})
    await tab.waitForURL('**/dashboard')
    assert.equal(draft.answers.q2, 'Other tab sentence.', 'pause flushes last edit before leaving')
    await tab.goto(url)
    await tab.waitForFunction(() => !document.querySelector('.paper-reader-container')?.inert)
    assert.equal(await tab.getByRole('textbox', {name:'Write a sentence.',exact:true}).inputValue(), 'Other tab sentence.')
    await page.getByRole('textbox', { name: 'Write a sentence.', exact: true }).fill('Local conflicting sentence.')
    await page.getByRole('button', { name: '載入最新伺服器版本' }).click()
    assert.equal(await page.getByRole('textbox', { name: 'Write a sentence.', exact: true }).inputValue(), 'Other tab sentence.')
    await context.setOffline(true)
    await page.getByRole('textbox', { name: 'Write a sentence.', exact: true }).fill('Offline pending sentence.')
    await page.getByText('儲存失敗', { exact: true }).waitFor()
    await page.evaluate(() => new Promise((done, reject) => {
      let events = 0
      const timeout = setTimeout(() => reject(new Error('history restoration timed out')), 5000)
      const listen = () => { if (++events === 2) { removeEventListener('popstate', listen); clearTimeout(timeout); done() } }
      addEventListener('popstate', listen)
      history.back()
    }))
    assert.equal(new URL(page.url()).pathname, '/materials/synthetic-material')
    assert.equal(await page.getByRole('textbox', { name: 'Write a sentence.', exact: true }).inputValue(), 'Offline pending sentence.')
    await context.setOffline(false)
    await page.waitForFunction(() => document.querySelector('.paper-save-status')?.classList.contains('status-saved'))
    await page.evaluate(() => window.__readerNavigate('/dashboard'))
    await page.getByRole('heading', { name: 'Synthetic dashboard' }).waitFor()
    await page.goBack()
    await page.waitForFunction(() => !document.querySelector('.paper-reader-container')?.inert)
    await context.setOffline(true)
    await page.getByRole('textbox', { name: 'Write a sentence.', exact: true }).fill('Forward pending sentence.')
    await page.getByText('儲存失敗', { exact: true }).waitFor()
    await page.evaluate(() => new Promise((done, reject) => {
      let events = 0
      const timeout = setTimeout(() => reject(new Error('forward restoration timed out')), 5000)
      const listen = () => { if (++events === 2) { removeEventListener('popstate', listen); clearTimeout(timeout); done() } }
      addEventListener('popstate', listen)
      history.forward()
    }))
    assert.equal(new URL(page.url()).pathname, '/materials/synthetic-material')
    assert.equal(await page.getByRole('textbox', { name: 'Write a sentence.', exact: true }).inputValue(), 'Forward pending sentence.')
    await context.setOffline(false)
    await page.waitForFunction(() => document.querySelector('.paper-save-status')?.classList.contains('status-saved'))
    await submit.click()
    const confirmationMessage = await page.getByRole('dialog', { name: '提交前確認' }).innerText()
    await page.getByRole('button',{name:'確認提交',exact:true}).click()
    assert.match(confirmationMessage, /已作答：4 題/, 'confirmation includes the structured table response')
    assert.match(confirmationMessage, /未作答：0 題/)
    await page.locator('#q-card-q1 .option-correct').getByText('✓ 正解', { exact: true }).waitFor()
    assert.equal(await page.locator('#q-card-q2 textarea').inputValue(),'Forward pending sentence.')
    const wrong = page.locator('#q-card-q1')
    const writing = page.locator('#q-card-q2')
    await wrong.getByText(/Music 是聽得到/).waitFor()
    await writing.locator('.review-pending').waitFor()
    assert.equal(reviewReads, 1)
    assert.equal(await writing.getByText('Sample sentence.', {exact:true}).isVisible(), false)
    await wrong.screenshot({path:resolve(`.runtime/online-materials/${device}-inline-wrong.png`)})
    assert.equal(await page.locator('.paper-results-list').count(), 0, 'review stays beside the original answer')
    await page.getByText('正在整理這次的學習建議，可以稍後回來看。').waitFor()
    await writing.getByText('請孩子指出文中的聲音線索。').waitFor()
    assert.equal(await wrong.locator('.item-guidance,.review-pending').count(),0)
    const check = writing.getByRole('button',{name:'想再練一次'})
    if (viewport.width < 1000) await check.tap()
    else await check.press('Enter')
    await writing.getByText(/口頭再答一次/).waitFor()
    await writing.locator('.paper-comparison-reference summary').click()
    await writing.getByText('Sample sentence.', {exact:true}).waitFor()
    await writing.screenshot({path:resolve(`.runtime/online-materials/${device}-inline-writing.png`)})
    await writing.getByRole('button',{name:'我懂了'}).click()
    await writing.getByText(/掌握了這個線索/).waitFor()
    assert.equal(await page.locator('.submission-review').evaluate(el => el.scrollWidth <= el.clientWidth), true)
    const card = page.locator('.submission-review')
    await card.locator('summary').click()
    await card.getByText(/給孩子一點時間/).waitFor()
    await card.screenshot({path:resolve(`.runtime/online-materials/${device}-parent-review.png`)})
    await card.getByRole('button',{name:'回到第 2 題'}).click()
    await page.waitForFunction(() => document.activeElement?.id === 'q-card-q2')
    assert.equal(await page.getByRole('textbox', { name: 'Write a sentence.', exact: true }).getAttribute('readonly'), '')
    assert.equal(submission.answers['q3-cell'], 'Structured observation')
    assert.equal(submission.answers.q4, 'Fallback observation')
    assert.equal(await page.locator('.tts-button').first().isEnabled(), true)
    temporarilyUnavailable = true
    await page.getByRole('button', { name: '申請下一份教材', exact: true }).click()
    await page.getByText('目前無法申請下一份，請稍後再試。', { exact:true }).waitFor()
    assert.equal(await page.getByRole('button', { name: '申請下一份教材', exact: true }).isEnabled(), true)
    temporarilyUnavailable = false
    quota = true
    await page.getByRole('button', { name: '申請下一份教材', exact: true }).click()
    await page.getByText('本服務月已使用', { exact: false }).waitFor()
    assert.equal(await page.getByRole('button', { name: '申請下一份教材', exact: true }).count(), 0, 'quota state does not offer a futile request')
    quota = false
    await page.goto(url)
    assert.equal(await page.getByRole('button', { name: '申請下一份教材', exact: true }).isEnabled(), true)
    await page.getByRole('button', { name: '申請下一份教材', exact: true }).click()
    await page.getByText('已收到下一份教材申請', { exact: true }).waitFor()
    await page.goto(url)
    await page.getByText('已收到下一份教材申請', { exact: true }).waitFor()
    await page.getByText('已交卷 ✓ · 已申請下一份', { exact: true }).waitFor()
    assert.equal(requests, 1)
    assert.equal(feedback, 0, 'skip does not fabricate feedback')
    assert.equal(await page.evaluate(() => window.dispatchEvent(new Event('paper-english:before-navigate', { cancelable: true }))), true, 'saved submission permits navigation')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no horizontal overflow')
    await mkdir(resolve('.runtime/online-materials'), { recursive: true })
    await page.screenshot({ path: resolve(`.runtime/online-materials/${device}.png`), fullPage: true })
    submission.next_request_status = 'failed'
    await page.goto(url)
    await page.getByText('下一份教材未完成，請聯絡我們協助恢復；已提交的作答仍會保留。', { exact: true }).waitFor()
    submission.next_request_status = null
    submission.next_requested = false
    await page.goto(url)
    await page.getByRole('button', { name: '有其他事情想讓我們知道嗎？＋ 補充孩子近況', exact: true }).click()
    await page.getByRole('button', { name: '儲存補充', exact: true }).waitFor()
    await page.getByRole('button', { name: '跳到教材章節' }).waitFor({ state: 'hidden' })
    // Reveal animates after the form mounts; wait for visibility rather than
    // sampling the first animation frame synchronously.
    await page.getByRole('textbox', { name: '想補充的孩子近況（選填）', exact: true }).waitFor({ state: 'visible' })
    await page.getByRole('textbox', { name: '想補充的孩子近況（選填）', exact: true }).fill('Updated observation')
    await page.getByRole('button', { name: '儲存補充', exact: true }).click()
    await page.getByRole('button', { name: '✓ 已補充孩子近況 · 修改', exact: true }).waitFor()
    await page.getByRole('button', { name: '申請下一份教材', exact: true }).waitFor()
    assert.equal(requests, 1, 'saving optional feedback never requests next')
    assert.ok(learningEvents.includes('material_opened'))
    assert.ok(learningEvents.includes('answer_started'))
    assert.ok(learningEvents.includes('student_downloaded'))
    assert.ok(!learningEvents.includes('material_submitted'), 'authoritative events are not sent by browser')
    assert.equal(feedback, 1)
    assert.equal(savedFeedback.p_mistakes_text, 'Preserved mistakes')
    assert.equal(savedFeedback.p_child_comments, 'Preserved child voice')
    assert.equal(savedFeedback.p_parent_comments, 'Updated observation')
    assert.equal(savedFeedback.p_completion_rate, 100, 'auto-computes completion from online answers')
    await page.getByRole('button', { name: '✓ 已補充孩子近況 · 修改', exact: true }).click()
    await page.getByRole('textbox', { name: '想補充的孩子近況（選填）', exact: true }).waitFor({ state: 'visible' })
    await page.getByRole('button', { name: '收起近況補充', exact: true }).click()
    const wish = page.getByRole('region', { name: '孩子學習感受與下次想讀' })
    await wish.getByRole('button', { name: '有點難' }).click()
    await wish.getByRole('button', { name: '換個主題' }).click()
    await wish.getByText('✓ 已記下', { exact: true }).waitFor({ state: 'visible' })
    assert.equal(feedback, 1, 'child reflection saves independently without duplicating parent feedback')
    assert.equal(requests, 1)
    await page.locator('#q-card-q1').scrollIntoViewIfNeeded()
    await page.getByRole('button', { name: '跳到教材章節' }).waitFor({ state: 'visible' })
    await page.getByRole('button', { name: '跳到教材章節' }).click()
    await page.locator('.chapter-sheet').getByRole('button',{name:/閱讀/}).click()
    await page.waitForFunction(() => document.activeElement?.id === 'chapter-reading')
    await page.screenshot({ path: resolve(`.runtime/online-materials/${device}-quick-chapters.png`) })
    submission.can_request_next = false
    reviewEnabled = false
    await page.goto(url)
    const blueprint = page.locator('.week2-blueprint-card')
    await blueprint.getByText('從這次作答看起').waitFor()
    assert.equal(await blueprint.locator('a').getAttribute('href'),'/billing?childId=synthetic-child')
    await blueprint.screenshot({path:resolve(`.runtime/online-materials/${device}-week2-hook.png`)})
    await wrong.getByText(/Music 是聽得到/).waitFor()
    assert.equal(await page.locator('.item-guidance,.review-pending,.submission-review').count(),0)
    assert.equal(requests,1)
    let reads = 0
    await page.route('**/functions/v1/study-desk', async route => {
      assert.equal(route.request().headers()['x-study-desk-token'],'synthetic-token')
      assert.deepEqual(route.request().postDataJSON(), { action:'review', materialId:'synthetic-material' })
      if (++reads === 1) return route.fulfill({status:503,json:{error:'temporarily_unavailable'}})
      return route.fulfill({json:{text:'這次線上作答 2 題，答對 1 題，未評分 1 題。先用自己的話說一遍想法，再看原本的回答。想補哪個細節？',source:'assisted',focus:'說出想法',questionId:'q2'}})
    })
    await page.goto('http://127.0.0.1:5178/.runtime/online-reader.html?child')
    await card.getByText('自己試試').waitFor({timeout:10000})
    assert.equal(reads,2)
    const activate = async el => viewport.width < 1000 ? el.tap() : el.press('Enter')
    await activate(card.locator('summary'))
    await card.getByText(/圈起卡住的字/).waitFor()
    assert.equal(await card.evaluate(el => el.scrollWidth <= el.clientWidth),true)
    await card.screenshot({path:resolve(`.runtime/online-materials/${device}-child-review.png`)})
    await activate(card.getByRole('button',{name:'回到第 2 題'}))
    assert.equal(await page.evaluate(()=>window.__jump),'q2')
    await page.goto('http://127.0.0.1:5178/.runtime/online-reader.html?cited')
    await page.locator('.review-comparison').waitFor()
    assert.deepEqual(await page.locator('.review-comparison dd').allTextContents(), ['At the library.', 'At the park.'])
    await page.locator('.week2-plan').getByText(/換成公車路線/).waitFor()
    await page.locator('.review-finding blockquote').filter({hasText:/train passes/}).waitFor()
    assert.equal(await page.getByText(/容易把「經過的地方」/).count(),0)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.locator('.paper-completion').screenshot({path:resolve(`.runtime/online-materials/${device}-cited.png`)})
    await page.goto('http://127.0.0.1:5178/.runtime/online-reader.html?guide')
    await page.locator('.guide-path').waitFor()
    await activate(page.getByText('怎麼拿到下一份？'))
    await page.getByText(/每服務月最多/).waitFor()
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.evaluate(()=>window.scrollTo(0,0))
    await page.locator('.parent-guide-page').screenshot({path:resolve(`.runtime/online-materials/${device}-guide.png`)})
    await activate(page.locator('.guide-contact summary'))
    await page.locator('.product-feedback-section textarea').waitFor()
    evidence.push({ device, viewport, result: 'PASS', actualDevice: false })
    await context.close()
  }
  console.log(JSON.stringify({ fixture: 'synthetic mocked RPC UI; SQL verified separately', evidence }, null, 2))
} finally { await browser.close(); await server.close() }
