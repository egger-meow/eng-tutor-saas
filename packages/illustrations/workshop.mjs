import {at,box,dot,group,oval,path,radial,repeat,star,stroke} from './ink.mjs'

const pair=art=>art+group('scale(-1 1)',art)
const school='campus library studio rooftop cafe'
const arts='studio museum campus festival stage'
const science='lab observatory museum campus'
const music='stage campus festival studio park'
const book=box(-94,-122,188,244,'ink',13)+box(-83,-111,166,222,'red',7)+box(-67,-111,8,208)+box(-80,81,164,30,'paper',6)+box(-40,-71,97,56,'paper',4)+box(-28,-58,70,7)+box(-28,-43,42,7)
const paper=box(-94,-122,188,244,'ink',8)+box(-85,-113,170,226,'paper',4)
const lines=repeat(4,i=>box(-61,i*24-27,i===3?82:119,7,'mid',3))
const pencil=box(-19,-122,38,208,'ink',6)+box(-12,-114,24,188,'gold')+box(-12,-114,24,23,'red')+box(-12,-91,24,9)+path('M-19 81H19L0 130Z')+path('M-12 82H12L0 107Z','paper')
const screen=box(-134,-99,268,173,'ink',15)+box(-124,-89,248,151,'mint',8)
const keys=repeat(9,i=>box(i*27-120,-39,24,106,'paper',3)+(i%3?box(i*27-127,-40,14,65):''))
const control=box(-12,-34,24,68,'ink',3)+box(-34,-12,68,24,'ink',3)
const reel=dot(0,0,60)+dot(0,0,52,'paper')+radial(5,dot(0,-31,14))+dot(0,0,7)
const glass=dot(0,0,85)+dot(0,0,75,'paper')+dot(0,0,65,'mint')+path('M-52 1L-9-53H14L-46 21ZM-29 30L17-34 23-25-21 37Z','paper')
const ribbon=path('M-14-106H14V16L0 0-14 16Z','red')
export const learning={
  notebook:['筆記本',school,at(0,0,book,1,-12)],
  reading:['閱讀',school+' park',pair(path('M0-79Q-53-124-140-91V96Q-57 72 0 114Z')+path('M-6-72Q-50-110-131-84V79Q-61 56-6 98Z','paper')+repeat(5,i=>at(0,i*23,stroke('M-111-54Q-61-66-25-45','mid',5))))+at(49,18,ribbon,.81)],
  homework:['作業',school,at(-20,-4,paper+lines+box(-60,-83,63,27,'gold'),.94,-13)+at(78,12,pencil,1,27)],
  backpack:['書包','campus park trail street rails',box(-45,-130,90,60,'ink',25)+box(-33,-118,66,44,'paper',16)+box(-116,-7,232,117,'ink',22)+box(-97,-101,194,223,'ink',52)+box(-87,-91,174,203,'red',45)+box(-67,10,134,85,'ink',17)+box(-59,18,118,69,'gold',11)+box(-58,34,116,7)+box(22,34,12,29)+at(0,-41,star,2)],
  ruler:['尺與鉛筆',school,at(-21,0,box(-33,-141,66,282,'ink',5)+box(-25,-133,50,266,'gold')+repeat(17,i=>box(-25,-120+i*15,i%4?15:29,4)),1,-31)+at(36,0,pencil,1,28)],
  clock:['時間管理',school+' rails',pair(at(-83,-87,oval(0,0,55,29),1,-44)+at(-71,94,box(-10,-22,20,53,'ink',6),1,31))+dot(0,0,113)+dot(0,0,103,'red')+dot(0,0,91,'paper')+radial(12,box(-3,-84,6,16))+stroke('M-43-19L0 0 25-58','ink',10)+dot(0,0,11,'red')],
  globe:['地理',school+' museum',box(-72,111,144,17)+box(-8,79,16,44)+at(0,-17,dot(0,0,109)+dot(0,0,100,'mint')+path('M-92-28L-57-78-18-81 8-41-14-10-44-14-41 12-68 25ZM-44 17L1 11 23 32-14 84-31 59ZM29-71L89-28 66 5 18-5Z','mid')+stroke('M0-99V99M-98 0H98M0-99Q-122 0 0 99Q122 0 0-99','paper',3),.95,23)],
  graduate:['畢業','campus stage library museum',box(-88,-24,176,113,'ink',30)+box(-74,32,148,38,'mid',12)+path('M-155-34L0-115 155-34 0 47Z')+path('M-138-34L0-104 138-34 0 34Z','mid')+stroke('M0-37L115-8V76','gold',8)+dot(0,-37,12,'gold')+path('M99 101L115 52 131 101Z','gold')],
  letter:['信件',school+' street',at(0,0,box(-139,-92,278,184,'ink',14)+box(-130,-83,260,166,'paper',8)+stroke('M-125 79L-28-8M125 79L28-8')+path('M-133-84H133L0 23Z','gold')+stroke('M-133-84L0 23 133-84','ink',7)+dot(0,19,32,'red')+star,1,-13)],
  quiz:['測驗',school,at(0,0,paper+repeat(3,i=>at(0,67*i-65,box(-65,-14,32,32)+box(-60,-9,22,22,'paper')+box(-15,-5,76,10,'mid')+stroke('M-60-3L-48 9-26-22','red',7))),1,9)],
}
export const technology={
  microscope:['顯微鏡',science,stroke('M-26-62C128-121 124 109-4 92H-54M-84 108H90M-110 40H3','ink',22)+at(-39,-54,box(-25,-81,50,146)+box(-17,-55,34,80,'gold')+box(-34,-91,68,19)+box(-35,21,70,19),1,27)+dot(1,-65,27)+dot(1,-65,18,'red')],
  chemistry:['化學實驗',science,path('M-40-120H40V-38L122 84Q140 127 91 127H-91Q-140 127-122 84L-40-38Z')+path('M-30-108H30V-33L112 86Q124 117 91 117H-91Q-124 117-112 86L-30-33Z','paper')+path('M-56 17Q0-5 56 17L107 90Q113 111 90 111H-90Q-113 111-107 90Z','mint')+box(-54,-126,108,19)+dot(-28,66,17,'paper')+dot(12,33,9,'paper')+dot(3,-22,12,'mid')+dot(-9,-60,7,'mid')],
  atom:['原子',science,radial(3,'<ellipse rx="48" ry="130" fill="none" stroke="ink" stroke-width="8"/>'+dot(0,-128,14,'gold'))+dot(0,0,33)+dot(0,0,26,'red')],
  rocket:['太空火箭',science+' terminal',at(0,-6,path('M-43 7L-86 96 0 76 86 96 43 7Z','red')+path('M-29 75L0 161 29 75Z','gold')+path('M-40 82Q-74-72 0-146Q74-72 40 82Z')+path('M-32 72Q-64-66 0-132Q64-66 32 72Z','paper')+path('M-34-71Q-21-113 0-132Q21-113 34-71Z','red')+dot(0,-17,32)+dot(0,-17,24,'mint')+box(-39,48,78,15,'red'),1,32)],
  robot:['機器人',science+' studio stage',box(-6,-120,12,52)+dot(0,-114,17,'red')+box(-78,13,156,111,'ink',21)+box(-65,44,130,68,'gold',8)+pair(box(-115,39,31,61,'ink',13)+box(-135,-49,270,62,'ink',13))+box(-112,-88,224,138,'ink',30)+box(-102,-78,204,118,'paper',23)+box(-87,-61,174,73,'ink',25)+pair(dot(-45,-26,16,'mint'))+stroke('M-22 67H22M-22 85H22','red',8)],
  laptop:['程式設計',school+' lab',screen+path('M-133 67H133L154 106H-154Z')+box(-123,81,246,10,'paper')+stroke('M-44-43L-85-15-44 13M44-43L85-15 44 13M17-61L-17 31','ink',12)],
  controller:['電玩','studio cafe campus festival stage',at(0,0,path('M-155 80Q-140-90-90-90H90Q140-90 155 80Q138 141 66 56H-66Q-138 141-155 80Z')+path('M-144 79Q-128-80-90-80H90Q128-80 144 79Q128 116 69 44H-69Q-128 116-144 79Z','paper')+at(-76,-19,control)+at(77,-19,radial(4,dot(0,-27,11,'red')))+dot(0,5,13),.96,-12)],
  search:['探索',science+' library trail garden',at(-31,-32,stroke('M43 43L137 137','ink',32)+stroke('M68 68L132 132','red',16)+glass)],
  satellite:['衛星',science,pair(box(-154,-44,114,88)+box(-144,-36,94,72,'mid')+repeat(3,i=>box(-119+i*25,-36,4,72,'mint')))+box(-49,-64,98,128,'ink',14)+box(-39,-54,78,108,'gold')+stroke('M0-107V-46M0 50V113','ink',11)+path('M-77 67Q0 161 77 67Z')+dot(0,-108,19,'red')],
  battery:['綠色能源','lab campus farm rooftop trail',at(0,0,box(-41,-135,82,31)+box(-82,-112,164,238,'ink',18)+box(-72,-102,144,218,'mint',11)+path('M22-87L-48 14H-9L-31 91 56-19H12Z'),1,17)],
}
export const culture={
  palette:['繪畫',arts,path('M-118 54C-173-66-11-167 92-83Q177-6 65 17Q15 25 56 81C61 143-83 141-118 54Z')+path('M-108 49C-162-58-11-153 86-76Q158-12 64 6Q0 18 44 83C47 126-79 125-108 49Z','paper')+dot(58,-44,22,'red')+dot(-9,-68,24,'gold')+dot(-70,-29,24,'mid')+dot(-76,34,22,'mint')+dot(-12,66,19)],
  film:['電影動畫',arts,box(-127,-37,254,149,'ink',9)+box(-115,-24,230,124,'mid')+path('M-31-4L48 37-31 79Z','paper')+at(-127,-38,box(0,-44,254,44)+repeat(6,i=>at(14+i*40,-39,path('M0 0H21L5 32H-15Z','paper'))),1,-13)],
  projector:['放映機',arts,box(-128,-13,206,123,'ink',16)+box(-118,-3,186,103,'red',12)+at(-68,-58,reel)+at(50,-58,reel)+path('M60 21L138-6V105L60 79Z')+box(-89,23,99,15,'paper')],
  piano:['鋼琴',music,at(0,0,box(-132,-81,264,162,'ink',13)+keys+box(-114,-67,74,16,'red')+dot(97,-60,9,'gold'),1,-15)],
  guitar:['吉他',music,at(0,0,oval(0,77,78,68)+oval(0,19,63,60)+oval(0,77,68,59,'gold')+oval(0,19,53,51,'gold')+dot(0,41,31)+box(-15,-130,30,149)+box(-25,-165,50,58,'ink',7)+box(-35,89,70,12)+repeat(4,i=>box(i*6-10,-146,2,243,'paper')),.96,35)],
  drum:['鼓',music,box(-113,-28,226,145,'ink',20)+box(-104,-17,208,119,'red')+repeat(4,i=>at(i*50-100,0,stroke('M0 0L25 95 50 0','gold',6)))+oval(0,-28,114,39)+oval(0,-28,104,30,'paper')+pair(stroke('M-108-131L36-23','ink',11)+dot(36,-23,13,'gold'))],
  microphone:['歌唱',music,at(0,0,box(-33,-33,66,173,'ink',18)+box(-23,20,46,108,'red',12)+dot(0,-60,82)+dot(0,-60,72,'mid')+repeat(5,i=>box(-54,i*19-101,108,6,'paper',3))+dot(0,52,9),1,31)],
  headphones:['耳機',music+' rails library',stroke('M-107 44V-14A107 107 0 0 1 107-14V44','ink',26)+stroke('M-107 44V-14A107 107 0 0 1 107-14V44','gold',10)+pair(box(-134,-19,83,128,'ink',30)+box(-124,-8,44,106,'red',19))],
}
