import {at,box,dot,group,oval,path,radial,repeat,star,stroke} from './ink.mjs'

const pair=art=>art+group('scale(-1 1)',art)
const skin='#ffbc83', brown='#c77751'
const glasses=pair(dot(-33,-8,26)+dot(-33,-8,21,'paper'))+box(-10,-11,20,5)
const bangs=path('M-87 0Q-109-108 0-113Q101-112 84 3L42-59 22-39 14-60Q-12-19-87 0Z')
const fringe=path('M-81-13L-99-73-62-70-50-114-18-90 24-126 34-93 92-97 78-17 47-51-42-44Z')
const long=box(-96,-97,192,212,'ink',74)
const bun=dot(62,-94,43)
const cap=path('M-88-47Q-58-161 53-112Q88-91 89-43Z','red')+box(-121,-59,203,20,'ink',10)+at(3,-85,star,1.15)
const chef=box(-73,-128,146,90,'paper')+repeat(3,i=>dot(i*58-58,-117-i%2*16,39,'paper'))+box(-73,-54,146,12,'red')
const hat=path('M-93-53L-59-123H52L88-54Z','gold')+box(-125,-62,250,21,'gold',9)+box(-85,-77,169,16,'red')
const phones=stroke('M-92-4Q-98-111 0-111Q98-111 92-4','mint',15)+pair(box(-114,-36,39,77,'ink',15)+box(-108,-28,21,60,'red',11))
const book=pair(path('M0 73Q-65 34-137 47V135H0Z')+path('M-6 80Q-65 47-129 56V126H-6Z','paper')+stroke('M-107 74L-32 91M-107 92L-42 106','mid',5)+dot(-115,113,14,skin))
function face({tone=skin,shirt='mint',hair=bangs,back='',accessory='',front='',specs=false}={}) {
  return back+path('M-110 133Q-100 43 0 43Q100 43 110 133Z')+path('M-99 125Q-85 54 0 55Q85 54 99 125Z',shirt)+
    path('M-37 65H37L0 105Z','paper')+pair(dot(-77,0,23)+dot(-77,0,16,tone))+
    oval(0,-16,87,94)+oval(0,-15,79,85,tone)+hair+(specs?glasses:'')+
    pair(dot(-33,-7,8)+dot(-35,-10,2,'paper'))+stroke('M-16 27Q0 42 16 27','ink',5)+accessory+front
}
const pairScene=(a,b)=>at(-65,26,a,.6,-8)+at(66,26,b,.6,8)
const school='campus library studio park'
const field='trail farm garden wild park'
const city='street campus market festival park'
const team='stadium track campus hoop park'
const child=face({hair:fringe,shirt:'red'})
const reader=face({back:long,specs:true,front:book})
const coach=face({hair:fringe,accessory:cap,shirt:'gold',tone:brown})
const guide=face({back:bun,specs:true,shirt:'red'})
const chefFace=face({accessory:chef,shirt:'paper'})
export const people={
  reader:['讀者',school,reader],
  student:['同學',school,child],
  teacher:['老師',school,guide],
  team:['隊友',team,pairScene(coach,child)],
  coach:['教練',team,coach],
  cook:['廚師','market cafe festival picnic',at(0,13,chefFace,.89)],
  farmer:['農夫',field,face({tone:brown,hair:fringe,accessory:hat,shirt:'mint'})],
  dj:['音樂人','stage festival studio cafe',face({accessory:phones,back:bun,shirt:'red'})],
  scientist:['科學家','lab museum campus observatory',face({tone:brown,specs:true,hair:fringe,shirt:'paper',front:box(51,80,19,51,'mint',9)+box(48,79,25,9)})],
  family:['親子共讀','library park cafe campus rooftop',at(-52,3,guide,.86)+at(65,51,reader,.6)],
  friends:['好朋友',city,pairScene(face({back:long,shirt:'gold'}),face({tone:brown,hair:fringe}))],
  band:['樂團','studio stage festival campus',at(0,-28,face({accessory:phones}),.61)+at(-84,55,child,.53)+at(84,55,guide,.53)],
}

// Small figures use a common foot anchor and can be reused at poster scale.
const head=dot(0,-104,16)+dot(-1,-103,12,skin)+path('M-17-103Q-15-132 9-119L17-109 0-111-12-98Z')
function figure(arms,legs,coat='red',extra='') {
  return stroke(legs,'ink',12)+stroke(arms,'ink',10)+stroke(arms,skin,6)+
    path('M-15-88H13L22-40H-19Z')+path('M-11-84H10L16-46H-14Z',coat)+head+extra
}
const stand='M-7-44L-12 0H-19M8-44L14 0H22'
const run=figure('M-9-78L-35-65-45-41M10-77L32-58 50-83','M-8-43L-23-19-50-26M9-43L32-29 48 0H55','gold')
const wave=figure('M-9-77L-24-49M11-76L31-87 35-114',stand)
const jump=figure('M-11-77L-36-111M13-77L42-109','M-8-45L-23-17-49-42M7-44L30-10 45-25','mint')
const scout=figure('M-10-75L-25-60-24-102M8-75L-17-103',stand,'gold',box(-38,-111,35,16)+box(-26,-118,17,10))
const read=figure('M-9-75L-34-60-18-53M9-75L34-60 18-53',stand,'mint',path('M-23-78L0-70 23-78V-52L0-45-23-52Z','paper'))
const point=figure('M-8-74L-31-48M9-76L56-88',stand,'paper')
const dancer=figure('M-10-78L-48-81M13-78L33-122','M-7-43L-16 0H-7M8-43L45-51 61-78','red')
const walk=figure('M-9-77L-35-52M9-77L38-50','M-9-43L-36-7-43-12M10-43L32 0H39','paper',box(-27,-86,19,36,'gold',5))
const motion=stroke('M-140-50H-65M-125-22H-78M-149 8H-102','paper',6)
export const actions={
  runner:['跑步','track campus stadium park trail',motion+at(5,112,run,1.98)],
  dance:['跳舞','stage campus festival park',at(0,119,dancer,1.95)+at(-78,-56,star,1.7)+at(114,76,star,1.4)],
  hikers:['健行','trail lake camp wild park',at(-60,115,walk,1.35)+at(47,117,scout,1.88)],
  cheer:['歡呼',team+' stage',at(-66,117,jump,1.45)+at(57,113,wave,1.8)+at(-91,-96,star,1.3)],
  race:['接力賽','track park campus stadium',at(-82,80,run,1.1)+at(28,121,run,1.77)+stroke('M97-14L129-55','red',12)],
  photographer:['攝影','wild trail lake harbor festival',at(13,118,scout,2)+at(-91,-92,star,2)],
  lesson:['一起學習',school,at(-62,105,point,1.7)+at(71,112,read,1.3)],
  farewell:['道別','rails terminal street harbor campus',at(-46,111,wave,1.82)+at(66,117,walk,1.24)],
}
const smallTree=box(-4,-58,8,58)+dot(0,-71,28,'mid')+dot(-9,-79,17,'mint')
const bench=box(-44,-29,88,10)+box(-34,-21,7,21)+box(28,-21,7,21)
const bike=pair(dot(-29,-22,23)+dot(-29,-22,18,'paper'))+stroke('M-29-22L-12-53H19L0-22H-29M29-22L15-64H26M0-22L-19-63','ink',5)
export const details={
  quiet:'', wave, run, jump, scout, read, point, dancer, walk,
  chat:at(-23,0,point,.8)+at(28,0,wave,.7),
  stroll:at(-22,-4,walk,.65)+at(23,0,walk,.9),
  cycle:bike,
  rest:bench+at(0,-28,read,.63),
  sapling:smallTree,
  sign:box(-4,-98,8,98)+path('M-47-91H33L51-74 33-57H-47Z')+box(-34,-79,58,9,'gold'),
  parcel:box(-39,-61,78,61)+box(-33,-55,66,49,'gold')+box(-6,-56,12,52,'red')+at(18,-30,star,.65),
}
