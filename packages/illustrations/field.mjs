import {at,box,dot,group,oval,path,radial,repeat,star,stroke} from './ink.mjs'

const eye=(x,y)=>dot(x,y,10)+dot(x-3,y-3,3,'paper')
const paw=(x,y)=>at(x,y,oval(0,0,28,18)+oval(0,-4,22,13,'paper'))
const snout=oval(0,37,45,31,'paper')+path('M-16 19Q0 12 16 19L0 37Z')+stroke('M0 34Q-6 55-23 39M0 34Q6 55 23 39')
const face=(color,ears,spots='')=>ears+oval(0,0,113,95)+oval(0,0,104,86,color)+spots+
  eye(-44,1)+eye(44,1)+snout+paw(-66,91)+paw(66,91)
const pair=art=>art+group('scale(-1 1)',art)
const catEars=pair(path('M-103-28L-95-130-22-77Z')+path('M-91-41L-87-110-39-72Z','red'))
const roundEars=pair(dot(-79,-76,45)+dot(-79,-76,27,'red'))
const feather=path('M-8 56Q-8-103 105-98Q156 61-8 56Z')+path('M1 45Q0-88 97-89L6 45Z','mint')+stroke('M-19 80L83-72','ink',6)
const blossom=radial(12,oval(0,-75,26,53)+oval(0,-73,20,48,'gold'))+dot(0,0,60)+radial(14,dot(0,-43,5,'red'))+dot(0,0,26,'mid')
const wing=path('M0 0C-88-212-194-56-76 6C-152 115-36 157 0 0Z')+path('M-14-4C-90-176-156-58-14-4M-17 8C-142 2-69 160-17 8','gold')+oval(-80,-45,18,22,'red')+dot(-63,44,16,'mint')+dot(-100,-72,8,'paper')
const fish=path('M-138 0Q-74-125 72-38L143-83 131 0 143 83 72 38Q-74 125-138 0Z')+
  path('M-127 0Q-63-108 76-25L128-66 116 0 128 66 76 25Q-63 108-127 0Z','red')+
  stroke('M-53-55Q-12 0-53 55M20-43Q43 0 20 43M81-25V25','paper',17)+eye(-84,-12)
const shell=radial(5,path('M0 0L-54-73Q0-121 54-73Z','gold'))+radial(5,stroke('M0 0V-83','red',7))
const needle=path('M0-87L22 0H-22Z','red')+path('M0 87L22 0H-22Z','mid')+dot(0,0,11)
const lens=dot(0,0,72)+dot(0,0,61,'paper')+dot(0,0,52,'mid')+dot(0,0,33)+dot(-14,-15,12,'mint')+dot(11,-33,6,'paper')
const lensSites='trail camp park museum harbor lake bay wild'
const forest='park camp wild trail garden lake'
const sea='bay beach harbor lake river'
export const animals={
  cat:['貓咪','rooftop park street cafe garden library',face('gold',catEars,repeat(3,i=>at(i*25-25,-76,path('M-7 0H7L0 44Z')))+pair(stroke('M70 32L128 21M71 43L125 52','ink',5)))],
  dog:['小狗','park campus street picnic beach farm',face('gold',pair(at(-90,-33,oval(0,0,43,74),1,24)),oval(-42,3,35,44,'paper')+path('M66 45Q44 98 27 46','red'))],
  panda:['熊貓',forest,face('paper',roundEars,pair(at(-44,0,oval(0,0,27,37,'mid'),1,32)))],
  bear:['棕熊',forest,face('red',roundEars,oval(0,34,59,44,'gold'))],
  rabbit:['兔子','garden farm wild picnic park',at(0,34,face('paper',pair(at(-60,-111,oval(0,0,36,85)+oval(0,0,29,77,'paper')+oval(0,-8,17,53,'red'),1,-14)),pair(oval(-74,25,19,10,'red'))),.87)],
  owl:['貓頭鷹','library campus wild trail camp',catEars+oval(0,17,109,108)+oval(0,31,87,80,'mint')+pair(dot(-46,-15,54,'gold')+dot(-46,-15,40,'paper')+dot(-46,-15,24)+dot(-54,-21,8,'paper'))+path('M-17 24H17L0 53Z','red')+repeat(3,i=>at(i*34-34,68,stroke('M-8 0L0 8 8 0')))],
  frog:['青蛙','lake river garden farm wild',oval(0,29,119,83)+oval(0,26,111,76,'mint')+pair(dot(-59,-38,49)+dot(-59,-38,40,'mint')+dot(-59,-38,30,'paper')+dot(-59,-38,17)+dot(-64,-43,6,'paper')+paw(-66,99))+stroke('M-76 26Q0 104 76 26','ink',8)],
  bird:['小鳥',forest,at(0,0,path('M-151 48L-101 3Q-104-98-14-86Q41-81 56-12L141-30 97 15Q54 124-56 79Q-101 59-101 31Z')+oval(-39,-11,56,63,'gold')+path('M-90 8Q-63 130 91 9Z','paper')+path('M-38-19Q14-38 89 4Q-6 68-38-19Z','red')+eye(-63,-28)+path('M-147 43L-98 13V34Z','gold')+stroke('M-28 79L-35 106H-54M9 84V110H-9','ink',7),1,8)],
  butterfly:['蝴蝶','garden park farm trail wild museum',at(0,0,pair(wing)+oval(0,9,12,77)+stroke('M0-47Q-7-89-29-104M0-47Q7-89 29-104','ink',5),1,-15)],
  bee:['蜜蜂','garden farm market park',at(0,0,pair(oval(-37,-57,40,63)+oval(-37,-57,32,54,'paper'))+oval(0,19,111,74)+oval(0,19,103,66,'gold')+box(-14,-48,27,134)+box(39,-40,24,117)+eye(-67,9)+path('M98 1L145 19 98 35Z'),1,-20)],
  clownfish:['小丑魚','harbor beach bay museum',at(0,0,fish,1,-14)],
  whale:['鯨魚','harbor beach bay museum',path('M-144 11C-144-89-23-97 20-21Q75 67 99-41Q37-58 66-109L106-73 151-105Q166-40 122-40Q110 111-59 91Q-139 84-144 11Z')+path('M-133 10C-133-80-30-75 11-16Q51 54 98 8Q-43 133-133 10','mid')+path('M-131 31Q-63 89 59 46Q-74 129-131 31','paper')+eye(-82,3)+stroke('M-51-77Q-69-119-98-112M-47-79Q-47-128-17-125','mint',9)],
  turtle:['海龜',sea,pair(oval(-61,53,34,54))+dot(-103,0,45)+dot(-103,0,37,'mint')+eye(-118,-7)+at(16,0,oval(0,0,104,84)+oval(0,0,95,75,'mint')+at(0,0,shell,.72))],
  crab:['螃蟹',sea,pair(stroke('M-38 29L-106 63-125 97M-54 16L-103 23-138 55M-65 12L-112-30','ink',9)+path('M-111-18Q-169-33-137-97L-108-64-82-106Q-52-39-111-18Z','red'))+oval(0,23,91,64)+oval(0,23,83,56,'red')+pair(dot(-35,-26,25,'paper')+eye(-35,-26))+stroke('M-19 29Q0 46 19 29')],
  octopus:['章魚','bay harbor beach museum',repeat(5,i=>at(i*44-88,27,stroke('M0 0Q-38 91 16 67','ink',34)+stroke('M0 0Q-38 91 16 67','red',21)))+oval(0,-22,98,92)+oval(0,-22,89,83,'red')+pair(dot(-35,-17,25,'paper')+eye(-35,-17))+dot(0,22,14)],
  penguin:['企鵝','bay museum harbor lake',oval(0,0,87,127)+pair(at(-78,19,oval(0,0,26,76),1,24)+oval(-38,112,42,16,'gold')+dot(-26,-48,37,'paper')+eye(-26,-48))+oval(0,33,70,72,'paper')+path('M-25-25H25L0 2Z','gold')],
}
export const nature={
  sunflower:['向日葵','garden farm park market',at(0,-4,blossom)],
  sprout:['幼苗','garden farm campus lab park',box(-6,-16,12,100)+pair(at(0,-34,feather,.88))+path('M-75 37H75L54 130H-54Z')+path('M-63 47H63L45 121H-45Z','red')+box(-80,33,160,21,'gold')],
  maple:['楓葉',forest,at(0,0,path('M0-139L29-69 68-97 56-22 121-54 99 0 132 16 34 66 50 90 0 78-50 90-34 66-132 16-99 0-121-54-56-22-68-97-29-69Z','red')+stroke('M0 132V-90M0 41L87-2M0 41L-87-2M0 0L42-45M0 0L-42-45','ink',7),.95,17)],
  mushroom:['蘑菇',forest,path('M-32 0Q-91 127 0 127Q91 127 32 0Z')+oval(0,61,39,56,'paper')+path('M-129 8Q-114-111 0-115Q114-111 129 8Q0 63-129 8Z')+path('M-118 1Q-94-105 0-105Q94-105 118 1Q0 48-118 1Z','red')+dot(-60,-25,22,'paper')+dot(3,-66,24,'paper')+dot(63,-18,17,'paper')],
  compass:['指南針',lensSites,dot(0,-110,28)+dot(0,-110,16,'gold')+dot(0,9,118)+dot(0,9,109,'gold')+dot(0,9,95,'paper')+at(0,9,radial(24,stroke('M0-78V-90'))+at(0,0,needle,1,24))],
  camera:['相機',lensSites+' studio festival',at(0,0,box(-133,-75,266,170,'ink',23)+box(-64,-100,128,43,'ink',12)+box(-120,-62,240,144,'gold',14)+box(-120,-24,240,79,'red')+lens+dot(92,-43,11,'paper'),1,-11)],
  binoculars:['望遠鏡',lensSites,box(-77,-61,154,95)+pair(at(-72,27,path('M-69 0L-34-126H35L68 0Z')+lens,.96))],
  tent:['帳篷','lake wild trail park',path('M-151 96L-28-110 45-96 151 96Z')+path('M-138 88L-28-92 74 88Z','gold')+path('M-18-96L40-87 138 88H85Z','red')+path('M-28-86L-84 88H12Z')+stroke('M-28-104L-48-131M-28-104L-12-131','ink',8)],
}
