import { deck, layers, render, subjects } from './bank.mjs'

// Published artwork is immutable. Keep this selector and the P3 geometry frozen for v1.
const version = 'paper-cut/1'
const aliases = {
  basketball: '籃板 籃框 投籃 三分球 灌籃 basketballs hoops', soccer: 'soccer football',
  tabletennis: '桌上網球 table-tennis ping-pong', cycling: 'bicycle bike 自行車 單車 腳踏車',
  swimming: '游泳 swim', skate: 'skateboard', badminton: '羽毛球', golf: '高爾夫',
  cat: '小貓 kitten', dog: '狗狗 puppy', whale: '鯨豚 藍鯨 whales', turtle: 'turtles',
  butterfly: 'butterflies', bird: '鳥類 birds', bee: '蜂群 bees', panda: '貓熊',
  sprout: '種子 seed seedling', notebook: '筆記簿', tent: '露營 camping',
  rocket: '火箭 rockets', robot: 'robots robotics 機械人', controller: '電玩遊戲 gaming',
  film: '動畫 動漫 電影 anime animation movie', laptop: '電腦 coding computer',
  train: '列車 鐵路 railway trains', plane: 'airplane flight', ferry: '渡船',
  icecream: 'ice-cream', camera: '相機 攝影機', drum: 'drums', phone: 'smartphone',
  chemistry: '化學', palette: 'painting', hikers: '健行', runner: 'running 跑者',
}
const venues = {
  hoop:'籃框 籃球場 court', stadium:'球場 體育場', park:'公園', campus:'校園 學校 school',
  lab:'實驗室 laboratory', museum:'博物館', studio:'工作室', library:'圖書館', rooftop:'屋頂',
  bay:'海洋 海灣 ocean sea', beach:'沙灘 海灘', rails:'月台 車站 station', farm:'農場',
  garden:'花園 菜園', stage:'舞台', street:'街道', river:'河流', lake:'湖邊',
}
const generic = new Set(['reading','lesson','search','student','homework','quiz','letter','cup','family','team','friends','reader'])
// English tokens must match entire words. Do not index ambiguous single characters.
function tags(id, name, synonyms) {
  return [...new Set([id, name, ...(synonyms ?? '').split(' ')])].filter(t => t?.length > 1)
}
export const catalog = layers.subject.map(id => ({
  id, name:subjects[id].name, sites:subjects[id].sites,
  tags:tags(id, subjects[id].name, aliases[id]),
}))
const normalize = s => s.toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]+/gu,' ').trim()
function score(tags, text) {
  return tags.reduce((best, tag) => {
    const term = normalize(tag)
    const match = /[a-z]/u.test(term) ? (' '+text+' ').includes(' '+term+' ') : text.includes(term)
    return match ? Math.max(best, term.length) : best
  }, 0)
}

export function selectIllustration({metadata,studentLesson}) {
  if (metadata.rendererVersion !== '1.7.0' || metadata.schemaVersion !== '2.8.0') return null
  const { title = '', contextZh = '' } = studentLesson.reading
  const heading = normalize(title)
  const context = normalize(contextZh).replace(/閱讀(?:時|文章|本文|下文|策略)/gu,' ')
  let choice, best = 0
  for (const entry of catalog) {
    const inTitle = score(entry.tags,heading)
    if (!inTitle && generic.has(entry.id)) continue
    const rank = (inTitle*3 + score(entry.tags,context)) * (generic.has(entry.id) ? 1 : 10)
    if (rank > best) { choice = entry; best = rank }
  }
  if (!choice) return null
  let venue
  best = 0
  for (const site of choice.sites) {
    const rank = score(tags(site,'',venues[site]),context)*10 + score(tags(site,'',venues[site]),heading)
    if (rank > best) { venue = site; best = rank }
  }
  // Explicit setting wins. Otherwise prefer the subject's signature location.
  let seed = 2166136261
  for (const c of JSON.stringify([metadata.jobId,metadata.weekNumber,title,contextZh])) {
    seed = Math.imul(seed ^ c.codePointAt(0),16777619) >>> 0
  }
  const pool = deck({subject:choice.id,venue:venue ?? choice.sites[0],seed})
  const recipe = pool.at(seed % pool.size)
  // Do not add arbitrary people or objects that suggest extra story evidence.
  recipe.detail = 'quiet'
  return {version,...recipe}
}

export function illustrationUrl(recipe) {
  if (recipe?.version !== version) return null
  try {
    return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(render(recipe))
  } catch (error) {
    if (error instanceof RangeError) return null
    throw error
  }
}
