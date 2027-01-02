// Template browser regression. The real PaperReader uses an isolated synthetic StudyDataSource.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright'

const web = createRequire(resolve('apps/web/package.json'))
const { createServer } = await import(pathToFileURL(web.resolve('vite')).href)
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const noSpeech=Boolean(process.env.READER_NO_SPEECH)
const mp3 = process.env.READER_MP3 && readFileSync(process.env.READER_MP3)
if(mp3) assert.equal(createHash('sha256').update(mp3).digest('hex'),'ef79a8d7e43466f30286fa99cb4f6dcdbc22448cd77a78407934c44c85aacd40')
async function curryEdition(){
  await import('tsx')
  const {loadLocalGoldenPackets}=await import('../packages/worker/src/golden-week1-library.ts')
  const packet=(await loadLocalGoldenPackets('content/golden-week1')).find(p=>p.slug==='g7-standard-steph-curry-arc-v3-m90')
  assert.ok(packet)
  return packet.canonicalSource.studentLesson
}
const lesson = process.env.READER_FIXTURE ? JSON.parse(readFileSync(process.env.READER_FIXTURE,'utf8')) : await curryEdition()
const fixture = String.raw`
import React from 'react'
import {createRoot} from 'react-dom/client'
import './src/index.css'
import './src/App.css'
import {PaperReader} from './src/components/materials/renderer/PaperReader'
const read = k => JSON.parse(localStorage.getItem(k))
const store = (k,v) => { localStorage.setItem(k, JSON.stringify(v)); return v }
const result = (prefix,answers) => ({
  answers, self_check:[], submitted_at:new Date().toISOString(), results:[
    {question_id:prefix+'1',status:'correct',correct_answer:'B'},
    {question_id:prefix+'2',status:'open_review',correct_answer:'B → A'},
    ...[3,4,5].map(i=>({question_id:prefix+i,status:'open_review',correct_answer:'Fly.'}))
  ]
})
const source = {
  getDraft:async()=>({data:read('draft') ?? {version:0,answers:{},self_check:[]}}),
  saveDraft:async(_,answers,self_check,v)=>({data:store('draft',{answers,self_check,version:v+1,saved:true,updated_at:new Date().toISOString()})}),
  getSubmission:async()=>read('main'), getHomeworkSubmission:async()=>read('review'),
  getHomeworkDraft:async()=>read('hw'), saveHomeworkDraft:async(_,answers)=>store('hw',{answers}),
  submit:async()=>store('main',result('p',read('draft').answers)),
  submitHomework:async(_,answers)=>store('review',result('h',answers)),
  getNavigation:async()=>null, saveNavigation:async()=>{}, recordEvent:async()=>{}
}
const projection={material_id:'synthetic',child_name:'小紙',week_number:1,title:'籃球',
  material_week:'2026-12-28',release_at:'2026-12-28T00:00:00Z',student_lesson:${JSON.stringify(lesson.canonicalSource?.studentLesson ?? lesson)}}
createRoot(document.getElementById('root')).render(React.createElement(PaperReader,{mode:'desk',projection,dataSource:source}))
`
const server = await createServer({ root:resolve('apps/web'),configFile:false,esbuild:{jsx:'automatic'},
  envDir:false,
  define:{
    'import.meta.env.VITE_SUPABASE_URL':'window.location.origin',
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify('reading-proof')
  },
  plugins:[{name:'synthetic-lesson',resolveId(id){if(id==='/lesson.jsx')return resolve('apps/web/lesson.jsx')},
    load(id){if(id===resolve('apps/web/lesson.jsx').replaceAll('\\','/'))return fixture},
    configureServer(s){s.middlewares.use((req,res,next)=>{
      if(req.url==='/functions/v1/word-lookup' && req.method==='POST'){
        res.setHeader('Content-Type','application/json')
        res.end(JSON.stringify({word:'Geometry',found:true,headword:'geometry',meaningZh:'幾何學',definitionEn:'The study of shapes and space.',audioUrl:'https://mock.invalid/a.mp3'}))
        return
      }
      if(req.url!=='/')return next()
      res.setHeader('Content-Type','text/html')
      res.end('<meta charset="utf-8"><meta name="viewport" content="width=device-width"><div class="study-desk-reader-wrap" id="root"></div><script type=module src="/lesson.jsx"></script>')
    })}}],server:{host:'127.0.0.1',port:5198}})
await server.listen()
const browser=process.env.READER_WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.QUESTION_BROWSER})
try {
  for (const width of (mp3 || noSpeech ? [390] : process.env.READER_MATRIX ? [320,375,390,430,768,1280] : [320,390,1280])) {
    const mobile = width < 1000
    const page = await browser.newPage({serviceWorkers:'block',viewport:{width,height:800},hasTouch:mobile,isMobile:mobile})
    const click = locator => mobile ? locator.tap() : locator.click()
    const errors = []
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
    page.setDefaultTimeout(5000)
    let intercepted=0
    await page.route(/^https:/,route=>{
      const req=route.request()
      const url=new URL(req.url())
      if (process.env.READER_DEPLOYED && req.method()==='GET' && url.origin==='https://paperbond.jjmowlab.com' &&
        (url.pathname==='/study/synthetic' || url.pathname.startsWith('/assets/'))) return route.continue()
      if (process.env.READER_DEPLOYED && url.pathname==='/functions/v1/study-desk') {
        intercepted++
        return route.fulfill({json:{child:{displayName:'測試',grade:7,revealResults:true},projection:{
          material_id:'synthetic',child_name:'測試',week_number:1,title:'籃球',material_week:'2027-01-01',
          release_at:'2027-01-01T00:00:00Z',student_lesson:lesson.canonicalSource?.studentLesson ?? lesson
        },draft:null,submission:null,navigation:null,homeworkSubmission:null,homeworkDraft:null}})
      }
      if (process.env.READER_DEPLOYED && url.pathname==='/functions/v1/word-lookup') return route.fulfill({json:{
        word:'Geometry',found:true,headword:'geometry',meaningZh:'幾何學',definitionEn:'The study of shapes and space.',audioUrl:'https://mock.invalid/a.mp3'
      }})
      return route.abort()
    })
    await page.route('https://mock.invalid/a.mp3', route=>route.fulfill({contentType:'audio/mpeg',body:mp3 || ''}))
    await page.addInitScript(({real,noSpeech})=>{
      window.calls=[]
      window.metrics={open:[],close:[],ready:[]}
      let start=0,closing=false,seen=false,ready=false
      document.addEventListener('click',e=>{
        if(e.target.closest('[aria-label="關閉查字卡"]')||e.target.closest('.reading-subheading')){
          start=performance.now()
          closing=!!e.target.closest('[aria-label="關閉查字卡"]')
          seen=false
          ready=false
        }
      },true)
      new MutationObserver(()=>{
        const card=document.querySelector('.vocab-peek-popover')
        if(!start || !!card===closing)return
        if(!seen)window.metrics[closing?'close':'open'].push(performance.now()-start)
        seen=true
        if(!ready && card?.querySelector('.word-lookup-meaning')){
          window.metrics.ready.push(performance.now()-start);ready=true
        }
      }).observe(document,{childList:true,subtree:true})
      if(!window.speechSynthesis) {
        window.SpeechSynthesisUtterance=class { constructor(text){ this.text=text } }
        window.speechSynthesis=Object.assign(new EventTarget(),{cancel(){}})
      }
      speechSynthesis.getVoices=()=>[]
      speechSynthesis.speak=u=>{ window.calls.push(u.text); u.onstart?.(); u.onend?.() }
      if(real) {
        window.Audio=class extends Audio {
          constructor(src) {
            super(src)
            for(const type of ['playing','ended','error']) this.addEventListener(type,()=>window.calls.push(type))
          }
        }
        if(noSpeech) Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true})
        return
      }
      window.Audio=class extends EventTarget {
        pause(){}
        play(){
          window.calls.push('play')
          return new Promise((_,reject)=>setTimeout(()=>{ this.dispatchEvent(new Event('error')); reject(Error()) },140))
        }
      }
      if(noSpeech) Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true})
    },{real:Boolean(mp3),noSpeech})
    if(process.env.READER_DEPLOYED) await page.addInitScript(()=>localStorage.setItem('paperbond:study-desk-token','synthetic'))
    await page.goto(process.env.READER_DEPLOYED ? 'https://paperbond.jjmowlab.com/study/synthetic' : server.resolvedUrls.local[0])
    const shot = async name => {
      if(process.env.READER_SHOTS) await page.screenshot({path:resolve(process.env.READER_SHOTS,width+'-'+name+'.png')})
    }
    const glossary = page.getByRole('button',{name:'本週單字 9'})
    await glossary.waitFor({timeout:process.env.READER_DEPLOYED?15000:5000}).catch(async error=>{
      console.error((await page.locator('body').innerText()).slice(0,200))
      throw error
    })
    if(process.env.READER_DEPLOYED) assert.ok(intercepted>0)
    await page.getByText('為什麼投籃弧度越高，籃框看起來越寬？',{exact:true}).waitFor()
    await page.getByText('空心入網背後的幾何原理',{exact:true}).waitFor()
    await page.locator('#chapter-reading').evaluate(el=>el.scrollIntoView({block:'start'}))
    await page.waitForTimeout(600)
    await shot('reading')
    const y = await page.evaluate(()=>scrollY)
    await click(glossary)
    const modal = page.locator('dialog.reader-glossary[open]')
    await modal.locator('.vocab-card').last().waitFor()
    assert.equal(await modal.locator('.vocab-card').count(),9)
    await page.waitForTimeout(450)
    await shot('words')
    if(noSpeech){
      await modal.getByText(/不支援裝置朗讀/).waitFor()
    }else{
      await click(modal.locator('.vocab-header button').first())
      await click(modal.locator('.vocab-example button').first())
    }
    await click(modal.getByText('回到原文'))
    assert.ok(Math.abs(y-await page.evaluate(()=>scrollY))<3)
    const h=page.locator('#chapter-reading .reading-subheading').first()
    await h.evaluate(el=>el.scrollIntoView({block:'center'}))
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForTimeout(500)
    const pt=await h.evaluate(el=>{
      const range=new Range()
      range.setStart(el.querySelector("span").firstChild,4)
      range.setEnd(el.querySelector("span").firstChild,12)
      const {x,y,width,height}=range.getBoundingClientRect()
      return [x+width/2,y+height/2]
    })
    const tapWord=()=>mobile?page.touchscreen.tap(...pt):page.mouse.click(...pt)
    const card=page.locator('.vocab-peek-popover:visible')
    const x=card.getByLabel('關閉查字卡')
    await tapWord()
    await card.getByText('幾何學',{exact:true}).waitFor().catch(async e=>{
      console.error({width,pt,card:await card.allTextContents(),element:await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.outerHTML.slice(0,200),pt)})
      throw e
    })
    assert.equal(await card.locator('strong').first().innerText(),'Geometry')
    await card.getByText('The study of shapes and space.').waitFor()
    await shot('lookup')
    assert.equal(await page.locator('.paper-quick-nav:visible').count(),0)
    await click(card.locator('button').first())
    if(noSpeech && !mp3){
      await card.getByText(/無法播放/).waitFor()
      await click(card.getByLabel('重試發音'))
      await card.getByText(/無法播放/).waitFor()
      assert.deepEqual(await page.evaluate(()=>window.calls),['play','play'])
      await shot('audio-error')
    }else if(mp3){
      await page.waitForFunction(()=>window.calls.at(-1)==='ended').catch(async error=>{
        console.error('Media events and fallback',await page.evaluate(()=>window.calls.slice(-2)))
        throw error
      })
      assert.deepEqual(await page.evaluate(()=>window.calls.slice(-2)),['playing','ended'])
      const decoded = await page.evaluate(async data=>{
        if (!window.OfflineAudioContext) throw Error('OfflineAudioContext unavailable for amplitude verification')
        const ctx=new OfflineAudioContext(1,44100,44100)
        const buffer=await ctx.decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer)
        return {seconds:buffer.duration,peak:buffer.getChannelData(0).reduce((a,b)=>Math.max(a,Math.abs(b)),0)}
      },mp3.toString('base64'))
      assert.ok(decoded.peak>0.01 && decoded.seconds>0.1)
      console.log('Geometry',decoded)
    }else{
      await page.waitForFunction(()=>window.calls.at(-1)==='Geometry')
      assert.deepEqual(await page.evaluate(()=>window.calls.slice(-2)),['play','Geometry'])
    }
    await h.evaluate(el=>window.getSelection().setBaseAndExtent(el.querySelector("span").firstChild,4,el.querySelector("span").firstChild,12))
    await click(x)
    await page.waitForTimeout(450)
    assert.equal(await card.count(),0)
    for(let i=0;i<(width===390?30:2);i++){
      await tapWord()
      await click(x)
      assert.equal(await card.count(),0)
    }
    console.log(width,'click → DOM [samples, p95 ms]', await page.evaluate(()=>
      Object.fromEntries(Object.entries(window.metrics).map(([k,v])=>
        [k,[v.length,Math.round(v.sort((a,b)=>a-b)[Math.ceil(v.length*.95)-1])]]))))
    if(width===390){
      let requests=0
      await page.route('**/functions/v1/word-lookup',async route=>{
        assert.equal(route.request().postDataJSON().word,'Clean')
        requests++
        if(requests===1) return route.fulfill({status:504,json:{error:'lookup_timeout'}})
        return route.fulfill({json:{word:'Clean',headword:'clean',found:true,meaningZh:'乾淨的'}})
      })
      await h.evaluate(el=>{
        const node=el.querySelector('span').firstChild
        const start=node.textContent.indexOf('Clean')
        window.getSelection().setBaseAndExtent(node,start,node,start+5)
      })
      await click(card.getByText('重新查詢'))
      await card.getByText('乾淨的',{exact:true}).waitFor()
      await click(x)
      await page.waitForTimeout(350)
      assert.equal(await card.count(),0)
      assert.equal(requests,2)
    }
    for(const [name,id] of [['單字','vocabulary'],['文法焦點','instruction'],['課堂練習','practice'],['自我檢核','selfcheck'],['課後作業','homework'],['閱讀','reading']]){
      await page.evaluate(()=>scrollTo(0,Math.min(1300,document.body.scrollHeight/3)))
      await click(page.getByLabel('跳到教材章節'))
      await click(page.locator('dialog[open] button').filter({hasText:name}).first())
      await page.waitForTimeout(120)
      assert.equal(await page.evaluate(()=>document.activeElement.id),'chapter-'+id)
      if(id==='vocabulary') assert.equal(await page.locator('#chapter-vocabulary .vocab-card').count(),9)
    }
    await click(page.locator('.desk-more-tools summary'))
    await click(page.locator('.desk-more-tools button').filter({hasText:'全頁檢視'}))
    assert.equal(await page.locator('#chapter-vocabulary .vocab-card').count(),9)
    const word = page.locator('#chapter-reading .reading-target-word-btn').first()
    await word.evaluate(el=>el.scrollIntoView({block:'center'}))
    await click(word)
    await card.getByText('仍想看中文提示').waitFor()
    await click(card.getByText('仍想看中文提示'))
    assert.ok(await card.locator('.word-lookup-meaning').innerText())
    await page.keyboard.press('Escape')
    assert.equal(await card.count(),0)
    assert.deepEqual(errors,[])
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    console.log(width,'PASS')
    await page.close()
  }
} finally { await browser.close(); await server.close() }
