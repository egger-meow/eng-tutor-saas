// Real browser interactions with synthetic admin API responses; no production mutations.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {chromium} from 'playwright'
const requireAdmin=createRequire(resolve('apps/admin/package.json'))
const {createServer}=await import(pathToFileURL(requireAdmin.resolve('vite')).href)
await mkdir('apps/admin/.runtime',{recursive:true});await mkdir('.runtime/test-mode-ui',{recursive:true})
await writeFile('apps/admin/.runtime/test-mode.html','<div id="root"></div><script type="module" src="/.runtime/test-mode.tsx"></script>')
await writeFile('apps/admin/.runtime/test-mode.tsx', `
import React, {useState} from 'react'
import {createRoot} from 'react-dom/client'
import {GenerationTestModePanel} from '../src/components/timeline/GenerationTestModePanel'
import '../src/index.css'
import '../src/styles/cockpit.css'

function TestModeFixture() {
  const [selectedWeek, setSelectedWeek] = useState('')
  return <main style={{padding: 12}}>
    <GenerationTestModePanel childId="synthetic-child" onRefreshTimeline={() => {}} onInspectPublication={setSelectedWeek}/>
    <output aria-label="檢視教材週">{selectedWeek}</output>
  </main>
}
createRoot(document.getElementById('root')).render(<TestModeFixture/>)
`)
const server=await createServer({configFile:false,root:resolve('apps/admin'),cacheDir:resolve('apps/admin/.runtime/test-mode-vite-cache'),server:{host:'127.0.0.1',port:5184,strictPort:true}})
await server.listen();const browser=await chromium.launch({headless:true});const evidence=[]
try{
for(const width of [320,390,820,1440]){
const page=await browser.newPage({viewport:{width,height:900}});let failRead=false,blocked=false,resetCalls=0
let publicationState, terminal, advanceConflict
const publicationWeek = '2026-12-05'
const publicationFixture = state => ({
  jobId: 'publication-job',
  materialWeek: publicationWeek,
  publisher: state === 'queued' ? 'week1_fast' : 'normal_finisher',
  state,
  blocksControls: !terminal,
  attemptCount: state === 'needs_review' ? 52 : 1,
  leaseExpiresAt: state === 'lease_expired' ? '2026-12-05T09:00:00Z'
    : state === 'processing' ? new Date(Date.now() + 30 * 60 * 1000).toISOString()
    : null,
  failedAt: state === 'needs_review' ? '2026-12-05T09:00:00Z' : null,
  errorCode: state === 'needs_review' ? 'CURRICULUM_PIPELINE_FAILED' : null,
  failureStage: state === 'needs_review' ? 'rendering' : null,
})
const errors=[];page.on('pageerror',e=>errors.push(e.message))
const status=()=>({success:true,childId:'synthetic-child',isEnabled:true,targetWeek:9,completedWeeksCount:3,currentMaterialWeek:'2026-09-13',nextJob:{id:'synthetic-job',status:'pending',attemptCount:0,maxAttempts:5},latestMaterial:{id:'synthetic-material',hasFeedback:true,observationsRecordedAt:'2026-09-13'},latestFeedback:{difficulty:5,completionRate:75,weakArea:'reading',parentComments:'Preserved synthetic parent observation',mistakesText:'Preserved synthetic mistakes',schoolProgressUpdate:'Preserved school progress'},advanceEligibility:{canAdvance:!blocked,blockingReason:blocked?'目前有生成工作進行中':null},resetEligibility:{canReset:!blocked,blockingReason:blocked?'目前有生成工作進行中，無法重設':null}})
await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;let response=status(),code=200
if (publicationState) {
  response = {
    ...response,
    nextJob: terminal ? { ...response.nextJob, id: 'publication-job', status: 'failed' } : response.nextJob,
    publications: publicationState === 'unavailable' ? undefined : [publicationFixture(publicationState)],
    advanceEligibility: {
      canAdvance: false,
      blockingCode: terminal ? 'UNRESOLVED_GENERATION_FAILURE' : 'FINISHER_IN_PROGRESS',
      blockingReason: 'Finisher 正在進行 PDF 渲染或品質審核',
    },
    resetEligibility: { canReset: !!terminal, blockingCode: terminal ? null : 'RESET_BLOCKED_ACTIVE_WORK' },
  }
}
if(path.endsWith('/status')&&failRead){code=503;response={message:'Synthetic unavailable'}}
else if(path.endsWith('/reset')){resetCalls++;response={success:false,error:'RESET_BLOCKED_ACTIVE_WORK',message:'目前有生成或發布工作進行中，請待工作完成後重設'}}
else if (path.endsWith('/advance') && advanceConflict) {
  publicationState = 'retry_wait'
  code = 409
  response = { success: false, error: 'FINISHER_IN_PROGRESS', message: 'A submission is currently processing' }
}
else if(!path.endsWith('/status'))throw Error('Unexpected mutation: '+path)
await route.fulfill({status:code,contentType:'application/json',body:JSON.stringify(response)})})
const go=()=>page.goto('http://127.0.0.1:5184/.runtime/test-mode.html')
await go();await page.getByRole('button',{name:'⚡ 推進 1 個測試週',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'⚡ 推進 1 個測試週',exact:true}).isEnabled(),true)
await page.getByRole('button',{name:'📝 填寫測試回饋',exact:true}).click();assert.equal(await page.getByPlaceholder('例如: 發現第 5 題閱讀理解需要多引導...').inputValue(),'Preserved synthetic parent observation');await page.getByRole('button',{name:'取消',exact:true}).click()
await page.getByRole('button',{name:'🔄 Reset to Onboarding (重設起點)',exact:true}).click();await page.getByRole('button',{name:'取消',exact:true}).click();assert.equal(resetCalls,0,'cancel must not reset')
await page.getByRole('button',{name:'🔄 Reset to Onboarding (重設起點)',exact:true}).click();await page.getByRole('button',{name:'確認重設',exact:true}).click();assert.equal(resetCalls,1);await page.getByText('工作狀態已有變動，重設未執行。請查看最新狀態。',{exact:true}).waitFor()
blocked=true;await go();await page.getByText('重設受阻原因：目前有生成工作進行中，無法重設',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'🔄 Reset to Onboarding (重設起點)',exact:true}).isDisabled(),true)
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`admin overflow at ${width}`);await page.screenshot({path:resolve(`.runtime/test-mode-ui/${width}.png`),fullPage:true})
failRead=true;await go();await page.getByRole('button',{name:'重試狀態',exact:true}).waitFor();failRead=false;await page.getByRole('button',{name:'重試狀態',exact:true}).click();await page.getByText('重設受阻原因：目前有生成工作進行中，無法重設',{exact:true}).waitFor();assert.deepEqual(errors,[])
const advance = page.getByRole('button', { name: '⚡ 推進 1 個測試週', exact: true })
const reset = page.getByRole('button', { name: '🔄 Reset to Onboarding (重設起點)', exact: true })
const publication = page.getByRole('region', { name: '教材發布狀態' })
const refreshPublication = publication.getByRole('button', { name: '重新讀取狀態' })
const scenarios = [
  ['queued', '等待發布'],
  ['processing', '發布處理中'],
  ['lease_expired', '發布租約已逾期'],
  ['retry_wait', '發布技術失敗，待重試'],
  ['needs_review', '發布需要人工檢查'],
  ['unavailable', '發布工作受保護，目前無法確認詳細階段。'],
]
publicationState = 'queued'
await go()
await publication.getByText('Week 1 Fast Publisher', { exact: false }).waitFor()
for (const [state, title] of scenarios) {
  if (state !== publicationState) {
    publicationState = state
    await refreshPublication.click()
  }
  await publication.getByText(title, { exact: true }).waitFor()
  assert.equal(await advance.isDisabled(), true)
  assert.equal(await reset.isDisabled(), true)
  assert.equal(await publication.getByText('Finisher 正在進行 PDF 渲染或品質審核').count(), 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${state} overflows at ${width}px`)
  if (state === 'needs_review') {
    await publication.getByText('發布嘗試 52 次', { exact: false }).waitFor()
    await publication.getByText('CURRICULUM_PIPELINE_FAILED', { exact: true }).waitFor()
    await publication.getByText('rendering', { exact: true }).waitFor()
    await publication.getByRole('button', { name: `查看週次明細 ${publicationWeek}` }).click()
    assert.equal(await page.getByLabel('檢視教材週').textContent(), publicationWeek)
  }
  if ([390, 1440].includes(width) && state !== 'unavailable') {
    const panel = page.locator('.cockpit-card').filter({ has: publication })
    const { height } = await panel.boundingBox()
    await page.setViewportSize({ width, height: Math.max(900, Math.ceil(height) + 24) })
    await panel.screenshot({ path: resolve(`.runtime/test-mode-ui/${state}-${width}.png`) })
    await page.setViewportSize({ width, height: 900 })
  }
}

terminal = true
publicationState = 'needs_review'
await refreshPublication.click()
await publication.getByText('發布需要人工檢查', { exact: true }).waitFor()
assert.equal(await advance.isDisabled(), true)
assert.equal(await reset.isEnabled(), true, 'terminal failure leaves reset available when the server permits it')
await reset.click()
await page.getByRole('button', { name: '取消', exact: true }).click()
assert.equal(resetCalls, 1, 'inspection and canceled confirmation must not reset')

blocked = false
publicationState = undefined
await refreshPublication.click()
await publication.waitFor({ state: 'hidden' })
assert.equal(await advance.isEnabled(), true)
assert.equal(await reset.isEnabled(), true)
advanceConflict = true
terminal = false
await advance.click()
await page.getByText('工作狀態已有變動，推進未執行。請查看最新狀態。', { exact: true }).waitFor()
await publication.getByText('發布技術失敗，待重試', { exact: true }).waitFor()
assert.equal(await advance.isDisabled(), true)
assert.equal(await reset.isDisabled(), true)
assert.deepEqual(errors, [])
evidence.push({
  width, result: 'PASS', backend: 'synthetic admin API',
  scenarios: [...scenarios.map(([state]) => state), 'terminal failure', 'completed transition', 'advance conflict',
    'feedback readback', 'reset cancel', 'reset blocked response', 'active work disables reset', 'status failure retry', 'no overflow'],
})
await page.close()
}
await writeFile('.runtime/test-mode-ui/results.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence,null,2))
}finally{await browser.close();await server.close()}
