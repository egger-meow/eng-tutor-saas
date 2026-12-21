// Build a portable catalogue. Map the original ES modules into the single HTML file.
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {subjects,layers,capacity,deck,render,options,planes} from './bank.mjs'
const dir=new URL('./',import.meta.url)
const out=new URL('../../output/illustrations/',dir)
mkdirSync(out,{recursive:true})
const imports={}
for (const file of readdirSync(dir)) {
  if (!file.endsWith('.mjs') || ['build.mjs','verify.mjs'].includes(file)) continue
  const source=readFileSync(new URL(file,dir),'utf8').replaceAll("from './","from 'pb/")
  imports['pb/'+file]='data:text/javascript;base64,'+Buffer.from(source).toString('base64')
}
const html=readFileSync(new URL('gallery.html',dir),'utf8')
  .replace('<!--modules-->','<script type="importmap">'+JSON.stringify({imports})+'</script>')
  .replace("from './bank.mjs'","from 'pb/bank.mjs'")
writeFileSync(new URL('index.html',out),html)
const catalog=Object.entries(subjects).map(([id,{topic,name,sites}])=>({id,topic,name,sites}))
writeFileSync(new URL('catalog.json',out),JSON.stringify({capacity,layers,catalog},null,2))
console.log(out.href, catalog.length, capacity)

// A usable set of individual transparent assets for layout tools, in one reference palette.
const rows=catalog.flatMap(({id,sites})=>sites.map(venue=>deck({subject:id,venue}).at(0)))
for(const plane of planes){
  const dir=new URL('layers/'+plane+'/',out)
  mkdirSync(dir,{recursive:true})
  const keys=plane==='grain'?['print']:layers[plane]
  for(const id of keys){
    if(plane==='detail' && id==='quiet')continue
    const r=rows.find(row=>{
      if(plane==='subject'||plane==='venue')return row[plane]===id
      return plane==='grain'||options(row.subject,row.venue)[plane].includes(id)
    })
    const svg=render({...r,[plane]:id,palette:'tide',facing:'east'},plane)
    writeFileSync(new URL(id+'.svg',dir),svg)
  }
}

const samples=new URL('examples/',out)
mkdirSync(samples,{recursive:true})
catalog.forEach(({id},i)=>{
  const recipe=deck({subject:id,seed:i*73}).at(0)
  writeFileSync(new URL(id+'.svg',samples),render(recipe))
})
