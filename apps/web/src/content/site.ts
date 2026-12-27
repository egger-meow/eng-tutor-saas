import { billingPlans } from '../lib/billing-plans'

export const productConfig = {
  name: '紙屬英文',
  standardPrice: billingPlans.monthly.priceTwd,
  annualPrice: billingPlans.annual.priceTwd,
  capacity: 100,
} as const

export const founderContent = {
  isPublished: true,
  name: '侯均頲',
  displayName: 'JJmow 老師',
  shortBio: '國中英文家教・紙屬英文創作者',
  credentials: ['會考英文 A++', '學測頂標', '多益金色證書'] as const,
  fullBio: '我是國中英文家教侯均頲，專注於國中英文文法、閱讀理解與段考、會考準備。我曾取得會考英文 A++、學測頂標與多益金色證書；大學完成管理科學與資訊工程雙主修，目前就讀陽明交通大學數據科學與工程研究所碩士班。',
  philosophy: '我希望孩子先自己閱讀、圈出不懂的地方、完成作答，再把科技用在解釋與延伸練習，而不是代替思考。',
  website: 'https://me.jjmowlab.com/',
  tutoringWebsite: 'https://egger-meow.github.io/tutor-page/',
  email: '',
  portraitPath: '/founder/jjmow-portrait-cutout.png',
  scoreEvidencePath: '',
  scoreSummary: '會考英文 A++ · 學測頂標 · 多益金色證書',
} as const
