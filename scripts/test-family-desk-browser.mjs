// Isolated UI exercise. All families, materials and RPC responses are synthetic.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'

const root = resolve('apps/web')
const { createServer } = await import(pathToFileURL(createRequire(resolve(root, 'package.json')).resolve('vite')))
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:54321'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'synthetic-family'
// Run again with --webkit to exercise touch focus and native dialog behavior.
const engine = process.argv.includes('--webkit') ? webkit : chromium
const output = resolve(engine === webkit ? '.runtime/webkit-desk' : '.runtime/family-desk')
await mkdir(output, { recursive: true })
await mkdir(root + '/.runtime', { recursive: true })
await writeFile(root + '/.runtime/family.html', (await readFile(root + '/index.html', 'utf8')).replace('/src/main.tsx', '/.runtime/family.tsx'))
await writeFile(root + '/.runtime/family.tsx', `
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import '../src/App.css'
import '../src/styles/beta-trust-ux.css'
import '../src/styles/landing-details.css'
import { LandingPage } from '../src/routes/LandingPage'
import { DashboardPage } from '../src/routes/DashboardPage'
import { ChildProfilePage } from '../src/routes/ChildProfilePage'
import { ChildMaterialsPage } from '../src/routes/ChildMaterialsPage'
import { AssessmentHubPage } from '../src/routes/AssessmentHubPage'
import { PaperReader } from '../src/components/materials/renderer/PaperReader'
import { AuthenticatedMaterialContent } from '../src/routes/AuthenticatedMaterialPage'
import { ParentNavigation } from '../src/components/layout/ParentNavigation'
import { AppShell } from '../src/components/layout/AppShell'
import { useRoute } from '../src/app/use-route'

const kids = ['小宇','小葵'].map((display_name,i) => ({
  display_name, id:'child-'+i, grade:7, textbook_version:'翰林', subscription:{status:'active'},
  profile:{preferences:{interests:['海洋','籃球']},school_progress:'Unit 3',weekly_minutes:60},
}))
const materials = kids.map((child,i) => ({
  child_name:child.display_name,child_id:child.id,id:'book-'+i,material_week:'2026-10-01',revision:1,week_number:3,
  student_pdf_path:'',parent_answer_pdf_path:'',created_at:'2026-10-01',release_at:'2026-10-01',
  generation_summary:{title:i?'The Last Train':'The Sound of the Sea',learningFocus:'從上下文找出線索'},
  answer_unlock_requires_submission:true,feedback:null,
}))
window.familyData = {children:kids,getMaterialsForChild:id=>materials.filter(m=>m.child_id===id),
  materialHasMore:{},releasedMaterialCounts:{},loadingMoreMaterials:{}}
const session = {user:{id:'synthetic',email:'synthetic@example.invalid'}}
history.replaceState(null,'',location.search==='?home'?'/':'/dashboard')

function Fixture() {
  const route = useRoute()
  if (location.pathname === '/') return <LandingPage/>
  if (route.name==='child-overview') return <ChildProfilePage session={session} childId={route.params.id}/>
  if (route.name==='child-materials') return <ChildMaterialsPage session={session} childId={route.params.id}/>
  if (route.name==='assessment') return <AssessmentHubPage session={session} initialChildren={kids} initialOverviews={Object.fromEntries(kids.map(k=>[k.id,{status:'not_started'}]))}/>
  if (route.name!=='authenticated-material') return <DashboardPage session={session}/>
  const material = materials.find(m=>m.id===route.params.materialId)
  const projection = {...material,material_id:material.id,title:material.generation_summary.title,student_lesson:{
    vocabulary:[{id:'v1',word:'sound',meaningZh:'聲音'}],
    reading:{title:'Under the waves',blocks:[{type:'paragraph',text:'Close your eyes and listen. Can you hear the ocean? Under the waves, a blue whale sings to its family. Its song can travel hundreds of miles across the sea.'}]},
    practice:[{id:'stage',titleZh:'閱讀理解',questions:[
      {id:'q1',prompt:'What can you hear under the waves?',options:['The song of a whale.','A train.','The sound of rain.']},
      {id:'q2',prompt:'Write a sentence.'},
      {id:'q3',prompt:'Compare the sounds.',responseLayout:{type:'table',headers:['Animal','Sound'],rows:[{label:'Whale',cells:[{responseUnitId:'whale'}]},{label:'Bird',cells:[{responseUnitId:'bird'}]}]}},
    ]}],selfCheckZh:['已閱讀'],
  }}
  return <AppShell header={<ParentNavigation onSignOut={()=>{window.signOutCount=(window.signOutCount??0)+1}}/>}>
    <div className="container scoped-material-page">{location.search==='?standalone-writer-test' ? <PaperReader projection={projection}/> :
      <AuthenticatedMaterialContent preview={location.search==='?view=preview'} state={{status:'ready',material,projection}} onRetry={()=>{}}/>}</div>
  </AppShell>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
`)

const server = await createServer({
  root, cacheDir: root + '/.runtime/family-cache',
  server: { hmr:false, port: 5199, host: '127.0.0.1', strictPort: true },
  plugins: [{ name: 'fixture-parent', enforce: 'pre', load(id) {
    if (id.endsWith('/hooks/use-parent-data.ts')) return 'export const useParentData = () => window.familyData'
  }}],
})
await server.listen()
const browser = await engine.launch()
const base = 'http://127.0.0.1:5199/.runtime/family.html'
try {
  for (const [width,height] of [[390,844],[320,680],[430,932],[768,1024],[820,1180],[1024,600],[1440,900]]) {
    for (const reducedMotion of ['no-preference','reduce']) {
      const recordVideo = process.argv.includes('--video') && width===390 && reducedMotion==='no-preference'
        ? { dir:output, size:{width,height} } : undefined
      const page = await browser.newPage({ recordVideo, viewport:{width,height}, isMobile:width<600, hasTouch:width<900, reducedMotion })
      page.setDefaultTimeout(8000)
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      let holdSave = false, releaseSave
      let submission = null, loginSent = false
      let draft = { answers:{}, self_check:[], version:0, updated_at:null }
      await page.route('**/*', async route => {
        const url = new URL(route.request().url())
        if (url.origin === 'http://127.0.0.1:5199') return route.continue()
        if (url.origin !== process.env.VITE_SUPABASE_URL) return route.abort()
        const name = url.pathname.split('/').at(-1)
        const args = route.request().method() === 'POST' ? route.request().postDataJSON() : {}
        if (name === 'save_material_draft') {
          assert.equal(args.p_material_id, 'book-0')
          if (holdSave) await new Promise(resolve=>{ releaseSave=resolve })
          draft = { ...draft, answers:args.p_answers, self_check:args.p_self_check, version:draft.version+1, updated_at:new Date().toISOString() }
        }
        if (name === 'otp') {
          assert.equal(args.email,'synthetic@example.invalid')
          loginSent = true
        }
        if (name === 'submit_student_material') {
          assert.equal(args.p_material_id, 'book-0')
          assert.equal(submission,null)
          submission = {...draft,submitted_at:new Date().toISOString(),next_requested:false,results:[
            {question_id:'q1',status:'correct',correct_answer:'The song of a whale.'},
            {question_id:'q2',status:'open_review',correct_answer:'A whale sings.'},
            {question_id:'q3',status:'open_review',correct_answer:'song / chirp'},
          ]}
        }
        const submitted = submission && args.p_material_id==='book-0'
        const response = {
          otp:{}, submit_student_material:submission, get_student_material_submission:submitted ? submission : null,
          get_enrollment_state:[{status:'open',capacity:100,remaining:50,active_count:50}],
          get_child_assessment_overview:{childId:'00000000-0000-4000-8000-000000000001',status:'not_started',sessionId:null,itemsCompleted:0,targetItemCount:15,completedAt:null},
          get_material_draft:[draft], can_open_parent_answer:false,
          save_material_draft:{success:true,...draft},
          save_material_learning_navigation:{success:true,version:1,chapter_id:args.p_chapter_id,question_id:args.p_question_id},
          get_parent_material_evidence_summary:submitted ? {source:'student_submission',submittedAt:submission.submitted_at,objectiveCorrect:1,objectiveIncorrect:0,unanswered:0,openReview:2,adjustmentNotes:['從上下文找出線索。'],targets:[]} : {source:'none',objectiveCorrect:0,objectiveIncorrect:0,unanswered:0,openReview:0,adjustmentNotes:['從上下文找出線索。'],targets:[]},
        }[name] ?? null
        return route.fulfill({contentType:'application/json',body:JSON.stringify(response)})
      })
      const button = name => page.getByRole('button',{name,exact:true})
      async function capture(name) {
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(reducedMotion==='reduce'?60:400)
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),name+' overflow at '+width)
        if (reducedMotion === 'reduce' || width===390) await page.screenshot({path:resolve(output,width+'-'+name+'.jpg'),quality:94})
      }
      await page.goto(base+'?home')
      await page.locator('.hero-cta').waitFor()
      await capture('home')
      const frame = async (selector,name) => {
        await page.locator(selector).first().evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center'}))
        await capture(name)
      }
      if (width===390 && reducedMotion==='no-preference' && engine===chromium) {
        await page.evaluate(()=>window.scrollTo({top:220,behavior:'instant'}))
        await page.waitForTimeout(350)
        const drift = await page.locator('.landing-hero').evaluate(el=>getComputedStyle(el,'::before').translate)
        console.log('cover scroll transform',drift)
        assert.notEqual(drift,'none')
      }
      await frame('#edition','edition')
      await frame('.document-pair','samples')
      await page.evaluate(()=>window.scrollBy({top:-160,behavior:'instant'}))
      await capture('nav')
      await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
      if (width<=820) {
        await page.locator('.mobile-login').tap()
        await page.waitForFunction(()=>document.activeElement?.id==='login-email')
        await capture('login')
        await page.locator('#login-email').fill('synthetic@example.invalid')
        await button('寄送登入連結').tap()
        await page.getByText(/登入連結已寄出/).waitFor()
        assert.ok(loginSent)
        await capture('sent')
        // The next page provides the synthetic signed-in session in place of an emailed link.
      }
      await page.goto(base)
      const open = page.locator('.weekly-panel:visible .weekly-copy a[href^="/materials/"]').first()
      const share = page.getByRole('button',{name:'分享書桌連結給孩子'})
      await share.waitFor()
      await capture('desk')
      const box = await share.boundingBox()
      assert.ok(box.y >= 0 && box.y + box.height <= height, 'Share below viewport at '+width)
      await share.click({trial:true})
      assert.equal(await page.locator('.weekly-panel:visible .button-primary').first().textContent(),'分享書桌連結給孩子')
      if (width<600) await button('孩子設定').tap()
      await button('小葵').click()
      await page.getByRole('heading',{name:'The Last Train'}).waitFor()
      assert.equal(await page.getByRole('heading',{name:'The Sound of the Sea'}).count(),0)
      assert.equal(await open.getAttribute('href'),'/materials/book-1?view=preview')
      if (width<600) {
        await button('小宇').tap()
        await button('收起設定').tap()
        await button('小葵').tap()
      }
      if (width<=820) {
        await page.locator('.family-dock').getByText('孩子').tap()
        assert.equal(await page.locator('.child-profile-heading h2').first().textContent(),'小葵')
        await capture('profile')
        await page.getByRole('link',{name:'查看 小葵 的所有教材 →'}).click()
        await page.locator('.material-history-item').waitFor()
        await capture('history')
        await page.locator('.family-dock').getByText('診斷').tap()
        await page.locator('.assessment-child-card').first().waitFor()
        await capture('assessment')
        await page.goBack()
        await page.goBack()
        await page.goBack()
        await page.getByRole('heading',{name:'The Last Train'}).waitFor()
      }
      await button('小宇').click()
      const preview=page.getByRole('link',{name:'家長預覽教材',exact:true}).first()
      await preview.click()
      await page.getByText('家長預覽模式').waitFor()
      await page.locator('#q-card-q2 textarea').fill('Try only')
      await page.locator('#chapter-selfcheck input').check()
      await capture('parent-preview')
      await page.getByRole('link',{name:'查看學習進度'}).click()
      await page.locator('.paper-reader-container:not([inert])').waitFor()
      assert.equal(await page.locator('#q-card-q2 textarea').isEditable(),false)
      assert.equal(await page.locator('#chapter-selfcheck input').isDisabled(),true)
      assert.deepEqual(draft.answers,{})
      assert.equal(draft.version,0)
      await page.goBack()
      await page.getByText('家長預覽模式').waitFor()
      assert.equal(await page.locator('#q-card-q2 textarea').inputValue(),'')
      await page.goBack()
      await preview.waitFor()
      // Retain the standalone PaperReader save/conflict/sign-out exercise outside the parent route.
      await page.evaluate(async()=>{const {navigate}=await import('/src/app/use-route.ts');navigate('/materials/book-0?standalone-writer-test')})
      await button('試試前兩題').waitFor()
      await capture('reader')
      const askSignOut = async () => {
        await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
        if (await button('開啟家長選單').isVisible()) await button('開啟家長選單').click()
        await button('登出').click()
        await button('確認登出').waitFor()
        assert.equal(await page.evaluate(()=>window.signOutCount??0),0)
      }
      await askSignOut()
      await capture('logout')
      await button('取消').click()
      await askSignOut()
      await page.keyboard.press('Escape')
      assert.equal(await button('確認登出').isVisible(),false)
      if (await button('關閉家長選單').isVisible()) await button('關閉家長選單').click()
      await frame('#chapter-vocabulary','words')
      await frame('#chapter-reading','reading')
      await button('試試前兩題').click()
      await button('看原文').waitFor()
      await page.waitForTimeout(650)
      await capture('practice')
      await button('跳到教材章節').click()
      await capture('chapters')
      await button('關閉').click()
      const offset = await page.evaluate(()=>scrollY)
      await button('看原文').click()
      const peek = page.getByRole('dialog',{name:'對照閱讀原文'})
      assert.match(await peek.innerText(),/blue whale/)
      const size = () => peek.locator('.reading-passage-body').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))
      const before = await size()
      await button('放大文字').click()
      assert.ok(await size()>before)
      await capture('peek')
      await button('回到原位').click()
      assert.ok(Math.abs(await page.evaluate(()=>scrollY)-offset)<2)
      assert.equal(await page.evaluate(()=>document.activeElement.textContent),'看原文')
      await page.locator('#q-card-q1 .option-card').last().click()
      await page.locator('#q-card-q1 .option-card').first().click()
      const gap = page.getByRole('button',{name:/找未填題/})
      await gap.click()
      await page.waitForFunction(()=>document.activeElement?.id==='q-card-q2')
      const answer = page.locator('#q-card-q2 textarea')
      await button('提交整份教材').click()
      await page.getByText(/還有 2 題尚未完成/).waitFor()
      assert.equal(submission,null)
      await answer.fill('A song.')
      await answer.fill('The whale sings.')
      await capture('write')
      assert.equal(await gap.isVisible(),false)
      await answer.blur()
      await gap.click()
      await page.waitForFunction(()=>document.activeElement?.id==='q-card-q3')
      await page.locator('#q-card-q3 textarea').first().fill('song')
      await page.locator('#q-card-q3 textarea').first().blur()
      await page.waitForFunction(()=>document.querySelector('.paper-save-status')?.textContent.includes('草稿已保存'))
      assert.equal(draft.answers.whale,'song')
      assert.equal(draft.answers.q2,'The whale sings.')
      assert.equal(draft.answers.q1,'A')
      const bird = page.locator('#q-card-q3 textarea').last()
      if(width===390) holdSave=true
      await bird.fill('chirp')
      await bird.blur()
      if (holdSave) {
        await askSignOut()
        await button('確認登出').click()
        await page.locator('.paper-navigation-notice').waitFor()
        assert.equal(await page.evaluate(()=>window.signOutCount??0),0)
        holdSave=false
        releaseSave?.()
      }
      await page.waitForFunction(()=>document.querySelector('.paper-save-status')?.textContent.includes('草稿已保存'))
      assert.equal(draft.answers.bird,'chirp')
      await frame('#q-card-q3','table')
      await page.locator('#chapter-selfcheck input').first().check()
      await frame('#chapter-selfcheck','check')
      await page.waitForFunction(()=>document.querySelector('.paper-save-status')?.textContent.includes('草稿已保存'))
      await frame('.completion-web-option','finish')
      await button('提交整份教材').click()
      await capture('confirm')
      await button('回去檢查').click()
      assert.equal(submission,null)
      await button('提交整份教材').click()
      await button('確認提交').click()
      await page.locator('[role="group"][aria-label="本次作答結果摘要"]').waitFor()
      await page.waitForTimeout(600)
      await capture('submitted')
      await frame('#q-card-q2','review')
      assert.equal(await answer.getAttribute('readonly'),'')
      await page.goBack()
      await page.getByRole('link',{name:'看結果與下一步'}).waitFor()
      await capture('returned')
      const record = page.locator('.weekly-panel:visible .child-outcome-card')
      await record.waitFor()
      await frame('.weekly-panel:visible .child-outcome-card','report')
      assert.deepEqual(await record.locator('dt').allTextContents(),['已計分客觀題答對','開放題（不計分）'])
      assert.deepEqual(await record.locator('dd').allTextContents(),['1 / 1','2 題'])
      assert.match(await record.innerText(), /不含未輸入的紙本答案/)
      await open.click()
      await page.locator('[role="group"][aria-label="本次作答結果摘要"]').waitFor()
      await frame('[role="group"][aria-label="本次作答結果摘要"]','reopen')
      await askSignOut()
      await button('確認登出').click()
      assert.equal(await page.evaluate(()=>window.signOutCount),1)
      assert.deepEqual(errors,[])
      console.log('PASS',width,reducedMotion,'start Y',Math.round(box.y))
      await page.close()
      if (recordVideo) await page.video().saveAs(resolve(output,'journey.webm'))
    }
  }
} finally {
  await browser.close()
  await server.close()
}
