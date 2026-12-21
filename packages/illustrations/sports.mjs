import {at,box,dot,group,oval,path,radial,repeat,star,stroke} from './ink.mjs'

const ball=(color,lines)=>dot(0,0,119)+dot(0,0,111,color)+lines+
  group('',path('M-109-23A111 111 0 0 0 109 23Q-18 141-109-23'),.21)+
  stroke('M-83-45Q-60-88-11-94','paper',8)
const pentagon=path('M0-42L41-13 26 34H-26L-41-13Z')
const wheel=dot(0,0,54)+dot(0,0,45,'paper')+radial(12,stroke('M0 0V-46','mid',2))+dot(0,0,7)
const racket=oval(0,-47,81,95)+oval(0,-47,71,84,'paper')+

  repeat(9,i=>{
    const x=(i-4)*15, h=Math.round(81*Math.sqrt(1-(x/71)**2))
    return at(0,-47,stroke('M'+x+' '+(-h)+'v'+2*h+'M'+(-h*.84)+' '+x+'h'+h*1.68,'mid',2))
  })+stroke('M-39 33L0 87 39 33M0 74V151','ink',13)+box(-13,82,26,74,'red',7)
const trophy=stroke('M-75-84H-119Q-119 10-49 2M75-84H119Q119 10 49 2','ink',13)+
  box(-14,11,28,88)+path('M-89-111H89Q86 47 0 47Q-86 47-89-111Z')+
  path('M-79-101H79Q70 34 0 34Q-70 34-79-101Z','gold')+path('M-68-98H-39L-18 13Q-57-10-68-98','paper')+
  at(16,-43,star,2)+box(-64,80,128,36,'ink',6)+box(-41,89,82,16,'gold')
const lace=stroke('M-48 0H48','paper',8)+repeat(7,i=>box(i*15-48,-14,6,28,'paper',2))
const bat=box(-22,-147,44,184,'ink',21)+box(-14,-139,28,163,'gold',14)+box(-10,5,20,124)+box(-19,118,38,14,'ink',6)
const baseball=ball('paper',radial(2,stroke('M-68-89Q16 0-68 89','red',6)+repeat(11,i=>at(-26-(i-5)**2*1.38,(i-5)*16,stroke('M-8-5L8 5','red',4),1,(i-5)*8))))
export const sports={
  basketball: ['籃球','hoop stadium campus park rooftop',at(0,0,ball('red',stroke('M-110 0H110M0-110V110M-76-82Q-8 0-76 82M76-82Q8 0 76 82','ink',8)),1,-23)],
  soccer: ['足球','goal campus park beach',at(0,0,ball('paper',pentagon+radial(5,stroke('M0-29V-96','ink',5)+at(0,-104,pentagon,.68,180))),.96,14)],
  volleyball: ['排球','net beach campus stadium',ball('paper',radial(3,path('M0 0Q53-50 39-104L84-73Q74-26 0 0','gold')+stroke('M0 0Q53-50 39-104M0 0Q74-26 84-73M39-104Q-39-87-84-73','ink',5)))],
  tennis: ['網球','net park stadium campus',at(-35,-2,racket,.87,34)+at(64,58,ball('mint',radial(2,stroke('M-91-63Q-17 0-91 63','paper',10))),.54,-24)],
  baseball: ['棒球','stadium campus park track',at(-35,-4,bat,1,31)+at(43,42,baseball,.71,23)],
  rugby: ['橄欖球','stadium campus park goal',at(0,0,oval(0,0,152,83)+oval(0,0,142,73,'red')+radial(2,stroke('M-86-54Q-69 0-86 54','paper',15))+lace,1,-32)],
  badminton: ['羽球','net stadium campus park',at(-45,-6,racket,.85,27)+at(72,49,dot(0,34,33)+path('M-30 28L-65-78H65L30 28Z')+repeat(5,i=>at((i-2)*21,-62,oval(0,0,12,26,'paper')+box(-3,0,6,76,'paper'),1,(i-2)*11))+box(-30,14,60,10,'gold'),.92,24)],
  tabletennis: ['桌球','campus stadium net park',at(-23,-13,box(-22,33,44,131,'ink',10)+box(-12,71,24,82,'gold')+oval(0,-28,94,106)+oval(0,-28,84,96,'red')+box(-63,37,126,11),.92,32)+dot(85,73,41)+dot(85,73,33,'paper')],
  bowling: ['保齡球','fair festival campus',ball('mid',dot(-32,-41,16)+dot(14,-56,16)+dot(15,-5,19)+at(53,42,star,1.4))],
  golf: ['高爾夫球','park garden trail',at(0,-22,ball('paper',repeat(6,i=>at(0,i*27-70,repeat(5,j=>dot(j*30-60+i%2*9,0,9,'mint'))))),.84)+path('M-43 71H43L14 92 6 134H-6L-14 92Z')],
  cycling: ['自行車','track park street trail campus river',at(-86,50,wheel)+at(89,50,wheel)+stroke('M-86 50L-37-37 0 50H-86M0 50L58-38H-37L-47-61M89 50L51-70H76M-70-63H-30','ink',11)+stroke('M-86 50L-37-37 0 50H-86M0 50L58-38H-37','red',5)+dot(0,50,15)],
  skate: ['滑板','park street campus track',at(0,0,dot(-85,41,23)+dot(85,41,23)+dot(-85,41,10,'gold')+dot(85,41,10,'gold')+path('M-153-42Q-108-13-83-16H83Q108-13 153-42Q155 20 93 22H-93Q-155 20-153-42Z')+box(-99,-6,198,17,'red',8),1,-34)],
  medal: ['獎牌','track campus stadium stage goal net',path('M-104-126H-43L36 14H-29Z')+path('M104-126H43L-36 14H29Z','red')+dot(0,42,87)+dot(0,42,78,'gold')+dot(0,42,62,'red')+dot(0,42,55,'gold')+at(0,42,star,3)],
  cup: ['冠軍獎盃','stadium track campus stage hoop goal net',trophy],
  archery: ['射箭','park campus stadium camp',repeat(6,i=>dot(0,0,118-i*19,['ink','paper','mid','red','paper','gold'][i]))+stroke('M0 0L118-120','ink',9)+path('M79-80L76-115 114-138 110-107 149-108 116-76Z')],
  swimming: ['泳鏡','lake beach river bay',at(0,0,stroke('M-102 4Q-177-109 0-87Q177-109 102 4M-38 17H38','ink',18)+repeat(2,i=>at(i*132-66,20,oval(0,0,65,58)+oval(0,0,54,46,'gold')+oval(0,0,46,38,'mid')+stroke('M-24 1L-6-18M-10 14L16-12','paper',7))),1,-15)],
}
