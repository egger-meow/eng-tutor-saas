import {at,box,dot,group,oval,path,radial,repeat,star,stroke} from './ink.mjs'

const road='street campus terminal market farm'
const travel='rails street harbor terminal bay'
const meal='cafe market picnic festival park'
const home='street market campus rooftop park'
const wheel=dot(0,0,33)+dot(0,0,18,'paper')+dot(0,0,8,'mid')
const wheels=at(-83,68,wheel)+at(83,68,wheel)
const coach=box(-143,-94,286,162,'ink',28)+box(-133,-84,266,143,'gold',21)+repeat(5,i=>box(i*50-121,-69,43,66,'mid',7))+box(-131,14,262,15,'red')+dot(-117,44,11,'paper')
const ship=path('M-149 31H149L91 99H-94Z')+path('M-129 42H127L99 73H-104Z','red')+repeat(5,i=>dot(i*44-89,55,9,'paper'))
const windows=repeat(4,i=>box(-89+i*46,-33,37,33,'mid',4))
const car=path('M-147 65V-9L-94-25-57-86H72L116-21 147-6V65Z')+path('M-137 55V0L-88-16-51-76H66L109-11 137 1V55Z','red')+path('M-77-15L-44-66H59L92-15Z','mint')+box(0,-70,10,60)+dot(-116,22,13,'paper')+wheels
const pack=box(-101,-79,202,190,'ink',22)+box(-91,-69,182,170,'gold',14)+box(-57,-69,16,170)+box(41,-69,16,170)
const bowl=path('M-131 0H131Q101 118 0 118Q-101 118-131 0Z')+path('M-117 10H117Q87 106 0 106Q-87 106-117 10Z','paper')+box(-107,27,214,18,'red')+box(-53,102,106,17)
const steam=repeat(3,i=>at(-40+i*43,-58,stroke('M0 0Q-22-17 0-35T0-71','paper',7)))
const leaf=path('M0 0Q-3-52 65-45Q55 3 0 0','mint')
const fruit=path('M0-58C-158-138-129 118-38 121H38C129 118 158-138 0-58Z')+path('M0-46C-144-128-118 108-34 110H34C118 108 144-128 0-46Z','red')+stroke('M-75 12Q-75-32-45-31','paper',11)+stroke('M0-40L-19-111','ink',11)+at(0,-71,leaf)
const cup=path('M-93-65H93L64 124H-64Z')+path('M-82-53H82L55 115H-55Z','paper')+box(-102,-74,204,24,'ink',8)
const rice=path('M-114-23Q-113-100-62-90Q-7-161 55-93Q114-93 115-23Z','paper')
export const transport={
  car:['汽車',road,car],
  bus:['公車',road,coach+wheels],
  train:['火車','terminal street museum campus',box(-127,-88,254,163,'ink',27)+box(-118,-80,236,139,'paper',20)+windows+box(-121,16,242,22,'red')+stroke('M-60-86L0-133 60-86M-43-133H43','ink',7)+repeat(4,i=>at(i*67-100,71,wheel,.73))+box(-156,91,312,12)],
  truck:['貨車','market farm street harbor',box(-149,-98,181,163,'ink',11)+box(-138,-87,159,137,'mint')+path('M31-43H106L148 8V65H24Z')+path('M45-32H101L129 5H45Z','paper')+wheels+at(-58,-18,star,3)],
  plane:['飛機','terminal bay harbor museum',at(0,0,path('M-168 6L-143-17-43-26 24-119H60L28-25 115-16 148-55H167L154 4 167 37 110 22 24 26 62 111H26L-49 29-146 23Z')+path('M-152 3L-138-9-37-16 29-110H46L14-16 119-7 150-45 143 9 11 17 48 101H31L-42 20-138 14Z','paper')+repeat(7,i=>dot(i*27-106,1,6,'mid')),.95,16)],
  sail:['帆船','harbor lake beach river',ship+box(-5,-125,10,162)+path('M-13-119V22H-123Z','paper')+path('M13-95L103 22H13Z','gold')+path('M-13-53V-24H-88L-65-53Z','red')],
  ferry:['渡輪','harbor beach bay lake',box(-51,-108,66,78)+box(-51,-86,66,23,'red')+box(-106,-52,212,87,'paper')+windows+ship],
  suitcase:['旅行箱',travel,at(0,0,box(-43,-126,86,62,'ink',11)+box(-32,-114,64,49,'mint')+pack+dot(-65,113,14)+dot(65,113,14)+at(62,-33,box(-29,-20,58,40,'red',4)+star,1,-19),1,12)],
  balloon:['熱氣球','park farm fair trail lake',stroke('M-53 2L-23 98M53 2L23 98','ink',6)+box(-36,80,72,50,'ink',5)+box(-27,89,54,32,'gold')+oval(0,-44,102,93)+oval(0,-44,93,84,'red')+oval(0,-44,53,84,'gold')+oval(0,-44,21,84,'paper')],
  map:['地圖',travel+' trail',path('M-140-70L-42-109 41-70 140-109V70L41 109-42 70-140 109Z')+path('M-130-63L-42-98 41-59 130-98V63L41 98-42 59-130 98Z','paper')+path('M-42-98L41-59V98L-42 59Z','mint')+stroke('M-125 58L-41 0 12 40 76-36','ink',6)+dot(73,-37,40,'red')+path('M40-15L73 39 105-15Z','red')+dot(73,-37,17,'paper')],
}
export const food={
  apple:['蘋果',meal+' farm',fruit],
  orange:['柳橙',meal+' farm',dot(0,0,115)+dot(0,0,106,'gold')+dot(0,0,93,'paper')+dot(0,0,83,'red')+radial(9,stroke('M0 0V-87','paper',6))+at(19,-84,leaf)],
  ramen:['拉麵',meal,stroke('M16 4L78-127M44 4L116-117','ink',8)+oval(0,-6,130,44)+oval(0,-6,119,35,'gold')+dot(-49,-23,38,'paper')+dot(-49,-23,22,'red')+bowl],
  rice:['米飯',meal+' farm',at(0,12,rice+at(0,-27,bowl),.94)+at(0,-27,steam,.8)],
  tea:['珍珠奶茶',meal,at(0,0,stroke('M20-42L53-132','ink',19)+cup+repeat(11,i=>dot(-40+i%5*20+(i%2)*4,90-Math.floor(i/5)*24,9))+box(-70,-36,140,43,'gold'),1,10)],
  coffee:['熱飲',meal,steam+stroke('M66-15Q167-35 134 27Q118 53 71 49','ink',16)+box(-105,-42,198,150,'ink',39)+box(-94,-31,176,128,'red',30)+at(-6,34,star,2.3)+box(-126,108,252,11)],
  pizza:['披薩',meal,at(0,0,path('M-140-87Q0-161 140-87L0 144Z')+path('M-126-84Q0-147 126-84L0 126Z','gold')+stroke('M-114-77Q0-131 114-77','red',17)+dot(-54,-39,24,'red')+dot(44,-39,24,'red')+dot(0,34,20,'red'),1,10)],
  cake:['生日蛋糕',meal+' stage',box(-118,-40,236,154,'ink',15)+box(-108,-31,216,135,'paper',7)+box(-108,14,216,24,'red')+box(-108,60,216,24,'gold')+repeat(3,i=>at(i*64-64,-38,box(-9,-51,18,51)+path('M0-51Q-35-70 0-101Q35-70 0-51','red')))],
  icecream:['冰淇淋',meal+' beach',path('M-83-8H83L0 140Z')+path('M-66 0H66L0 122Z','gold')+dot(-42,-34,60)+dot(42,-34,60)+dot(0,-77,60)+dot(-42,-34,52,'mint')+dot(42,-34,52,'paper')+dot(0,-77,52,'red')+at(-15,-94,star)],
  sandwich:['三明治',meal,path('M-128 39L98-115 129-96V76L-123 108Z')+path('M-116 42L96-100V19Z','gold')+path('M-112 51L111 30V64L-112 94Z','paper')+stroke('M-102 70L103 47','red',10)],
}
export const life={
  umbrella:['雨傘',home,at(0,0,stroke('M0-124V87Q0 143-52 111L-57 94','ink',11)+path('M-145 5Q-116-113 0-113Q116-113 145 5Q92-18 69 11Q0-17-69 11Q-92-18-145 5Z')+path('M-132-7Q0-198 132-7Q0-27-132-7Z','red')+path('M-62-9Q0-200 62-9Z','paper'),1,16)],
  gift:['禮物',home+' festival',at(0,0,stroke('M0-64C-138-65-43-198 0-64C138-65 43-198 0-64','ink',13)+box(-107,-59,214,179)+box(-98,-51,196,162,'red')+box(-119,-70,238,58)+box(-110,-61,220,40,'gold')+box(-18,-61,36,174,'paper'),1,-10)],
  house:['家',home+' farm',box(-101,-18,202,133)+box(-91,-12,182,118,'paper')+path('M-146-4L0-132 146-4Z')+path('M-122-13L0-118 122-13Z','red')+box(-23,31,46,82)+box(-76,29,36,38,'mid')+box(40,29,36,38,'mid')+dot(0,-51,20,'gold')],
  key:['鑰匙',home+' museum',at(0,0,box(-19,-43,38,180)+box(0,67,49,25)+box(0,112,49,25)+dot(0,-74,73)+dot(0,-74,64,'gold')+dot(0,-74,29)+box(-9,-18,18,145,'gold'),1,41)],
  wallet:['零用錢','market cafe street rails festival',at(0,0,box(-90,-104,172,97,'ink',9)+box(-83,-96,158,74,'mint')+dot(0,-66,23,'paper')+box(-133,-56,266,160,'ink',16)+box(-124,-47,248,142,'red',11)+box(30,-16,111,76,'ink',14)+dot(68,22,19,'gold'),1,-11)],
  lantern:['燈籠','festival market street rooftop',box(-35,-126,70,245)+oval(0,-7,109,103)+oval(0,-7,100,94,'red')+oval(0,-7,64,94,'gold')+oval(0,-7,28,94,'red')+box(-51,-117,102,19)+box(-51,80,102,20)+repeat(5,i=>box(i*13-29,101,7,35,'gold'))],
  aid:['急救箱','trail camp campus track lab',box(-60,-117,120,76,'ink',14)+box(-48,-105,96,44,'paper')+box(-135,-72,270,176,'ink',22)+box(-124,-61,248,154,'paper',15)+box(-22,-41,44,117,'red')+box(-58,-5,116,44,'red')],
  recycling:['資源回收','street park campus beach farm',radial(3,path('M-105-44L-54-130H-2L39-72 62-89 42-23-30-31-5-45-32-85-60-38Z')+path('M-92-52L-50-122H-8L33-61 49-73 37-32-10-37 6-44-32-100-65-48Z','mint'))],
  phone:['手機',home+' cafe',at(0,0,box(-76,-132,152,264,'ink',22)+box(-66,-122,132,244,'mint',16)+box(-29,-122,58,14,'ink',7)+box(-51,-63,94,43,'paper',15)+box(-30,1,79,43,'gold',16)+box(-34,103,68,6),1,14)],
  mail:['包裹','market street rails terminal harbor',path('M-119-72L0-126 119-72V71L0 125-119 71Z')+path('M-106-69L0-115 106-69 0-23Z','gold')+path('M-110-58L-5-14V112L-110 65Z','red')+path('M110-58L5-14V112L110 65Z','paper')+path('M-70-89L-41-102 70-55V13L41 24V-43Z')],
}
