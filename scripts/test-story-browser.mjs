// Browser-only synthetic lessons and child history. No live accounts or curriculum writes.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium, webkit } from 'playwright'

const root = resolve('apps/web')
const out = '.runtime/stories'
await mkdir(out, { recursive: true })
await mkdir(root + '/.runtime', { recursive: true })
const fixture = (await readFile(root + '/index.html', 'utf8')).replace('/src/main.tsx', '/.runtime/story.tsx')
if (await readFile(root + '/.runtime/story.html', 'utf8').catch(()=>null) !== fixture) await writeFile(root + '/.runtime/story.html',fixture)
await writeFile(root + '/.runtime/story.tsx', `
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import '../src/App.css'
import { LearningJourneyPanel } from '../src/components/dashboard/LearningJourneyPanel'
createRoot(document.getElementById('root')!).render(<LearningJourneyPanel childId="test" />)
`)
const { createServer } = await import(pathToFileURL(createRequire(resolve(root, 'package.json')).resolve('vite')))
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:54321'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'synthetic'
const server = await createServer({ root, server:{ hmr:false, host:'127.0.0.1', port:5185, strictPort:true } })
await server.listen()
const base = 'http://127.0.0.1:5185'
try {
  for (const engine of process.argv.includes('--webkit') ? [webkit] : [chromium]) {
    const browser = await engine.launch()
    try {
      for (const width of [390,320,430,768,1024,1440]) {
        const name = engine.name() + '-' + width
        const page = await browser.newPage({ viewport:{width,height:844}, hasTouch:width<900, isMobile:width<600,
          reducedMotion: width===320 || width===1024 ? 'reduce' : 'no-preference',
          recordVideo: width===390 && engine===chromium ? {dir:out,size:{width,height:844}} : undefined })
        page.setDefaultTimeout(6500)
        const errors = []
        page.on('pageerror',err=>errors.push(err.message))
        let total = 21, fail = false
        await page.route('**/*', async route=>{
          const url = new URL(route.request().url())
          if (url.origin===base) return route.continue()
          if (url.origin!==process.env.VITE_SUPABASE_URL) return route.abort()
          const counts = {exposed:6,learning:3,evidenceMastered:1,reviewing:2}
          let body = null
          if (url.pathname.endsWith('parent_child_learning_summary')) body = {totalWeeks:total,vocabulary:counts,grammar:counts,communication:counts,readingTrajectory:{label:'觀察中'},persistentWeakAreas:[],recentImprovements:[],masteryEvidenceExplanation:'測試資料'}
          if (url.pathname.endsWith('parent_child_learning_timeline')) {
            const args = route.request().postDataJSON()
            if (fail && args.p_before_sequence) {fail=false;return route.fulfill({status:400,json:{message:'test failure'}})}
            const n = (args.p_before_sequence ?? total+1) - 1
            body = Array.from({length:Math.min(n,args.p_limit)},(_,i)=>({sequenceNumber:n-i,recordedAt:new Date(2026,8,n-i).toISOString(),
              introducedCount:5,reviewedCount:3,readingTrajectory:'觀察中',improvements:['回到原文找出線索'],nextReviewReasons:['練習方位介系詞']}))
          }
          return route.fulfill({contentType:'application/json',body:JSON.stringify(body)})
        })
        await page.addInitScript(()=>{
          window.metrics = {cls:0,long:0,gap:0}
          for (const type of ['layout-shift','longtask']) if (PerformanceObserver.supportedEntryTypes.includes(type))
            new PerformanceObserver(entries=>entries.getEntries().forEach(e=>{
              if(type==='longtask') window.metrics.long++
              else if(!e.hadRecentInput) window.metrics.cls+=e.value
            })).observe({type})
          let last=0
          requestAnimationFrame(function step(now){
            if(last) window.metrics.gap=Math.max(window.metrics.gap,now-last)
            last=now
            requestAnimationFrame(step)
          })
          window.SpeechSynthesisUtterance=location.search.includes("silent") ? undefined : class { constructor(text){this.text=text} }
          Object.defineProperty(window,'speechSynthesis',{value:Object.assign(new EventTarget(),{
            getVoices:()=>[{voiceURI:'en',name:'English',lang:'en-US'}],cancel(){},speak(u){window.utter=u},
          })})
        })
        async function shot(key,selector) {
          if(selector) await page.locator(selector).first().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
          await page.evaluate(()=>document.fonts.ready)
          await page.waitForTimeout(460)
          await page.screenshot({path:out+'/'+name+'-'+key+'.jpg'})
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+key)
        }
        for (const [i,slug] of ['last-shot','last-train','deep-blue'].entries()) {
          await page.goto(base+'/sample?story='+slug)
          await page.locator('.story-cover').waitFor()
          await shot(slug)
          assert.equal(await page.locator('#q-card-H1 textarea').inputValue(),'')
          assert.equal(await page.locator('a[href$=".pdf"]').count(),0)
          if (i===0) {
            await page.locator('.speech-controls select').last().selectOption('0.75')
            await page.locator('.speech-controls select').first().selectOption('en')
            const read = page.locator('#chapter-reading .tts-button')
            await read.click()
            assert.equal(await page.locator('.voice-bar').count(),0)
            await page.evaluate(()=>window.utter.onstart())
            await page.locator('.reading-now').waitFor()
            assert.equal(await page.evaluate(()=>window.utter.rate),0.75)
            await shot('reading','.reading-passage-body')
            await page.evaluate(()=>{window.utter.onend(); window.utter.onstart()})
            await page.waitForFunction(()=>document.querySelector('.reading-now')?.textContent.includes('Leo'))
            await page.locator('.vocab-card .tts-button').first().click()
            await page.evaluate(()=>window.utter.onstart())
            await shot('voice','.vocab-grid')
            assert.equal(await page.locator('.reading-now').count(),0)
            await page.evaluate(()=>window.utter.onerror())
            await page.locator('.speech-controls [role=alert]').waitFor()
          }
          await page.locator('#q-card-R1 [role=button]').nth(i).click()
          await page.locator('#q-card-G1 [role=button]').nth((i+1)%3).click()
          await page.locator('#q-card-H1 textarea').fill(slug)
          await page.reload()
          await page.locator('#q-card-H1 textarea').waitFor()
          assert.equal(await page.locator('#q-card-H1 textarea').inputValue(),slug)
          assert.equal(await page.locator('.speech-controls select').last().inputValue(),'0.75')
          await page.getByText('提交整份範例',{exact:true}).click()
          await page.getByText('確認提交範例',{exact:true}).click()
          await page.locator('.story-review').waitFor()
          assert.equal(await page.locator('.demo-results').getByText('答對',{exact:true}).count(),2)
          await shot(slug+'-result','.story-review')
          if(width===390) console.log(name,slug,await page.evaluate(()=>window.metrics))
        }
        for(total of width===390 ? [0,1,4,10,11,20,21] : [21]) {
          await page.goto(base+'/.runtime/story.html')
          await page.getByText('學習軌跡',{exact:true}).waitFor()
          if(!total) continue
          const size = width>=1024?8:width>=640?6:4
          const older = page.locator('.week-pages button').first()
          if(total===21) {
            await shot('timeline','.learning-journey-timeline')
            await page.getByRole('tab',{selected:true}).press('ArrowLeft')
            await page.getByText('Week 20',{exact:true}).waitFor()
            await page.getByRole('tab',{selected:true}).press('End')
          }
          fail=total===21
          for(let n=total;n>0;n-=size){
            await page.getByText('Week '+n,{exact:true}).waitFor()
            assert.equal(await page.getByRole('tab').count(),Math.min(n,size),name+' '+total+' '+n)
            if(n<=size) {assert.ok(await older.isDisabled());break}
            const retry=fail && total-n+size*2>10
            await older.click()
            if(retry){await page.getByText(/載入失敗，請再/).waitFor();await older.click()}
          }
        }
        if(width===390) {
          await page.goto(base+'/sample?story=last-shot&silent')
          await page.getByText(/此瀏覽器不支援裝置朗讀/).waitFor()
          assert.equal(await page.locator('.tts-button').count(),0)
          await page.locator('.story-review').waitFor()
        }
        assert.deepEqual(errors,[])
        console.log(name,'PASS')
        await page.close()
      }
    } finally { await browser.close() }
  }
} finally { await server.close() }
