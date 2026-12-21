import {at,box,dot,group,oval,path,radial,repeat,star,stroke} from './ink.mjs'

const tale='library stage studio museum fair'
const quest='camp trail lake wild museum'
const pair=art=>art+group('scale(-1 1)',art)
const gem=path('M-134-37L-69-108H69L134-37 0 121Z')+path('M-121-35L-64-99H64L121-35 0 106Z','mint')+
  path('M-121-35H121L60-99 0-35-60-99Z','paper')+path('M-49-35H49L0 106Z','mid')+at(65,-49,star,2)
const flame=path('M-68 80Q-125 25-55-60Q-59-19-29-14Q12-76-17-137Q91-74 66 7L104-22Q128 85 31 119Q-24 132-68 80Z','red')+
  path('M-51 75Q-77 29-25 8L-17 44 27-46Q88 86 18 110Q-29 118-51 75Z','gold')
export const tales={
  treasure:['寶藏',quest+' beach',box(-129,-98,258,154,'ink',43)+box(-120,-89,240,138,'red',37)+repeat(5,i=>dot(i*48-96,-12,31,'gold'))+box(-135,-13,270,131)+box(-124,-2,248,107,'red')+pair(box(-109,-2,23,107,'gold'))+box(-30,-19,60,66,'gold',5)+dot(0,9,12)+box(-6,9,12,24)+at(43,-67,star,1.5)],
  gem:['寶石',quest+' stage',gem],
  crown:['王冠',tale,at(0,0,path('M-141-81L-62-32 0-123 62-32 141-81 103 96H-103Z')+path('M-128-62L-59-18 0-105 59-18 128-62 95 85H-95Z','gold')+box(-109,52,218,10)+at(0,12,gem,.27)+pair(dot(138,-81,15,'red'))+dot(0,-116,16,'red'),1,-10)],
  magic:['魔法',tale+' wild',at(0,0,box(-14,-67,28,226)+box(-7,39,14,108,'paper')+at(0,-64,radial(5,path('M-28-17L0-87 28-17Z','gold'))+dot(0,0,37,'gold')+at(0,0,star,2)),1,37)+at(-69,-87,star,1.7)+at(-5,89,star,1.3)+at(137,12,star,1.5)],
  ghost:['幽靈',tale+' camp',path('M-109 109V-14C-109-161 109-161 109-14V109L55 79 0 121-55 79Z')+path('M-99 91V-14C-99-147 99-147 99-14V91L55 67 0 108-55 67Z','paper')+pair(oval(-37,-29,14,25))+oval(0,27,17,23)],
  ufo:['飛碟',tale+' observatory',at(0,0,dot(0,0,94)+dot(0,0,85,'mint')+oval(0,-27,54,47,'paper')+pair(oval(-21,-30,12,18))+oval(0,26,159,58)+oval(0,23,149,47,'mid')+repeat(5,i=>dot(i*57-114,20+(2-Math.abs(i-2))*7,13,'gold')),1,-15)+at(-97,-89,star,1.4)],
  fire:['營火','camp lake wild trail',pair(stroke('M-94 116L94 67','ink',26))+at(0,-11,flame,.91)],
  puzzle:['拼圖','library cafe campus museum studio',at(0,0,path('M-96-86H-28A37 37 0 1 1 28-86H96V-32A37 37 0 1 1 96 24V99H25A38 38 0 1 0-25 99H-96V24A37 37 0 1 0-96-32Z','gold')+at(6,-12,star,2.5),.96,17)],
  castle:['城堡',tale+' wild',pair(box(-128,-54,83,165)+box(-120,-46,67,145,'paper')+path('M-141-55L-87-129-33-55Z','red')+box(-96,-27,19,44,'mid',9))+box(-59,-26,118,137)+box(-49,-17,98,117,'gold')+box(-29,28,58,84,'ink',29)+box(-62,86,124,26)+box(-4,-124,8,109)+path('M3-124L61-102 3-76Z','red')],
  dragon:['小龍',tale+' wild',pair(path('M-79-41L-109-130-36-76Z','gold')+path('M-76-43L-146-64-114 8-143 26-64 78Z','red'))+oval(0,0,105,103)+oval(0,0,95,94,'mint')+pair(dot(-38,-23,23,'paper')+dot(-36,-19,12))+oval(0,54,89,56)+oval(0,54,81,48,'gold')+pair(dot(-27,43,10))+stroke('M-36 67Q0 86 36 67','ink',6)],
}
