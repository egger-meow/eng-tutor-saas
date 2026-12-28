// Template browser regression. The real PaperReader uses an isolated synthetic StudyDataSource.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const web = createRequire(resolve('apps/web/package.json'))
const { createServer } = await import(pathToFileURL(web.resolve('vite')).href)
import { ResponseLayoutSchema } from '../packages/generator/src/curriculum-package-schema.ts'

const questions = prefix => [
  {id:prefix+'1',prompt:'根據第 1 段，The birds can ______ high.', options:['swim','fly','cook','sing']},
  {id:prefix+'2',prompt:'Put the events in order. A. The birds fly. B. The birds wake up.',
    responseLayout:{type:'sequence',items:[1,2].map(i=>({label:'Step '+i,placeholder:'Letter A–B',responseUnitId:prefix+'step'+i}))}},
  ...['table','organizer'].map((type,i)=>({id:prefix+(3+i),prompt:'Describe the morning action.',
    responseLayout:{type,headers:['Time','Action'],rows:[{label:'Morning',cells:[{responseUnitId:prefix+type,placeholder:'What happens?'}]}]}})),
  {id:prefix+'5',prompt:'Write a sentence about birds.',responseLayout:{type:'lines',lineCount:2}}
]
const covered = new Set(questions('p').map(q => q.responseLayout?.type))
for (const layout of ResponseLayoutSchema.options) {
  assert.ok(covered.has(layout.shape.type.value), 'Missing interaction scenario for ' + layout.shape.type.value)
}

const fixture = `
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
const questions = ${questions.toString()}
const projection={material_id:'synthetic',child_name:'小紙',week_number:1,title:'Forest birds',
  material_week:'2026-12-28',release_at:'2026-12-28T00:00:00Z',student_lesson:{
    reading:{title:'Birds',blocks:[{type:'paragraph',text:'The birds wake up and fly high.'}]},
    practice:[{id:'practice',stage:'mission',titleZh:'鳥兒的早晨',questions:questions('p')}],
    homework:{questions:questions('h')}
  }}
createRoot(document.getElementById('root')).render(React.createElement(PaperReader,{mode:'desk',projection,dataSource:source}))
`
const server = await createServer({ root:resolve('apps/web'),configFile:false,esbuild:{jsx:'automatic'},
  plugins:[{name:'synthetic-lesson',resolveId(id){if(id==='/lesson.jsx')return resolve('apps/web/lesson.jsx')},
    load(id){if(id===resolve('apps/web/lesson.jsx').replaceAll('\\','/'))return fixture},
    configureServer(s){s.middlewares.use((req,res,next)=>{
      if(req.url!=='/')return next()
      res.setHeader('Content-Type','text/html')
      res.end('<meta charset="utf-8"><meta name="viewport" content="width=device-width"><div id="root"></div><script type=module src="/lesson.jsx"></script>')
    })}}],server:{host:'127.0.0.1',port:5198}})
await server.listen()
const browser=await chromium.launch({channel:process.env.QUESTION_BROWSER})
try {
  for(const width of [320,1280]) {
    const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===320,isMobile:width===320})
    page.setDefaultTimeout(15000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
    await page.goto(server.resolvedUrls.local[0])
    for(const prefix of ['p','h']) {
      if(prefix==='h'){await page.goto(server.resolvedUrls.local[0]+'#stage-3');await page.reload()}
      const first=page.locator('#q-card-'+prefix+'1')
      const board=page.locator('#q-card-'+prefix+'2 .sequence-board')
      const options=first.locator('.option-card')
      const cards=board.locator('.event-list > button')
      const slots=board.locator('.event-slot .destination')
      const tap=locator=>width===320?locator.tap():locator.click()
      const group=prefix==='p'?'practice':'homework'
      const cardsInGroup=page.locator('[id^="q-card-'+prefix+'"]')
      const capture=async state=>{
        if(prefix==='p' && await cardsInGroup.count()===2)await tap(page.getByRole('button',{name:'全頁檢視'}).last())
        assert.equal(await cardsInGroup.count(),5)
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        if(process.env.QUESTION_SCREENSHOTS) {
          for(const card of await cardsInGroup.all()){
            const id=await card.getAttribute('id')
            await card.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}))
            await card.screenshot({path:'output/question-tools/'+width+'/'+group+'/'+id+'-'+state+'.png',animations:'disabled'})
          }
        }
      }
      await first.waitFor()
      await capture('empty')
      await tap(first.locator('summary'))
      assert.match(await first.locator('details p').innerText(),/fly high/)
      await tap(first.locator('summary'))
      await tap(options.first())
      assert.equal(await first.locator('.choice-gap').textContent(),'swim')
      await tap(first.locator('.gap-actions button'))
      const badge=options.nth(1).locator('.option-badge')
      const gap=first.locator('.choice-gap')
      if(width===320) {
        await first.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
        const a=await badge.boundingBox(), b=await gap.boundingBox()
        const cdp=await page.context().newCDPSession(page)
        for(const [type,touchPoints] of [['touchStart',[{x:a.x+15,y:a.y+15}]],['touchMove',[{x:b.x+15,y:b.y+10}]],['touchEnd',[]]]) {
          await cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
          await page.waitForTimeout(120) // Model a deliberate drag, not a one-frame fling.
        }
        await cdp.detach()
      } else await badge.dragTo(gap)
      assert.equal(await first.locator('.choice-gap').textContent(),'fly')
      await board.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      await tap(cards.first())
      await tap(slots.first())
      await page.waitForFunction(([key,p])=>JSON.parse(localStorage.getItem(key))?.answers[p+'step1']==='A',[prefix==='p'?'draft':'hw',prefix])
      await page.reload()
      await board.waitFor()
      assert.match(await board.locator('.event-slot .move').first().innerText(),/A/)
      assert.equal(await first.locator('.choice-gap').textContent(),'fly')
      if(prefix==='p')await tap(page.getByRole('button',{name:'全頁檢視'}).last())
      const count = n=>page.getByText(prefix==='p'?'已作答：'+n+' 題':'已寫 '+n+' / 5 題').first().waitFor({state:prefix==='p'?'attached':'visible'})
      await count(1)

      await cards.nth(1).press('Enter')
      await slots.nth(1).press('Space')
      await count(2)
      await cards.first().locator('b').dragTo(slots.nth(1))
      assert.match(await board.locator('.event-slot .move').first().innerText(),/B/)
      await tap(board.getByText('復原'))
      assert.match(await board.locator('.event-slot .move').first().innerText(),/A/)
      await tap(board.getByLabel('清除 Step 1'))
      await count(1)
      await tap(cards.nth(1))
      await tap(slots.first())
      await board.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      await tap(cards.first())
      await tap(slots.nth(1))
      for(const i of [3,4,5]){
        const field=page.locator('#q-card-'+prefix+i+' textarea').first()
        await tap(field)
        await field.fill('Birds swim.')
        await field.fill('Birds fly.')
        await count(i)
      }
      await capture('interaction')
      await page.getByRole('button',{name:prefix==='p'?'送出主課作答':'送出隔天複習',exact:true}).click()
      if(prefix==='p')await page.locator('.button-hold-submit').click({delay:1400})
      await first.locator('.option-correct').waitFor()
      assert.equal(await board.count(),0)
      const answer=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).answers,prefix==='p'?'main':'review')
      assert.deepEqual([answer[prefix+'1'],answer[prefix+'step1'],answer[prefix+'step2']],['B','B','A'])
      assert.equal(await options.first().getAttribute('aria-disabled'),'true')
      for(const key of ['table','organizer','5'])assert.equal(answer[prefix+key],'Birds fly.')
      assert.equal(await cardsInGroup.locator('textarea:not([readonly]):not([disabled])').count(),0)
      const written=page.locator('#q-card-'+prefix+'5')
      await written.getByText('本題講評 · 自我檢核').waitFor()
      assert.equal(await written.getByText('Fly.',{exact:true}).isVisible(),false)
      await tap(written.getByRole('button',{name:'想再練一次'}))
      await written.getByText(/口頭再答一次/).waitFor()
      await tap(written.locator('.paper-comparison-reference summary'))
      await written.getByText('Fly.',{exact:true}).waitFor()
      assert.equal(await written.locator('textarea').inputValue(),'Birds fly.')
      await capture('review')
      assert.deepEqual(errors,[])
      console.log(width,prefix,'passed')
    }
    await page.close()
  }
} finally {await browser.close();await server.close()}
