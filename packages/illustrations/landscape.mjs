import {at,box,dot,group,oval,path,radial,repeat,star,stroke} from './ink.mjs'

const cloud = path('M-112 0L-52-7Q-43-24-23-18C-9-57 34-55 41-22Q68-30 77-9L124-5 50 0Z','paper')
const birds = repeat(5,i=>at(i*34,i%3*12,stroke('M-12-5Q-4-5 0 2Q4-5 12-5','ink',3),1-i*.1))
const sun = (x,y,r)=>dot(x,y,r,'gold')+dot(x,y,r*.82,'paper')
const stars = repeat(26,i=>at(i*167%720,12+i*79%136,star,.24+i%5*.12))
const streaks = repeat(10,i=>at(i*151%700,i*67%150,oval(0,0,18+i*5,1.6,'paper')))
export const skies = {
  trade: sun(290,99,76)+at(80,97,cloud)+at(590,63,cloud,1.4)+at(318,66,birds),
  flare: at(180,140,group('',radial(13,path('M0 0L-48-620H48Z','glow')),.55))+sun(180,140,115),
  crescent: stars+dot(225,84,46,'paper')+dot(243,69,42,'sky')+at(500,126,cloud,1.3),
  vapor: streaks+sun(445,90,64)+at(350,114,cloud)+at(32,62,birds),
  meteor: stars+repeat(5,i=>at(82+i*125,50+(i*47)%85,path('M0 0L155-75 4 5Z','paper')+dot(0,3,4,'paper'))),
  breeze: at(260,84,birds,1.5)+at(70,117,cloud,1.45)+at(580,86,cloud,2)+at(380,132,cloud,.8),
  vinyl: dot(290,119,105,'red')+repeat(9,i=>box(166,87+i*15,248,i+1,'glow'))+at(36,66,birds),
  halo: repeat(6,i=>dot(530,133,205-i*31,['far','sky','mint','glow','gold','paper'][i]))+at(128,93,cloud),
  kite: sun(480,118,93)+at(115,105,cloud)+stroke('M248 58Q330 70 290 132T370 193','ink',2)+path('M204 49L238 19 263 67 219 80Z','red')+path('M204 49L238 19 219 80Z','gold'),
  shower: group('',repeat(60,i=>at(i*73%755,i*39%200,stroke('M0 0l-15 29','paper',2))),.58)+at(260,35,cloud,1.6)+at(586,94,cloud),
  orbit: stars+at(277,94,dot(0,0,56,'gold')+path('M-115 0Q0 30 115 0Q0 56-115 0','paper'),1,-18),
  beam: path('M295 0L0 214V111L189 0ZM338 0L115 222H295L369 0ZM503 0L680 216H720V115L552 0Z','glow')+at(380,62,birds),
  lanterns: stars+repeat(10,i=>at(i*79,25+(i*47)%106,box(-9,-12,18,24,'gold',6)+box(-5,10,10,5,'red')+dot(0,4,4,'paper'),.55+i%4*.19)),
  balloon: at(530,87,cloud,1.6)+repeat(3,i=>at(112+i*105,113-i%2*58,oval(0,0,32,36,'red')+oval(0,0,16,36,'gold')+box(-8,37,16,11),.6+i*.22)),
  aurora: stars+path('M0 112Q180-62 364 71T720 7V52Q571 181 359 94T0 148','mint'),
  flock: sun(126,77,59)+at(67,55,birds)+at(376,105,birds,1.6)+at(630,145,cloud),
}
const ridge = (d,c='far')=>path('M0 265V'+d+'V265Z',c)
export const pine = path('M0-100L-21-54H-13L-32-22H-22L-40 0H40L22-22H32L13-54H21Z','mid')+box(-4,-15,8,28,'mid')
const town = (n,h)=>repeat(n,i=>{
  const w=Math.ceil(720/n)
  const y=220-(i*47%h)
  return box(i*w,y,w+1,260-y,'far')+box(i*w+5,y-8,w/2,12,'far')+repeat(4,j=>box(i*w+6,y+7+j*12,w*.48,4,'glow'))
})
const turbines=repeat(5,i=>at(53+i*153,152+i%2*20,box(-3,0,6,95,'mid')+radial(3,path('M0 0L-6-19 0-64 4-15Z','paper'))+dot(0,0,5,'mid'),.78+i%3*.1,i*0))
const hills=ridge('194Q148 98 343 184T720 169')
const peaks=ridge('171L132 84 249 192 378 95 486 158 582 72 720 175')
export const horizons = {
  alps: peaks+path('M69 126L132 84 188 136 129 110 113 124 115 112ZM325 135L378 95 415 117 377 111ZM518 124L582 72 646 120 580 99 549 122 551 105Z','paper'),
  downtown: town(26,116),
  valley: hills+ridge('166Q229 272 470 179T720 186','mid'),
  woods: hills+repeat(23,i=>at(i*33,244,pine,.48+i*31%74/100)),
  grid: hills+turbines,
  desert: ridge('179H58L72 113 149 108 172 184 260 197 303 134 351 133 368 183 509 163 540 85 609 102 642 164 720 180')+ridge('206L346 178 720 210','mid'),
  oldtown: town(18,58)+repeat(18,i=>at(i*40,220-(i*47%58),path('M-5 0L20-21 45 0Z','mid'))),
  bridge: hills+stroke('M0 146Q70 199 133 103Q343 295 564 103Q648 199 720 146M0 203H720','mid',6)+repeat(2,i=>box(127+i*431,92,13,165,'mid'))+repeat(20,i=>box(136+i*22,110+Math.round(89*Math.sin(i*Math.PI/19)),2,96,'mid')),
  forest: repeat(19,i=>at(40*i,238,box(-4,-53,8,82,'mid')+dot(0,-60,38,i%3?'far':'mid'),.76+i%5*.16)),
  dunes: ridge('172Q89 142 320 182T720 126')+ridge('219Q190 183 252 200T720 180','mid')+path('M264 168Q510 134 568 180Q460 155 264 168','gold'),
  castle: hills+repeat(6,i=>at(62+110*i,175-i%3*28,box(-21,0,42,135,'mid')+path('M-27 0L0-43 27 0Z','red')+box(-4,13,8,20,'gold',4))),
  port: ridge('212H720')+repeat(7,i=>at(44+i*108,213,path('M-35-13H36L26 0H-21Z','mid')+path('M-4-92V-18H-31ZM1-67L31-18H1Z','paper'),.58+i%3*.22)),
  viaduct: hills+box(0,149,720,14,'mid')+repeat(10,i=>at(i*80,158,path('M-40 0H40V88H32V46A32 32 0 0 0-32 46V88H-40Z','mid'))),
  suburbs: peaks+town(23,51),
  terraces: hills+repeat(4,i=>at(0,i*19,path('M0 151Q150 121 343 176T720 146V165Q569 234 343 195T0 170Z',i%2?'mint':'mid'))),
  skyline: town(14,95)+at(177,218,path('M-20 0L-11-96H-6L0-146 6-96H11L20 0Z','mid')+box(-20,-81,40,10,'mid')),
}
