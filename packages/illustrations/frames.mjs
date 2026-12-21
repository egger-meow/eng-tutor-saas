import {at,box,dot,group,oval,path,radial,repeat,star,stroke} from './ink.mjs'

const leaf = path('M0 0Q-42-61 0-105Q42-61 0 0')+stroke('M0 0V-79','mid',2)
const sprig=repeat(5,i=>at(0,0,leaf,.9+i%2*.3,i*33-56))
const blades=repeat(12,i=>at(i*12,0,path('M0 0L-10-85 10 0Z'),.35+i%5*.16,i*7-45))
const flower=radial(7,oval(0,-16,10,18,'gold'))+dot(0,0,11)
const reeds=repeat(6,i=>at(i*18,0,box(-2,-90,4,90)+box(-7,-116,14,48,'ink',7),.65+i%3*.21,i*11-15))
const rock=path('M-50 0L-33-42 9-53 53-12 58 0Z')+path('M-33-42L9-53 30-32 4-37Z','mid')
const corner=path('M0 400V254Q46 337 194 400Z')
const swoop=path('M0 303Q139 416 387 351L0 402Z')
const lights=repeat(8,i=>at(24+i*38,357+Math.sin(i)*12,dot(0,0,6,'gold')+at(0,0,star,.62)))
const railing=repeat(6,i=>box(i*54,324,12,76))+box(0,314,286,16)
const rib=repeat(11,i=>at(i*25,0,path('M-40 0L-9-40H6L-25 0Z','gold')))
const wave=path('M0 306Q60 394 215 305Q180 355 316 343L316 400H0Z')+path('M0 340Q74 393 185 333Q116 391 0 356Z','mint')
const two=(left,right=left)=>left+group('translate(720 0) scale(-1 1)',right)
export const frames={
  fern: two(at(12,389,sprig,1.42)+at(146,400,sprig,.72),at(0,402,sprig,.94)),
  grass: two(at(10,395,blades,1.42)+at(204,408,blades,.84),at(0,400,blades,.83)),
  blooms: two(at(22,387,sprig)+at(52,343,flower)+at(109,370,flower,.7),at(17,375,flower,.85)),
  bank: two(at(58,390,reeds,1.31)+at(224,400,reeds,.61),at(2,400,reeds,.67)),
  stones: two(at(12,397,rock,2)+at(135,405,rock,1.4)+at(226,403,rock),at(0,400,rock,1.7)),
  ribbon: two(swoop+at(0,20,swoop.replace('ink','red')),corner),
  rail: two(railing,at(0,240,railing,.4)),
  firefly: swoop+lights+at(0,393,sprig,.73),
  finish: at(0,398,rib)+group('translate(720 0) scale(-1 1)',at(0,398,rib,.41)),
  eddy: two(wave,at(0,241,wave,.4)),
  shade: two(corner+at(0,53,corner.replace('ink','mid')),corner),
  tape: path('M0 320L330 400H0Z','gold')+path('M0 349L248 400H0Z','red')+path('M720 301L568 400H720Z','gold'),
  hedge: two(repeat(6,i=>dot(i*53,396,86-i*10)),at(0,400,sprig,.81)),
  pennant: repeat(7,i=>at(i*48,310+i*10,path('M0 0L42 9 8 60Z',i%2?'gold':'red')))+stroke('M0 310L340 381','ink',5),
  speed: repeat(7,i=>at(0,310+i*13,path('M0 0L'+(120+i*31)+' 5 0 11Z',i%2?'paper':'ink'))),
  sparkle: repeat(11,i=>at(i*32,315+(i*29)%76,star,.56+i%4*.34))+at(682,365,star,1.8),
}
