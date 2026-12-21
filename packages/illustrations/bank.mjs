import {at,box,colors,group,oval,paint,path} from './ink.mjs'
import {skies,horizons} from './landscape.mjs'
import {venues} from './venues.mjs'
import {frames} from './frames.mjs'
import {sports} from './sports.mjs'

import {animals,nature} from './field.mjs'
import {learning,technology,culture} from './workshop.mjs'
import {transport,food,life} from './town.mjs'
import {people,actions,details} from './people.mjs'
import {tales} from './tales.mjs'
export const topics = {運動:sports,動物:animals,自然探險:nature,學習:learning,科技:technology,藝文:culture,交通旅行:transport,飲食:food,日常:life,人物:people,活動:actions,故事:tales}
export const subjects = Object.fromEntries(Object.entries(topics).flatMap(([topic,items])=>
  Object.entries(items).map(([id,[name,sites,art]])=>[id,{topic,name,sites:sites.split(' '),art}])))
const water = 'bay harbor beach lake river'.split(' ')
const built = 'street rails terminal rooftop lab studio library cafe museum stage'.split(' ')
const dry = ['desert','dunes']
export const layers={sky:Object.keys(skies), horizon:Object.keys(horizons), venue:Object.keys(venues),
  detail:Object.keys(details),subject:Object.keys(subjects), frame:Object.keys(frames), palette:Object.keys(colors), facing:['east','west']}

function allowed(key,list) {
  if (!list.includes(key)) throw new RangeError('Incompatible illustration layer: '+key)
  return key
}
export function options(subject,venue) {
  const sites=subjects[allowed(subject,layers.subject)].sites
  allowed(venue,sites)
  allowed(venue,layers.venue)
  const wet=water.includes(venue)
  const indoor=built.includes(venue)
  return {...layers,venue:sites,
    horizon:layers.horizon.filter(h=>wet ? !dry.includes(h) : h!=='port'),
    frame:layers.frame.filter(f=> (wet || !['eddy','bank'].includes(f)) &&
      (!indoor || !['grass','hedge','stones','fern','blooms'].includes(f)))}
}

// One round visits every subject once. Interleave sites before advancing within a site.
// No replacement, no unbounded history and no implicit rollover.
const slots = layers.subject.map(subject=>subjects[subject].sites.map(venue=>{
  const choices=options(subject,venue)
  const count=choices.detail.length*choices.sky.length*choices.frame.length*choices.horizon.length
  return {subject,venue,choices,count}
}))
export const capacity = slots.flat().reduce((sum,s)=>sum+s.count,0)

function pick({subject,venue,choices,count},index,seed) {
  // Coprime stride traverses a finite mixed-radix space exactly once.
  let n=(index*10009+seed)%count
  const take=list=>{
    const v=list[n%list.length]
    n=Math.floor(n/list.length)
    return v
  }
  return {subject,venue,detail:take(choices.detail),sky:take(choices.sky),horizon:take(choices.horizon),frame:take(choices.frame),
    palette:layers.palette[(index*7+seed)%layers.palette.length],facing:layers.facing[(Math.floor(index/3)+seed)%2]}
}
export function deck({subject,topic,venue,seed=0}={}) {
  if (!Number.isSafeInteger(seed) || seed<0 || seed>0xffffffff) throw new RangeError('Invalid seed')
  const pool=slots.map(row=>row.filter(s=>(subject===undefined || subject===s.subject) &&
    (topic===undefined || topic===subjects[s.subject].topic) && (venue===undefined || venue===s.venue))).filter(row=>row.length)
  if (!pool.length) throw new RangeError('No matching illustration')
  // Stop at the first exhausted site to maintain a balanced round robin.
  const size=Math.min(...pool.map(row=>row.length*Math.min(...row.map(s=>s.count))))*pool.length
  return {size,at(i){
    if (!Number.isSafeInteger(i) || i<0 || i>=size) throw new RangeError('Outside deck')
    const j=((i%pool.length)*1009+seed)%pool.length
    const row=pool[j]
    const turn=Math.floor(i/pool.length)
    const k=(turn+j+seed)%row.length
    return pick(row[k],Math.floor(turn/row.length),seed+j*317+k*107)
  }}
}

const defs=`<defs>
<linearGradient id="air" x2="0" y2="1"><stop stop-color="sky"/><stop offset="1" stop-color="glow"/></linearGradient>
<pattern id="print" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="2" cy="2" r="1.05" fill="ink"/></pattern>
</defs>`

export const planes=['sky','horizon','venue','detail','subject','frame','grain']
export function render(recipe,only) {
  const {subject,venue,sky,horizon,frame,palette,facing,detail}=recipe
  const choices=options(subject,venue)
  for (const [key,list] of Object.entries(choices)) allowed(recipe[key],list)
  if (only!==undefined) allowed(only,planes)
  const art={
    sky:box(0,0,720,260,'url(#air)')+skies[sky],
    horizon:horizons[horizon],
    venue:venues[venue]+path('M0 308L720 288V400H0Z','mid')+
      path('M0 335L720 296V400H0Z')+path('M0 350L720 300V400H0Z','far'),
    detail:detail==='quiet'?'':oval(205,317,49,5)+at(205,315,details[detail],.87),
    subject:oval(489,363,147,10)+at(493,222,facing==='west'?group('scale(-1 1)',subjects[subject].art):subjects[subject].art),
    frame:frames[frame],
    grain:group('',box(0,0,720,400,'url(#print)'),.21),
  }
  const scene=only===undefined?planes.map(key=>art[key]).join(''):art[only]
  return paint('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 400" stroke-linecap="round" stroke-linejoin="round">'+
    defs+(facing==='west'?group('translate(720 0) scale(-1 1)',scene):scene)+'</svg>',palette)
}
