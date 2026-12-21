import {at,box,dot,group,oval,path,radial,repeat,stroke} from './ink.mjs'
import {pine} from './landscape.mjs'

// The left third is the narrative landmark. Keep the right third clear for the hero.
const ground = (color='mint')=>box(0,235,720,165,color)
const lawn=ground()+path('M0 235H720L0 314Z','far')
const road=ground('mid')+repeat(7,i=>box(120*i,275,78,6,'paper'))
const waves=ground('far')+repeat(38,i=>oval(i*193%720,241+i*17%82,7+i%34,2,i%3?'mint':'paper'))
const fence=repeat(24,i=>box(i*32,202,5,62,'ink'))+box(0,211,720,7)
const court=ground('red')+path('M0 242H720V310L0 266Z','gold')+stroke('M15 312L125 249H610L686 312M289 249L254 312M69 281H650','paper',4)
const light=at(0,0,box(-4,0,8,135)+box(-35,-15,70,31)+repeat(10,i=>dot(i%5*13-26,i<5?-6:6,5,'paper')))
const stands=box(0,181,720,55,'mid')+repeat(6,i=>box(0,181+i*9,720,3,'mint'))+at(57,110,light)+at(346,110,light,.95)
const flag=box(-2,-70,4,70)+path('M0-70L46-54 0-40Z','red')
const bench=box(-75,-53,150,33,'ink',4)+box(-81,-15,162,9)+box(-63,-30,7,42)+box(56,-30,7,42)+box(-75,-42,150,3,'gold')
const tree=box(-6,-94,12,110)+dot(0,-103,51,'mid')+dot(-16,-117,33,'mint')+stroke('M0-8V-101M0-51L-30-86M0-65L22-92','ink',6)
const park=lawn+at(55,247,tree)+at(328,244,tree,.75)
const tent=path('M-112 0L-13-112 49-103 127 0Z','gold')+path('M-13-112L66 0H-112Z','red')+path('M-13-103L-51 0H11Z')+stroke('M-13-112L-132 0M49-103L149 0','paper',3)
const booth=box(-96,-108,192,114,'mid')+box(-80,-92,160,65)+box(-106,-26,212,31,'gold')+repeat(9,i=>at(-108+i*24,-145,path('M4 0H24L24 42Q12 60 0 42Z',i%2?'paper':'red')))
const windows=repeat(10,i=>box(i%5*46,Math.floor(i/5)*40,32,27,i%3?'paper':'gold')+box(i%5*46+15,Math.floor(i/5)*40,3,27,'mid'))
const train=box(-220,-86,441,86,'paper',20)+box(-220,-31,441,12,'red')+repeat(9,i=>box(-201+i*46,-73,34,34,'ink',6))+repeat(4,i=>dot(-174+i*112,3,10))
const pier=waves+path('M0 310L190 243H258L387 310Z','gold')+repeat(6,i=>box(0,251+i*11,720,2,'mid'))
const desk=ground('mid')+box(0,243,720,7,'gold')+box(0,292,720,3,'far')
const books=repeat(5,i=>at(-80+i%2*18,-i*21,box(0,-20,164,20,i%2?'red':'gold',6)+box(12,-16,152,12,'paper')))
const lamp=stroke('M-31 0H30M0 0L-49-94 10-137','ink',10)+dot(-49,-94,10,'gold')+at(17,-129,dot(0,18,17,'paper')+path('M-42 18L-17-22H17L42 18Z','red'),1,-30)
const strings=stroke('M0 65Q202 190 418 40','ink',3)+repeat(11,i=>at(i*36,65+214*(i*36/418)*(1-i*36/418),path('M-14 0H14L0 35Z',i%2?'gold':'red')))
export const venues = {
  stadium: court+stands+at(178,174,flag)+at(246,174,flag),
  hoop: court+fence+stroke('M107 266V88H185','ink',13)+box(131,48,122,87,'paper',5)+box(144,58,96,68,'red')+box(150,64,84,56,'paper')+stroke('M163 126L174 166H210L221 126M177 126L186 166M206 126L198 166','ink',4)+box(155,121,74,9,'red'),
  goal: lawn+stands+stroke('M71 260V148H293V260','paper',10)+repeat(11,i=>box(79+i*20,150,2,109,'paper'))+repeat(5,i=>box(71,162+i*20,220,2,'paper'))+stroke('M0 291H720M182 260L100 320','paper'),
  net: court+stroke('M54 266V167M333 266V167','ink',9)+repeat(15,i=>box(56+i*19.6,178,2,58,'ink'))+repeat(5,i=>box(55,180+i*13,276,2))+box(54,174,280,8,'paper'),
  track: ground('red')+stands+repeat(5,i=>at(0,i*15,stroke('M0 245Q342 231 457 311','paper',3)))+at(203,224,flag),
  park: park+at(180,262,bench),
  picnic: park+path('M12 299L112 244H278L354 299Z','red')+repeat(5,i=>box(93,252+i*10,193,4,'paper')),
  camp: lawn+at(57,241,pine,1.53)+at(314,246,pine)+at(172,276,tent),
  trail: lawn+path('M170 233Q355 249 135 310H246Q380 248 174 233','gold')+at(31,255,pine,1.8)+at(310,240,pine,1.3)+box(127,136,10,135)+path('M86 144H204L226 162 204 180H86Z'),
  garden: lawn+fence+repeat(9,i=>at(i*40,275,box(-2,-48,5,48,'mid')+at(0,-50,radial(7,oval(0,-13,8,15,i%2?'gold':'red'))+dot(0,0,10)),.65+i%3*.44)),
  farm: lawn+box(80,163,166,91,'red')+path('M55 165L159 82 269 165Z')+box(133,187,56,67)+stroke('M133 187L189 254M133 254L189 187','paper')+dot(160,137,15,'gold')+at(310,119,radial(4,path('M0 0L-16-68H1Z','paper'))+dot(0,0,8)),
  campus: lawn+box(63,134,264,114,'mid')+at(86,151,windows)+box(162,96,68,152,'red')+dot(196,129,24,'paper')+stroke('M196 113V129L209 134')+box(175,190,42,58)+at(162,97,flag),
  library: desk+at(198,264,books)+at(84,241,lamp,.95),
  studio: desk+at(288,244,lamp)+stroke('M66 271L139 93 217 271M140 93V258','ink',9)+box(57,102,167,121,'paper')+dot(117,150,29,'gold')+path('M57 222L148 147 224 222Z','far')+path('M57 222L92 184 194 222Z','mid'),
  cafe: desk+at(178,237,booth)+box(130,169,69,39,'paper',12)+stroke('M199 178Q229 181 199 199','paper',7),
  market: lawn+at(166,259,booth)+repeat(7,i=>dot(94+i*24,224,12,i%2?'red':'mint')),
  festival: lawn+strings+at(182,271,booth,.76),
  stage: desk+strings+box(66,153,64,101)+box(258,153,64,101)+repeat(2,i=>dot(98+192*i,212,24,'far')+dot(98+192*i,176,11,'paper'))+stroke('M187 259V159L210 141','ink',7)+dot(211,140,11),
  museum: lawn+box(54,129,271,15)+path('M44 127L192 69 339 127Z','paper')+repeat(6,i=>box(67+i*46,143,24,96,'paper'))+box(47,236,285,16),
  harbor: pier+path('M130 237L155 96H206L226 237Z','paper')+path('M140 184L146 149H214L219 184Z','red')+box(144,78,74,30)+box(155,81,51,20,'gold')+path('M135 77L181 48 227 77Z','red'),
  bay: waves+path('M50 240H314L278 263H95Z')+path('M177 89V229H62ZM186 120L289 228H186Z','paper')+path('M177 185V229H130Z','red')+at(181,100,flag,.47),
  beach: waves+path('M0 244L720 304V350H0Z','gold')+at(164,284,box(-4,-117,8,117)+path('M-108-111Q0-235 108-111Z','red')+path('M-54-111Q0-235 54-111Z','paper'),1,14),
  river: waves+at(40,251,tree)+at(336,252,tree,.85)+path('M59 266Q174 284 303 266L265 288H103Z','red')+stroke('M151 239L224 296','ink',6),
  rails: road+box(0,253,720,8)+at(117,241,train)+at(36,230,light,.82),
  street: road+at(65,247,tree)+box(271,102,8,145)+box(253,95,44,100,'ink',12)+['red','gold','mint'].map((c,i)=>dot(275,114+i*30,12,c)).join('')+repeat(6,i=>at(i*34,0,path('M37 306L96 251H119L62 306Z','paper'))),
  terminal: road+box(132,120,54,124,'mid')+path('M105 90H215L198 134H122Z')+box(117,99,87,16,'mint')+stroke('M160 95V48')+at(33,230,light,.7),
  lab: desk+at(99,253,lamp)+repeat(3,i=>at(170+53*i,257,box(-18,-74,36,74,'paper',16)+box(-10,-48,20,42,i%2?'red':'mint',8)+box(-22,-77,44,9),.8+i*.22)),
  observatory: lawn+dot(172,214,92,'paper')+box(80,207,184,40,'mid')+at(176,186,box(-17,-115,34,118)+box(-25,-119,50,23,'red'),1,39)+box(63,237,222,15),
  fair: lawn+stroke('M99 260L170 159 244 260','ink',10)+at(170,151,radial(12,stroke('M0 0V-98','ink',3)+dot(0,-98,13,'red'))+dot(0,0,16,'gold'))+at(304,253,tent,.55),
  rooftop: desk+fence+at(136,243,bench)+at(304,251,lamp,.62),
  wild: lawn+repeat(7,i=>at(i*53,267,pine,.52+i%3*.4)),
  lake: pier+at(35,252,pine,1.45)+at(303,255,pine,.85),
}
