import { deck, layers, render, subjects } from './bank.mjs'
import { deckTeen, renderTeen, teenSubjectIds, teenSubjects } from './teen-pack.mjs'
import { illustrationUrl as illustrationUrlV1, selectIllustration as selectIllustrationV1 } from './lesson.mjs'

// paper-cut/1 (lesson.mjs + bank.mjs + art modules) is permanently frozen for historical reprints.
// paper-cut/1.1 fixes polysemous English homonyms, expands teen-topic aliases, and adds a confidence floor.
// paper-cut/2 lets the Author explicitly pick { subject, venue?, mood? } (or null) from the verified 128-subject catalog.
// paper-cut/2.1 adds the 18-subject teen-pack.mjs expansion (146 total subjects) without touching frozen paper-cut/1 files.
const VERSION_V1 = 'paper-cut/1'
const VERSION_V11 = 'paper-cut/1.1'
const VERSION_V2 = 'paper-cut/2'
const VERSION_V21 = 'paper-cut/2.1'

const BANK_SUBJECTS = Object.fromEntries(
  layers.subject.map((id) => [id, [...subjects[id].sites]]),
)

const TEEN_SUBJECTS = Object.fromEntries(
  teenSubjectIds.map((id) => [id, [...teenSubjects[id].sites]]),
)

export const VALID_ILLUSTRATION_SUBJECTS = {
  ...BANK_SUBJECTS,
  ...TEEN_SUBJECTS,
}

export function validateAuthorIllustrationChoice(choice, options = {}) {
  if (choice === null || choice === undefined) return { valid: true }
  if (typeof choice !== 'object' || Array.isArray(choice)) {
    return { valid: false, reason: 'illustration must be an object or null' }
  }
  const { subject, venue } = choice
  const allowedSubjects = options.includeTeenPack === false ? BANK_SUBJECTS : VALID_ILLUSTRATION_SUBJECTS
  if (typeof subject !== 'string' || !allowedSubjects[subject]) {
    return { valid: false, reason: `Unknown illustration subject: ${String(subject)}` }
  }
  if (venue !== undefined && !allowedSubjects[subject].includes(venue)) {
    return { valid: false, reason: `Venue "${String(venue)}" is not valid for subject "${subject}"` }
  }
  return { valid: true }
}

export function renderAuthorIllustrationCatalog() {
  return [...layers.subject, ...teenSubjectIds].join(', ')
}

const englishAmbiguousIds = new Set(['train', 'play', 'race', 'fire', 'cup', 'key', 'mail', 'aid', 'cheer'])
const generic = new Set(['reading', 'lesson', 'search', 'student', 'homework', 'quiz', 'letter', 'cup', 'family', 'team', 'friends', 'reader'])

const aliasesV11 = {
  basketball: '籃球 籃板 籃框 投籃 三分球 灌籃 運球 nba curry basketballs hoops',
  baseball: '棒球 投手 打擊 全壘打 二刀流 mlb ohtani baseballs pitcher',
  soccer: '足球 soccer football',
  tabletennis: '桌上網球 table-tennis ping-pong',
  cycling: 'bicycle bike 自行車 單車 腳踏車',
  swimming: '游泳 swim',
  skate: '滑板 skateboard',
  badminton: '羽毛球',
  golf: '高爾夫',
  dance: '跳舞 街舞 舞蹈 編舞 練舞 kpop k-pop bts idol dancer choreography',
  microphone: '歌手 唱歌 演唱會 主唱 麥克風 singer vocal concert tour swift popstar',
  guitar: '吉他 吉他手 創作歌手 彈唱 民謠 獨立音樂 keshi acoustic guitarist',
  headphones: '耳機 聽歌 音樂串流 播客 spotify podcast playlist lo-fi lofi',
  cat: '小貓 kitten',
  dog: '狗狗 puppy',
  whale: '鯨豚 藍鯨 whales',
  turtle: 'turtles',
  butterfly: 'butterflies',
  bird: '鳥類 birds',
  bee: '蜂群 bees',
  panda: '貓熊',
  sprout: '種子 seed seedling',
  notebook: '筆記簿',
  tent: '露營 camping',
  rocket: '火箭 rockets',
  robot: 'robots robotics 機械人',
  controller: '電玩 遊戲 攻略 玩家 電競 實況 gaming gamer esports minecraft roblox nintendo',
  film: '動畫 動漫 電影 導演 新海誠 吉卜力 anime animation movie filmmaker studio-ghibli shinkai',
  laptop: '電腦 coding computer',
  puzzle: '拼圖 積木 樂高 益智 解謎 lego bricks minifigures',
  train: '列車 鐵路 捷運 高鐵 火車 railway subway locomotive',
  plane: 'airplane flight',
  ferry: '渡船',
  icecream: 'ice-cream',
  camera: '相機 攝影機',
  drum: 'drums',
  phone: 'smartphone',
  chemistry: '化學',
  palette: 'painting',
  hikers: '健行',
  runner: 'running 跑者',
}

const venuesV11 = {
  hoop: '籃框 籃球場 球場 投籃 三分球 court',
  stadium: '球場 體育場 大巨蛋 賽場 arena ballpark',
  park: '公園',
  campus: '校園 學校 school',
  lab: '實驗室 laboratory',
  museum: '博物館',
  studio: '工作室 房間 臥室 家裡 在家 錄音室 書桌 bedroom home room desk',
  library: '圖書館',
  rooftop: '屋頂',
  bay: '海洋 海灣 ocean sea',
  beach: '沙灘 海灘',
  rails: '月台 車站 station',
  farm: '農場',
  garden: '花園 菜園',
  stage: '舞台 演唱會 表演 公演 concert performance',
  street: '街道',
  river: '河流',
  lake: '湖邊',
}

function tagsV11(id, name, synonyms, includeId = true) {
  return [...new Set([includeId ? id : '', name, ...(synonyms ?? '').split(' ')])].filter((t) => t?.length > 1)
}

export const catalogV11 = layers.subject.map((id) => ({
  id,
  name: subjects[id].name,
  sites: subjects[id].sites,
  tags: tagsV11(id, subjects[id].name, aliasesV11[id], !englishAmbiguousIds.has(id)),
}))

const normalize = (s) => s.toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]+/gu, ' ').trim()

function scoreV11(tags, text) {
  return tags.reduce((best, tag) => {
    const term = normalize(tag)
    if (!term) return best
    const isLatin = /[a-z]/u.test(term)
    const match = isLatin ? (` ${text} `).includes(` ${term} `) : text.includes(term)
    if (!match) return best
    const weight = isLatin ? term.length : term.length * 4
    return Math.max(best, weight)
  }, 0)
}

function computeSeed(metadata, title, contextZh) {
  let seed = 2166136261
  for (const c of JSON.stringify([metadata.jobId, metadata.weekNumber, title, contextZh])) {
    seed = Math.imul(seed ^ c.codePointAt(0), 16777619) >>> 0
  }
  return seed
}

function selectIllustrationV11({ metadata, studentLesson }, requireSchema28 = true) {
  if (requireSchema28 && (metadata?.rendererVersion !== '1.8.0' || metadata?.schemaVersion !== '2.8.0')) return null
  const { title = '', contextZh = '' } = studentLesson.reading
  const heading = normalize(title)
  const context = normalize(contextZh).replace(/閱讀(?:時|文章|本文|下文|策略)/gu, ' ')
  let choice
  let best = 0
  for (const entry of catalogV11) {
    const inTitle = scoreV11(entry.tags, heading)
    if (!inTitle && generic.has(entry.id)) continue
    const rank = (inTitle * 3 + scoreV11(entry.tags, context)) * (generic.has(entry.id) ? 1 : 10)
    if (rank > best) {
      choice = entry
      best = rank
    }
  }
  if (!choice || best < 60) return null
  let venue
  let bestVenue = 0
  for (const site of choice.sites) {
    const siteTags = tagsV11(site, '', venuesV11[site], true)
    const rank = scoreV11(siteTags, context) * 10 + scoreV11(siteTags, heading)
    if (rank > bestVenue) {
      venue = site
      bestVenue = rank
    }
  }
  const seed = computeSeed(metadata, title, contextZh)
  const pool = deck({ subject: choice.id, venue: venue ?? choice.sites[0], seed })
  const recipe = pool.at(seed % pool.size)
  recipe.detail = 'quiet'
  return { version: VERSION_V11, ...recipe }
}

const MOOD_PRESETS_V2 = {
  day: { sky: 'trade', palette: 'lagoon' },
  dusk: { sky: 'flare', palette: 'dusk' },
  night: { sky: 'crescent', palette: 'midnight' },
  clear: { sky: 'breeze', palette: 'glacier' },
}

function selectIllustrationV2(pkg, version = VERSION_V2) {
  const { metadata, studentLesson } = pkg
  const reading = studentLesson?.reading
  if (!reading) return null
  const explicit = reading.illustration
  if (explicit === null) return null
  const allowTeen = version === VERSION_V21
  if (explicit && typeof explicit === 'object') {
    const check = validateAuthorIllustrationChoice(explicit, { includeTeenPack: allowTeen })
    if (!check.valid) return null
    const isTeen = allowTeen && Boolean(teenSubjects[explicit.subject])
    const sites = isTeen ? TEEN_SUBJECTS[explicit.subject] : BANK_SUBJECTS[explicit.subject]
    const venue = explicit.venue && sites.includes(explicit.venue)
      ? explicit.venue
      : sites[0]
    const seed = computeSeed(metadata, reading.title ?? '', reading.contextZh ?? '')
    const pool = isTeen
      ? deckTeen({ subject: explicit.subject, venue, seed })
      : deck({ subject: explicit.subject, venue, seed })
    const recipe = pool.at(seed % pool.size)
    recipe.detail = 'quiet'
    if (explicit.mood && MOOD_PRESETS_V2[explicit.mood]) {
      const preset = MOOD_PRESETS_V2[explicit.mood]
      recipe.sky = preset.sky
      recipe.palette = preset.palette
    } else if (explicit.mood && Array.isArray(layers.sky) && layers.sky.includes(explicit.mood)) {
      recipe.sky = explicit.mood
    }
    return { version, ...recipe }
  }
  const fallback = selectIllustrationV11(pkg, false)
  return fallback ? { ...fallback, version } : null
}

export function selectIllustration(pkg) {
  const renderer = pkg?.metadata?.rendererVersion
  if (renderer === '1.7.0') return selectIllustrationV1(pkg)
  if (renderer === '1.8.0') return selectIllustrationV11(pkg, true)
  if (renderer === '2.0.0') return selectIllustrationV2(pkg, VERSION_V2)
  if (renderer === '2.1.0' || renderer === '2.2.0') return selectIllustrationV2(pkg, VERSION_V21)
  return null
}

export function illustrationUrl(recipe) {
  if (recipe?.version === VERSION_V1) return illustrationUrlV1(recipe)
  if (recipe?.version === VERSION_V11 || recipe?.version === VERSION_V2 || recipe?.version === VERSION_V21) {
    try {
      const svg = recipe.version === VERSION_V21 && teenSubjects[recipe.subject]
        ? renderTeen(recipe)
        : render(recipe)
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    } catch (error) {
      if (error instanceof RangeError) return null
      throw error
    }
  }
  return null
}
