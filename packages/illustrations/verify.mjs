import assert from 'node:assert/strict'
import {readdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {deck, layers, subjects, render, options, capacity, topics, planes} from './bank.mjs'
import './build.mjs'

const key=({subject,venue,sky,horizon,frame,detail})=>[subject,venue,sky,horizon,frame,detail].join('/')
const series=[{}, {topic:'運動',seed:29}, {subject:'basketball',venue:'hoop'}]
let total=0, smallest=Infinity
assert.equal(Object.values(topics).flatMap(Object.keys).length,layers.subject.length)
for(const subject of layers.subject){
  const {sites}=subjects[subject]
  assert.equal(sites.length,new Set(sites).size)
  for(const venue of sites){
    const row=options(subject,venue)
    const count=row.sky.length*row.horizon.length*row.frame.length*row.detail.length
    total+=count
    smallest=Math.min(smallest,count)
    assert.equal(deck({subject,venue}).size,count)
    assert.equal(gcd(10009,count),1)
  }
}
function gcd(a,b){return b?gcd(b,a%b):a}
assert.equal(total,capacity)
assert(smallest>=10000)
assert(layers.subject.length<1009)
for(const filter of series){
  const d=deck(filter),again=deck(filter),seen=new Set()
  for(let i=0;i<10000;i++){
    const r=d.at(i)
    assert.deepEqual(r,again.at(i))
    if(filter.topic)assert.equal(subjects[r.subject].topic,filter.topic)
    if(filter.subject)assert.equal(r.subject,filter.subject)
    if(filter.venue)assert.equal(r.venue,filter.venue)
    seen.add(key(r))
  }
  assert.equal(seen.size,10000)
  assert.throws(()=>d.at(d.size))
  assert.throws(()=>d.at(-1))
  console.log(filter,d.size,seen.size)
}
assert.throws(()=>deck({subject:'basketball',venue:'bay'}))
assert.throws(()=>render({...deck().at(0),frame:'unexpected'}))
assert.throws(()=>render({...deck().at(0),venue:'beach'}))
console.log({capacity,smallest})
if(process.argv.includes('--data'))process.exit(0)
const browser=await chromium.launch()
try{
 const p=await browser.newPage()
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await p.goto(new URL('../../output/illustrations/index.html',import.meta.url).href)
 await p.waitForSelector('#cards button',{timeout:5000})
 const assets=new URL('../../output/illustrations/',import.meta.url)
 const files=readdirSync(assets,{recursive:true}).filter(file=>file.endsWith('.svg'))
 assert.equal(files.length,224+layers.subject.length)
 await p.evaluate(paths=>Promise.all(paths.map(path=>{
   const image=new Image()
   image.src=path
   return image.decode()
 })),files.map(file=>new URL(file,assets).href))
 console.log('Standalone SVGs',files.length)
 assert.equal(await p.locator('#cards button').count(),layers.subject.length)
 for(const width of [1440,390,320]){
   await p.setViewportSize({width,height:900})
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await p.evaluate(()=>Promise.all(Array.from(document.images,img=>{img.loading='eager';return img.decode()})))
   await p.screenshot({path:'output/illustrations/preview-'+width+'.jpg',quality:90})
 }
 const original=await p.locator('#hero').getAttribute('src')
 const file=await p.locator('#data').getAttribute('href')
 await p.click('#shuffle')
 await p.setInputFiles('#file',{name:'sample.json',mimeType:'application/json',buffer:Buffer.from(decodeURIComponent(file.split(',')[1]))})
 await p.getByText('已載入',{exact:true}).waitFor({timeout:4000})
 assert.equal(await p.locator('#hero').getAttribute('src'),original)
 await p.check('#keep')
 await p.click('#next')
 assert.equal(await p.inputValue('#venue'),'hoop')
 await p.selectOption('#subject','whale')
 assert(subjects.whale.sites.includes(await p.inputValue('#venue')))
 await p.fill('#search','籃球')
 assert(await p.locator('#cards button').count()>0)
 await p.locator('#cards button').first().click()
 for(const plane of planes){
   await p.selectOption('#export',plane)
   await p.evaluate(async()=>{const img=new Image();img.src=document.querySelector('#download').href;await img.decode()})
 }
 // Rasterize the same palette and orientation, so recoloring cannot satisfy uniqueness.
 await p.evaluate(()=>{
   const c=document.createElement('canvas')
   c.width=180;c.height=100
   const ctx=c.getContext('2d',{willReadFrequently:true})
   window.raster=async svg=>{
     const img=new Image()
     img.src='data:image/svg+xml,'+encodeURIComponent(svg)
     await img.decode()
     ctx.clearRect(0,0,c.width,c.height)
     ctx.drawImage(img,0,0,c.width,c.height)
     const bytes=ctx.getImageData(0,0,c.width,c.height).data
     let hash=2166136261,second=0
     for(const byte of bytes){hash=Math.imul(hash^byte,16777619);second=Math.imul(second,31)+byte|0}
     return hash+':'+second
   }
 })
 const rows=layers.subject.flatMap(subject=>subjects[subject].sites.map(venue=>deck({subject,venue}).at(0)))
 for(const attr of ['frame','sky','detail','horizon','palette','venue']){
   for(const v of layers[attr]){
     const r=rows.find(x=>attr==='venue'?x.venue===v:options(x.subject,x.venue)[attr].includes(v))
     rows.push({...r,[attr]:v})
   }
 }
 async function rasterize(recipes){
   const results=[]
   for(let i=0;i<recipes.length;i+=40){
     if(i && i%2000===0)console.log('Rasterized',i)
     const svg=recipes.slice(i,i+40).map(r=>render(r))
     results.push(...await p.evaluate(batch=>Promise.all(batch.map(window.raster)),svg))
   }
   return results
 }
 await rasterize(rows)
 const sheet=await browser.newPage({viewport:{width:1080,height:600}})
 const picks=['basketball','whale','reader','train','butterfly','rocket','band','tea','hikers','cook','lantern','sail']
 const posters=picks.map((subject,i)=>{
   const r=deck({subject,seed:37*i}).at(0)
   return '<img src="data:image/svg+xml,'+encodeURIComponent(render(r))+'">'
 })
 await sheet.setContent('<style>body{margin:0;display:grid;grid-template-columns:repeat(3,360px)}img{width:360px}</style>'+posters.join(''))
 await sheet.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
 await sheet.screenshot({path:'output/illustrations/collection.jpg',fullPage:true,quality:96})
 await sheet.close()
 console.log('Browser coverage',rows.length)
 if(process.argv.includes('--pixels') || process.argv.includes('--global-pixels')){
   const samples=process.argv.includes('--pixels')?[series[0],series[2]]:[series[0]]
   for(const filter of samples){
     const d=deck(filter)
     const pixels=await rasterize(Array.from({length:10000},(_,i)=>({...d.at(i),palette:'tide',facing:'east'})))
     console.log('Unique pixel checksums',filter,new Set(pixels).size)
     assert.equal(new Set(pixels).size,10000)
   }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
