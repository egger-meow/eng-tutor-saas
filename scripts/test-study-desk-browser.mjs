// Disposable Supabase only. Run Edge handlers in process with real Auth, PostgREST
// and Mailpit. Hold the external LINE transport until the browser has finished.
import { illustrationUrl, selectIllustration } from '../packages/illustrations/selector.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire, registerHooks } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'

const web = createRequire(resolve('apps/web/package.json'))
const { createServer } = await import(pathToFileURL(web.resolve('vite')).href)
const { createClient } = web('@supabase/supabase-js')
const dir = process.env.DESK_AUDIT_WORKDIR
const status = execFileSync('supabase', ['status', '-o', 'env', ...(dir ? ['--workdir', dir] : [])],
  { encoding: 'utf8', stdio: ['ignore','pipe','ignore'] })
const local = Object.fromEntries([...status.matchAll(/^(\w+)="([^"]*)"/gm)].map(([,k,v]) => [k,v]))
const api = local.API_URL
assert.match(api, /^http:\/\/127\.0\.0\.1:(55321|58321|59321)$/)
const mail = api.replace(/21$/, '24')
const site = 'http://127.0.0.1:5196'
const env = { SUPABASE_URL: api, SUPABASE_SERVICE_ROLE_KEY: local.SERVICE_ROLE_KEY,
  PUBLIC_SITE_URL: site, LINE_MSG_CHANNEL_ACCESS_TOKEN: 'synthetic' }
const pushes = [], background = []
const gate = Promise.withResolvers()
const nativeFetch = globalThis.fetch
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://api.line.me/v2/bot/message/push') {
    pushes.push({ body: JSON.parse(options.body), headers: new Headers(options.headers) })
    await gate.promise
    return Response.json({})
  }
  assert.ok([api, mail].includes(new URL(url.url ?? url).origin), 'blocked nonlocal network access')
  return nativeFetch(url, options)
}
const handlers = {}
let loading
globalThis.Deno = { env: { get: key => env[key] }, serve: fn => { handlers[loading] = fn } }
globalThis.EdgeRuntime = { waitUntil: promise => background.push(promise) }
const hooks = registerHooks({
  resolve(id, context, next) {
    if (id.startsWith('npm:@supabase/supabase-js@')) return next(pathToFileURL(web.resolve('@supabase/supabase-js')).href, context)
    if (id.endsWith('/edge-runtime.d.ts')) return next('data:text/javascript,export{}', context)
    return next(id, context)
  },
})
for (loading of ['start-landing-onboarding','study-desk-link','study-desk']) {
  await import('../supabase/functions/' + loading + '/index.ts')
}
hooks.deregister()
async function call(name, body, headers = {}, expected = 200) {
  const response = await handlers[name](new Request(api + '/functions/v1/' + name, {
    method: 'POST', headers: { 'content-type':'application/json', ...headers }, body: JSON.stringify(body),
  }))
  const result = await response.json()
  assert.equal(response.status, expected, name + ' ' + (body.action ?? '') + ' ' + (result.error ?? ''))
  return result
}
async function data(query) {
  const result = await query
  if (result.error) throw Error(result.error.message)
  return result.data
}
const auth = { persistSession:false, autoRefreshToken:false }
const admin = createClient(api, local.SERVICE_ROLE_KEY, { auth })
const email = crypto.randomUUID() + '@example.com'
const accepted = await call('start-landing-onboarding', {
  email, draft:{ displayName:'小紙', grade:7, gradeStage:'grade_7', baselineLevel:'on-level', weeklyMinutes:60 },
  termsVersion:'2026-08-01', privacyVersion:'2026-08-01', anonymousId:crypto.randomUUID(),
  redirectOrigin:'http://127.0.0.1:5173',
})
assert.equal(accepted.status,'accepted')
assert.ok(accepted.progressToken)
let message
for (let i=0; i<50 && !message; i++) {
  const inbox = await (await fetch(mail + '/api/v1/messages')).json()
  message = inbox.messages.find(m => m.To.some(to => to.Address === email))
  if (!message) await delay(200)
}
assert.ok(message,'Magic link arrived in Mailpit')
const letter = await (await fetch(mail + '/api/v1/message/' + message.ID)).json()
const link = letter.HTML.match(/href="([^"]+\/auth\/v1\/verify[^"]+)"/)?.[1].replaceAll('&amp;', '&')
assert.ok(link,'Verification link present')
const redirect = await fetch(link, {redirect:'manual'})
const landing = new URL(redirect.headers.get('location'))
const jwt = new URLSearchParams(landing.hash.slice(1)).get('access_token')
assert.ok(jwt,'Email link produced a valid session')
const { user } = await data(admin.auth.getUser(jwt))
assert.equal(user.email,email)
console.log('PASS onboarding, Mailpit delivery and authenticated email session')
const parent = createClient(api, local.ANON_KEY, { auth, global:{headers:{Authorization:'Bearer ' + jwt}} })
const handoff = landing.searchParams.get('onboarding')
assert.ok(handoff,'Onboarding handoff preserved')
await data(parent.rpc('finalize_pending_onboarding',{p_token:handoff}))
const child = await data(parent.from('children').select('id,display_name').eq('parent_id',user.id).single())
assert.equal(child.display_name,'小紙')
const profile = await data(parent.from('child_profiles').select('weekly_minutes,baseline_level').eq('child_id',child.id).single())
assert.deepEqual(profile,{weekly_minutes:60,baseline_level:'on-level'})
const sibling = await data(admin.from('children').insert({parent_id:user.id,display_name:'合成弟弟',grade:7,grade_stage:'grade_7'}).select('id').single())
const recipient = 'U' + crypto.randomUUID().replaceAll('-','')
await data(admin.from('parent_line_bindings').insert({parent_id:user.id,line_user_id:recipient,is_friend:true}))
// The DB requires exact 24/48-hour offsets even across millisecond boundaries.
const referenceTime = Date.now()
const ago = hours => new Date(referenceTime-hours*3600000).toISOString()
let expectedArt
async function packet(child_id) {
  const id = crypto.randomUUID()
  const material_week = ago(240).slice(0,10)
  const canonical_source = {
    metadata:{weekNumber:2,title:'Desk practice'},
    studentLesson:{
      reading:{title:'Read',blocks:[{type:'paragraph',text:'We hear music.'}]},
      practice:[{id:'stage',titleZh:'練習',questions:[
        {id:'q1',prompt:'Choose a sound.',options:['Music','Silence']},
        {id:'q2',prompt:'Fill table.',responseLayout:{type:'table',headers:['Sound','Where','When'],
          rows:[{label:'Music',cells:[{responseUnitId:'where',placeholder:'Where'},{responseUnitId:'when',placeholder:'When'}]}]}},
      ]}],
      homework:{questions:[{id:'hw1',prompt:'Which word means no sound?',options:['Music','Silence']}]},
    },
    answers:[{questionId:'hw1',answer:'B',explanationZh:'題目問的是沒有聲音。Music 是音樂，Silence 才是安靜無聲。'},{questionId:'q1',answer:'A',explanationZh:'Music is a sound.'},{questionId:'q2',answer:'At home after class.',explanationZh:'找出時間和地點。'}],
  }
  const generation_summary = {}
  if (child_id === child.id) {
    Object.assign(canonical_source.metadata, { jobId:id, schemaVersion:'2.8.0', rendererVersion:'1.7.0' })
    Object.assign(canonical_source.studentLesson.reading, { title:'After Piano Practice', contextZh:'鋼琴練習後。' })
    generation_summary.illustration = selectIllustration(canonical_source)
    expectedArt = illustrationUrl(generation_summary.illustration)
    assert.ok(expectedArt)
  }
  await data(admin.from('materials').insert({id,child_id,material_week,revision:1,rule_version:'1.0.0', generation_summary,
    input_snapshot:{},student_pdf_path:id+'-student.pdf',parent_answer_pdf_path:id+'-parent.pdf',canonical_source}))
  await data(admin.from('generation_jobs').insert({child_id,material_id:id,material_week,rule_version:'1.0.0',
    scheduled_for:ago(264),feedback_cutoff_at:ago(241),generation_due_at:ago(217),idempotency_key:id,
    status:'completed',completed_at:ago(194),release_at:ago(193)}))
  return id
}
const materialId = await packet(child.id)
const other = await packet(sibling.id)
const manage = (action,expected) => call('study-desk-link',{action,childId:child.id},{authorization:'Bearer '+jwt},expected)
const tokenOf = result => new URL(result.url).searchParams.get('t')
const initial = await manage('create')
const token = tokenOf(initial)
assert.equal((await manage('status')).url,undefined)
const desk = (body,expected,secret=token) => call('study-desk',body,{'x-study-desk-token':secret},expected)
const overview = async () => {
  const {materials} = await desk({action:'overview'})
  assert.deepEqual(materials.map(m=>m.material_id),[materialId])
  assert.equal(materials[0].total_question_count,2)
  return materials[0]
}
assert.equal((await overview()).draft_answered_count,0)
await desk({action:'save-draft',materialId:other,answers:{q1:'B'},clientVersion:0},404)
const { tsImport } = await import('tsx/esm/api')
const { runOne } = await tsImport('../packages/worker/src/reviewer/live.ts', import.meta.url)
const rpc = (name, args) => data(admin.rpc(name, args))
const config = { provider:'openai', key:'fake', model:'synthetic', daily:1000000,inputRate:1,outputRate:5 }
const stack = {55321:'saas',58321:'desk-audit',59321:'billing-ci'}[new URL(api).port]
execFileSync('docker',['exec','supabase_db_eng-tutor-'+stack,'psql','-U','postgres','-d','postgres',
  '-v','ON_ERROR_STOP=1','-c','update private_generation.reviewer_dispatch set enabled=true'])
assert.equal(await rpc('claim_submission_review', {}), null)
const paper = await data(parent.rpc('submit_student_material',{p_material_id:other,p_client_version:0,
  p_require_all_answered:false,p_flagged_question_ids:[]}))
assert.equal(paper.submitted_via,'parent')
assert.deepEqual(paper.results.map(r=>r.status),['unanswered','unanswered'])
assert.equal(await runOne(rpc,config,async () => assert.fail('blank submission charged')),'completed')
assert.equal((await data(parent.rpc('read_submission_review',{p_material_id:other}))).source,'local')
assert.deepEqual(await desk({action:'review',materialId:other}),{pending:false})
console.log('PASS child isolation and parent paper submission')
process.env.VITE_SUPABASE_URL = api
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = local.ANON_KEY
const server = await createServer({root:resolve('apps/web'),server:{host:'127.0.0.1',port:5196,strictPort:true}})
await server.listen()
const browser = await chromium.launch()
const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', e=>errors.push(e.message))
await page.route('**/*',async route=>{
  const req = route.request()
  const url = new URL(req.url())
  if (url.origin===site) return route.continue()
  if (url.origin!==api || url.pathname!=='/functions/v1/study-desk') return route.abort()
  const invoke = () => handlers['study-desk'](new Request(url,{method:req.method(),headers:req.headers(),body:req.postData()}))
  async function invokeConcurrent() {
    if (req.method()!=='POST' || req.postDataJSON().action!=='submit') return invoke()
    const [first,second] = await Promise.all([invoke(),invoke()])
    assert.equal(second.status,200)
    assert.deepEqual(await first.clone().json(),await second.json())
    return first
  }
  const response = await invokeConcurrent()
  await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()})
})
try {
  await page.goto(initial.url)
  await page.getByText('開始新的故事').waitFor()
  assert.equal(new URL(page.url()).search,'')
  await page.getByText('開始新的故事').click()
  assert.equal(new URL(page.url()).search,'')
  const art = page.locator('img.reading-illustration')
  await art.scrollIntoViewIfNeeded()
  assert.equal(await art.getAttribute('src'), expectedArt)
  await page.waitForFunction(()=>document.querySelector('img.reading-illustration')?.naturalWidth > 0)
  await page.getByRole('button',{name:'B Silence'}).click()
  const fields = page.locator('#q-card-q2').getByRole('textbox')
  const save = async (index,value) => {
    // A restored draft can already be visible while submission checks keep the
    // reader inert. Wait for the same interaction boundary as a real learner.
    await page.locator('.paper-reader-container[aria-busy="false"]:not([inert])').waitFor()
    const field = fields.nth(index)
    await field.click()
    assert.ok(await field.evaluate(el=>el===document.activeElement),'Draft field did not receive focus')
    const saved = page.waitForResponse(r=>r.request().method()==='POST' &&
      r.request().postDataJSON().action==='save-draft' && Object.values(r.request().postDataJSON().answers).includes(value))
    await field.fill(value)
    assert.equal(await field.inputValue(),value)
    assert.equal((await saved).status(),200)
  }
  await save(0,'At home')
  assert.ok(Date.parse((await overview()).release_at) <= referenceTime - 7*86400000)
  assert.doesNotMatch(JSON.stringify(await desk({action:'material',materialId})),/explanation_zh|題目問的是沒有聲音。Music 是音樂，Silence 才是安靜無聲。/)
  // Simulate a saved, incomplete attempt from over a week ago in the disposable stack.
  execFileSync('docker',['exec','supabase_db_eng-tutor-'+stack,'psql','-U','postgres','-d','postgres',
    '-v','ON_ERROR_STOP=1','-c',`update public.student_material_drafts
      set created_at=now()-interval '8 days', updated_at=now()-interval '8 days'
      where material_id='${materialId}'`])
  const outdated = await overview()
  assert.ok(Date.parse(outdated.draft_updated_at) <= referenceTime - 7*86400000)
  assert.equal(outdated.draft_answered_count,1)
  assert.deepEqual((await desk({action:'submit',materialId},400)).missingQuestionIds,['q2'])
  await page.reload()
  await fields.first().waitFor()
  await page.waitForFunction(()=>[...document.querySelectorAll('#q-card-q2 textarea,#q-card-q2 input')].some(el=>el.value==='At home'))
  assert.equal(await fields.first().inputValue(),'At home')
  await save(1,'After class')
  assert.equal((await overview()).draft_answered_count,2)
  const persisted = (await desk({action:'material',materialId})).draft.answers
  for (const value of ['At home','After class']) assert.ok(Object.values(persisted).includes(value))
  assert.equal(await rpc('claim_submission_review', {}), null)
  await page.getByRole('button',{name:'送出主課作答'}).click()
  await page.locator('.button-hold-submit').click({delay:1500})
  await page.getByText(/本次作答已鎖定/).waitFor()
  await page.locator('#q-card-q1 .option-correct').waitFor()
  assert.equal(await art.getAttribute('src'), expectedArt)
  console.log('PASS isolated illustration projection, reload and locked submission')
  const retry = await desk({action:'submit',materialId})
  assert.equal(retry.submission.results.length,2)
  assert.equal(retry.submission.results[0].status,'incorrect')
  assert.equal(retry.submission.results[0].explanation_zh,'Music is a sound.')
  assert.doesNotMatch(JSON.stringify(retry),/題目問的是沒有聲音。Music 是音樂，Silence 才是安靜無聲。/)
  let calls = 0
  const mockModel = async (_, init) => {
    calls++
    const input = JSON.parse(JSON.parse(init.body).input)
    assert.doesNotMatch(JSON.stringify(input), /At home|After class/)
    const wrong = input.details.find(row => row.status === 'incorrect')
    assert.equal(wrong.response, 'B')
    assert.equal(wrong.expected, 'A')
    assert.match(wrong.reading, /We hear music/)
    assert.equal(input.details.find(row => row.status === 'open_review').response, null)
    return Response.json({output_text:JSON.stringify({observations:[{
      ref:wrong.ref, quote:'We hear music', focus:'聽到了什麼',
      childZh:'你選了安靜無聲，但 hear 表示聽見。聽見的是音樂還是安靜？',
      parentZh:'孩子選了安靜無聲，但原文說聽見音樂。可以問孩子，hear 後面接什麼？',
      practice:'換成聽到鳥叫的句子，找出聲音的來源。',
    }]})})
  }
  assert.equal(await runOne(rpc,config,mockModel),'completed')
  assert.equal(await runOne(rpc,config,mockModel),'idle')
  assert.equal(calls,1)
  const parentAdvice = await data(parent.rpc('read_submission_review',{p_material_id:materialId}))
  assert.match(parentAdvice.text,/可以問孩子/)
  const childAdvice = await desk({action:'review',materialId})
  assert.equal(childAdvice.questionId,'q1')
  assert.doesNotMatch(JSON.stringify(childAdvice),/可以問孩子|guidance|parentZh/i)
  await page.locator('.submission-review').getByText('AI 作答分析').waitFor()
  await page.locator('.submission-review button').click()
  await page.waitForFunction(()=>document.activeElement?.id==='q-card-q1')
  await page.locator('#q-card-q1 .item-guidance').getByText(/hear 表示聽見/).waitFor()
  assert.equal(await page.locator('#q-card-q2 .item-guidance').count(),0)
  await page.locator('#q-card-q2').getByText('找出時間和地點。').waitFor()
  await page.locator('#q-card-q1').screenshot({path:resolve('.runtime/inline-desk-main.png')})
  gate.resolve()
  await Promise.all(background)
  assert.equal(background.length,1)
  assert.equal(pushes.length,1)
  assert.equal(pushes[0].headers.get('x-line-retry-key'),materialId)
  assert.equal(pushes[0].body.to,recipient)
  assert.ok(JSON.stringify(pushes[0].body.messages).includes(child.display_name))
  assert.ok(JSON.stringify(pushes[0].body.messages).includes(parentAdvice.text))
  console.log('PASS reload, multi-input, concurrent submission, delayed LINE and one report')
  const reviewUrl = page.url().split('#')[0] + '#stage-3'
  await page.goto(reviewUrl)
  await page.reload()
  await page.locator('#q-card-hw1').waitFor()
  assert.equal(await page.locator('#q-card-q1').count(),0)
  assert.equal(await page.locator('#q-card-hw1 .option-correct').count(),0)
  const savedReview = page.waitForResponse(r=>r.request().method()==='POST' &&
    r.request().postDataJSON().action==='save-homework-draft')
  await page.locator('#q-card-hw1 .option-card').first().click()
  assert.equal((await savedReview).status(),200)
  await page.reload()
  await page.locator('#q-card-hw1 .option-card.selected').waitFor()
  await page.getByRole('button',{name:'送出隔天複習'}).click()
  await page.locator('.homework-review-panel.is-submitted').waitFor()
  await page.locator('#q-card-hw1').getByText('題目問的是沒有聲音。Music 是音樂，Silence 才是安靜無聲。').waitFor()
  assert.equal(await page.locator('#q-card-hw1 .item-guidance,#q-card-hw1 .review-pending').count(),0)
  await page.locator('#q-card-hw1').screenshot({path:resolve('.runtime/inline-desk-homework.png')})
  assert.equal(await rpc('claim_submission_review', {}),null,'homework must not enqueue a second review')
  await Promise.all(background)
  assert.equal(pushes.length,2,'expected one main and one independent review report')
  assert.equal(pushes[1].body.to,recipient)
  await desk({action:'submit-homework',materialId,answers:{hw1:'B'}})
  await Promise.all(background)
  assert.equal(pushes.length,2,'retry must not duplicate the review report')
  const log = await data(admin.from('learning_nudge_log').select('status')
    .eq('material_id',materialId).eq('nudge_type','day1_parent_hw_completed').single())
  assert.equal(log.status,'sent')
  const afterReview = await desk({action:'material',materialId})
  assert.equal(afterReview.homeworkSubmission.results[0].status,'incorrect')
  assert.equal(afterReview.homeworkSubmission.results[0].explanation_zh,'題目問的是沒有聲音。Music 是音樂，Silence 才是安靜無聲。')
  assert.equal(afterReview.submission.results.length,2)
  assert.equal((await overview()).homework_answered_count,1)
  assert.ok((await overview()).homework_submitted_at)
  await page.goto(reviewUrl.split('#')[0])
  console.log('PASS independent review, no early keys, saved reload and separate results')
  await data(parent.rpc('set_child_study_desk_reveal',{p_child_id:child.id,p_reveal:false}))
  assert.deepEqual(await desk({action:'review',materialId}),{})
  for (const action of ['material','submit']) {
    const hidden = await desk({action,materialId})
    assert.equal(hidden.submission.reveal_results,false)
    assert.equal('results' in hidden.submission,false)
    assert.doesNotMatch(JSON.stringify(hidden),/correct_answer|At home after class|parent_answer_pdf|explanation_zh|likely_misconception_zh/)
  }
  await page.reload()
  await page.locator('.desk-hidden-results-banner').waitFor()
  assert.equal(await page.locator('.option-correct').count(),0)
  const rotated = tokenOf(await manage('rotate'))
  await desk({action:'overview'},401)
  await page.goto(initial.url)
  await page.getByText('這個書桌連結已失效').waitFor()
  assert.ok((await desk({action:'material',materialId},200,rotated)).submission.submitted_at)
  await manage('revoke')
  await desk({action:'overview'},401,rotated)
  const last = tokenOf(await manage('create'))
  await data(admin.from('children').update({is_active:false}).eq('id',child.id))
  await desk({action:'overview'},401,last)
  await manage('create',409)
  assert.deepEqual(errors,[])
  console.log('PASS results visibility, rotation, invalid-link page, revocation and archive')
} catch(error) {
  console.error((await page.locator('body').innerText()).slice(-480),errors)
  throw error
} finally {
  gate.resolve()
  await browser.close()
  await server.close()
}
