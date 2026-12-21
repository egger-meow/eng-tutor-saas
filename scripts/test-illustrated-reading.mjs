// Synthetic proof only. First run illustrated-publication.test.ts with PAPERBOND_ART_PROOF=1.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'
import { illustrationUrl } from '../packages/illustrations/selector.mjs'

const root = resolve('apps/web')
const output = resolve('output/pdf/illustrated')
const lesson = JSON.parse(await readFile(output+'/lesson.json', 'utf8'))
const { createServer } = await import(pathToFileURL(createRequire(root+'/package.json').resolve('vite')))
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:54321'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'illustration-proof'
await mkdir(root+'/.runtime',{recursive:true})
await writeFile(root+'/.runtime/art.html',(await readFile(root+'/index.html','utf8')).replace('/src/main.tsx','/.runtime/art.tsx'))
await writeFile(root+'/.runtime/art.tsx',`
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import '../src/App.css'
import { PaperReader } from '../src/components/materials/renderer/PaperReader'
const projection = {material_id:'demo',child_name:'Mina',week_number:2,title:'One Change at a Time',student_lesson:window.lesson}
createRoot(document.getElementById('root')).render(<main className="study-desk-reader-wrap"><PaperReader projection={projection} mode="desk" /></main>)
`)
const server = await createServer({root,cacheDir:root+'/.runtime/art-cache',server:{host:'127.0.0.1',port:5188,strictPort:true,hmr:false}})
await server.listen()
try {
  for (const engine of process.argv.includes('--webkit') ? [webkit] : [chromium]) {
    const browser = await engine.launch()
    try {
      for (const [width,height] of [[320,680],[390,844],[768,1024],[1440,900]]) {
        const page = await browser.newPage({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000,reducedMotion:width===320?'reduce':'no-preference'})
        const errors = []
        page.on('pageerror',error=>{errors.push(error.message);console.error(error.message)})
        await page.addInitScript(value=>{window.lesson=value},lesson)
        await page.route('**/*',route=>{
          const url = new URL(route.request().url())
          if (url.port==='5188') return route.continue()
          if (url.port!=='54321') return route.abort()
          const data = url.pathname.endsWith('get_material_draft') ? [{answers:{},self_check:[],version:0,updated_at:null}] : null
          return route.fulfill({json:data})
        })
        await page.goto('http://127.0.0.1:5188/.runtime/art.html')
        await page.locator('img.reading-illustration').waitFor({timeout:10000})
        await page.evaluate(()=>document.fonts.ready)
        await page.locator('#chapter-reading').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
        const img = page.locator('img.reading-illustration')
        assert.equal(await img.getAttribute('src'),illustrationUrl(lesson.reading.illustration))
        await page.waitForFunction(() => {
          const image = document.querySelector('img.reading-illustration')
          return image?.complete && image.naturalWidth > 0
        }, undefined, { timeout: 10000 })
        await img.evaluate(el=>el.decode())
        await page.waitForTimeout(650)
        assert.deepEqual(errors,[])
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), 'overflow '+width)
        const box=await img.boundingBox()
        assert.ok(box.x>=0 && box.x+box.width<=width+1 && Math.abs(box.width/box.height-1.8)<0.03, JSON.stringify(box))
        await page.screenshot({path:output+'/'+engine.name()+'-'+width+'.jpg',quality:91})
        console.log(engine.name(),width,box)
        await page.close()
      }
    } finally { await browser.close() }
  }
} finally { await server.close() }
