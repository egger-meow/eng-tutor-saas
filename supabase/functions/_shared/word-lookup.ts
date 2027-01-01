export type NormalizedLookupQuery =
  | { ok: true; key: string; display: string; wordCount: number }
  | { ok: false; error: 'empty_query' | 'invalid_query' | 'too_long' | 'too_many_words' }

export interface DictionaryLookupEntry {
  headword: string
  lemma: string | null
  partOfSpeech: string | null
  ipa: string | null
  audioUrl: string | null
  meaningZh: string | null
  definitionEn: string | null
  source: string
}

const EDGE_PUNCTUATION_RE = /^[\s.,!?;:"'()[\]{}<>—–\-“”‘’•·]+|[\s.,!?;:"'()[\]{}<>—–\-“”‘’•·]+$/gu
const ALLOWED_QUERY_RE = /^[a-zA-Z][a-zA-Z'\- ]{0,39}$/

const IRREGULAR_LEMMAS: Record<string, string[]> = {
  am: ['be'],
  are: ['be'],
  is: ['be'],
  was: ['be'],
  were: ['be'],
  been: ['be'],
  being: ['be'],
  ate: ['eat'],
  eaten: ['eat'],
  began: ['begin'],
  begun: ['begin'],
  better: ['good', 'well'],
  best: ['good', 'well'],
  broke: ['break'],
  broken: ['break'],
  brought: ['bring'],
  built: ['build'],
  bought: ['buy'],
  caught: ['catch'],
  children: ['child'],
  chose: ['choose'],
  chosen: ['choose'],
  came: ['come'],
  did: ['do'],
  does: ['do'],
  done: ['do'],
  drank: ['drink'],
  drunk: ['drink'],
  drove: ['drive'],
  driven: ['drive'],
  fell: ['fall'],
  fallen: ['fall'],
  feet: ['foot'],
  felt: ['feel'],
  fought: ['fight'],
  found: ['find'],
  flew: ['fly'],
  flown: ['fly'],
  forgot: ['forget'],
  forgotten: ['forget'],
  gave: ['give'],
  given: ['give'],
  went: ['go'],
  goes: ['go'],
  gone: ['go'],
  grew: ['grow'],
  grown: ['grow'],
  had: ['have'],
  has: ['have'],
  having: ['have'],
  heard: ['hear'],
  held: ['hold'],
  kept: ['keep'],
  knew: ['know'],
  known: ['know'],
  left: ['leave'],
  lost: ['lose'],
  made: ['make'],
  meant: ['mean'],
  men: ['man'],
  met: ['meet'],
  mice: ['mouse'],
  paid: ['pay'],
  ran: ['run'],
  running: ['run'],
  said: ['say'],
  saw: ['see'],
  seen: ['see'],
  sent: ['send'],
  sang: ['sing'],
  sung: ['sing'],
  sat: ['sit'],
  slept: ['sleep'],
  spoke: ['speak'],
  spoken: ['speak'],
  spent: ['spend'],
  stood: ['stand'],
  stole: ['steal'],
  stolen: ['steal'],
  swam: ['swim'],
  swum: ['swim'],
  took: ['take'],
  taken: ['take'],
  taught: ['teach'],
  teeth: ['tooth'],
  told: ['tell'],
  thought: ['think'],
  threw: ['throw'],
  thrown: ['throw'],
  understood: ['understand'],
  woke: ['wake'],
  woken: ['wake'],
  women: ['woman'],
  won: ['win'],
  worse: ['bad'],
  worst: ['bad'],
  wrote: ['write'],
  written: ['write'],
}

const POS_MAP: Record<string, string> = {
  noun: 'n.',
  verb: 'v.',
  adjective: 'adj.',
  adverb: 'adv.',
  preposition: 'prep.',
  conjunction: 'conj.',
  pronoun: 'pron.',
  interjection: 'interj.',
  determiner: 'det.',
  article: 'art.',
  auxiliary: 'aux.',
  numeral: 'num.',
}

  // Keep only unambiguous S2T character conversions; skip polysemous chars (e.g. 表/干/松/周/系).
// for occasional mixed-script responses from public translation memories.
const SIMPLIFIED_TO_TRADITIONAL: Record<string, string> = {
  发: '發',
  现: '現',
  过: '過',
  这: '這',
  为: '為',
  会: '會',
  说: '說',
  对: '對',
  时: '時',
  间: '間',
  个: '個',
  们: '們',
  来: '來',
  动: '動',
  学: '學',
  习: '習',
  语: '語',
  读: '讀',
  写: '寫',
  听: '聽',
  进: '進',
  实: '實',
  际: '際',
  结: '結',
  经: '經',
  验: '驗',
  关: '關',
  点: '點',
  线: '線',
  长: '長',
  电: '電',
  脑: '腦',
  车: '車',
  开: '開',
  问: '問',
  题: '題',
  计: '計',
  标: '標',
  确: '確',
  认: '認',
  证: '證',
  处: '處',
  给: '給',
  让: '讓',
  从: '從',
  体: '體',
  轻: '輕',
  欢: '歡',
  专: '專',
  业: '業',
  总: '總',
  数: '數',
  据: '據',
  网: '網',
  页: '頁',
  图: '圖',
  书: '書',
  声: '聲',
  选: '選',
  择: '擇',
  错: '錯',
  误: '誤',
  应: '應',
  该: '該',
  当: '當',
  还: '還',
  没: '沒',
  无: '無',
  变: '變',
  种: '種',
  类: '類',
  备: '備',
  注: '註',
  规: '規',
  则: '則',
  约: '約',
  继: '繼',
  续: '續',
  练: '練',
  记: '記',
  录: '錄',
  产: '產',
  软: '軟',
  决: '決',
  显: '顯',
  隐: '隱',
  导: '導',
  设: '設',
  调: '調',
  帮: '幫',
  单: '單',
  词: '詞',
  义: '義',
  释: '釋',
  译: '譯',
  简: '簡',
  杂: '雜',
  连: '連',
  离: '離',
  断: '斷',
  传: '傳',
  输: '輸',
  报: '報',
  测: '測',
  试: '試',
  评: '評',
  价: '價',
  奖: '獎',
  励: '勵',
  护: '護',
  卫: '衛',
  环: '環',
  战: '戰',
  胜: '勝',
  负: '負',
  运: '運',
  赛: '賽',
  队: '隊',
  员: '員',
  场: '場',
  馆: '館',
  医: '醫',
  药: '藥',
  伤: '傷',
  爱: '愛',
  觉: '覺',
  兴: '興',
  乐: '樂',
  惊: '驚',
  紧: '緊',
  张: '張',
  担: '擔',
  满: '滿',
  愿: '願',
  请: '請',
  谢: '謝',
  节: '節',
  岁: '歲',
  亿: '億',
  万: '萬',
  两: '兩',
  双: '雙',
  几: '幾',
  边: '邊',
  层: '層',
  区: '區',
  国: '國',
  飞: '飛',
  机: '機',
  桥: '橋',
  铁: '鐵',
  灯: '燈',
  热: '熱',
  风: '風',
  阳: '陽',
  阴: '陰',
  鸟: '鳥',
  鱼: '魚',
  兽: '獸',
  树: '樹',
  农: '農',
  粮: '糧',
  饮: '飲',
  饭: '飯',
  汤: '湯',
  买: '買',
  卖: '賣',
  钱: '錢',
  银: '銀',
  币: '幣',
  贵: '貴',
  穷: '窮',
  红: '紅',
  绿: '綠',
  蓝: '藍',
  黄: '黃',
  头: '頭',
  脸: '臉',
  脚: '腳',
  脏: '臟',
  气: '氣',
  质: '質',
  温: '溫',
  压: '壓',
  齐: '齊',
  乱: '亂',
  稳: '穩',
  坏: '壞',
  旧: '舊',
  远: '遠',
  强: '強',
  宽: '寬',
  浅: '淺',
  湿: '濕',
  响: '響',
  静: '靜',
  鲜: '鮮',
  艳: '豔',
  丽: '麗',
  优: '優',
  赢: '贏',
  杀: '殺',
  丢: '丟',
  捡: '撿',
  举: '舉',
  摇: '搖',
  滚: '滾',
  梦: '夢',
  谈: '談',
  话: '話',
  讲: '講',
  讨: '討',
  论: '論',
  辩: '辯',
  争: '爭',
  骂: '罵',
  夸: '誇',
  赞: '讚',
  赏: '賞',
  罚: '罰',
  骗: '騙',
  抢: '搶',
  签: '簽',
  订: '訂',
  绝: '絕',
  坚: '堅',
  弃: '棄',
  参: '參',
  与: '與',
  闭: '閉',
  锁: '鎖',
  钥: '鑰',
  门: '門',
  墙: '牆',
  顶: '頂',
  楼: '樓',
  厅: '廳',
  厨: '廚',
  柜: '櫃',
  镜: '鏡',
  纸: '紙',
  笔: '筆',
  砚: '硯',
  画: '畫',
  剑: '劍',
  枪: '槍',
  弹: '彈',
  烧: '燒',
  冻: '凍',
  补: '補',
  筑: '築',
  毁: '毀',
  灭: '滅',
  养: '養',
  烂: '爛',
  愈: '癒',
  饿: '餓',
  饱: '飽',
  聪: '聰',
  懒: '懶',
  劳: '勞',
  闲: '閒',
  贱: '賤',
  恶: '惡',
  顺: '順',
  畅: '暢',
  碍: '礙',
  难: '難',
  险: '險',
  涩: '澀',
}

export function normalizeLookupQuery(raw: unknown): NormalizedLookupQuery {
  if (typeof raw !== 'string') return { ok: false, error: 'invalid_query' }
  const replaced = raw.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
  const cleaned = replaced.replace(EDGE_PUNCTUATION_RE, '').replace(/'s$/i, (m) => (replaced.includes(' ') ? m : ''))
  if (!cleaned) return { ok: false, error: 'empty_query' }
  if (cleaned.length > 40) return { ok: false, error: 'too_long' }
  if (!ALLOWED_QUERY_RE.test(cleaned)) return { ok: false, error: 'invalid_query' }
  const words = cleaned.split(' ').filter(Boolean)
  if (words.length > 3) return { ok: false, error: 'too_many_words' }
  const display = words.join(' ')
  return {
    ok: true,
    key: display.toLowerCase(),
    display,
    wordCount: words.length,
  }
}

export function generateLemmaCandidates(rawKey: string): string[] {
  const key = rawKey.trim().toLowerCase()
  if (!key || key.includes(' ')) return []
  const candidates: string[] = []
  const push = (value: string) => {
    const clean = value.trim().toLowerCase()
    if (clean && clean !== key && /^[a-z][a-z'\-]*$/.test(clean) && !candidates.includes(clean)) {
      candidates.push(clean)
    }
  }

  for (const irregular of IRREGULAR_LEMMAS[key] ?? []) push(irregular)

  if (key.endsWith("'s") && key.length > 3) {
    push(key.slice(0, -2))
  }
  if (key.endsWith('ies') && key.length > 4) {
    push(key.slice(0, -3) + 'y')
  }
  if (key.endsWith('ves') && key.length > 4) {
    push(key.slice(0, -3) + 'f')
    push(key.slice(0, -3) + 'fe')
  }
  if (/(ches|shes|sses|xes|zes|oes)$/.test(key) && key.length > 4) {
    push(key.slice(0, -2))
  }
  if (key.endsWith('s') && !key.endsWith('ss') && key.length > 3) {
    push(key.slice(0, -1))
  }
  if (key.endsWith('ied') && key.length > 4) {
    push(key.slice(0, -3) + 'y')
  }
  if (key.endsWith('ed') && key.length > 4) {
    const stem = key.slice(0, -2)
    push(stem)
    push(stem + 'e')
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1))
    }
  }
  if (key.endsWith('ing') && key.length > 5) {
    const stem = key.slice(0, -3)
    push(stem)
    push(stem + 'e')
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1))
    }
  }
  if (key.endsWith('iest') && key.length > 5) {
    push(key.slice(0, -4) + 'y')
  } else if (key.endsWith('est') && key.length > 5) {
    push(key.slice(0, -3))
    push(key.slice(0, -2))
  }
  if (key.endsWith('ier') && key.length > 4) {
    push(key.slice(0, -3) + 'y')
  } else if (key.endsWith('er') && key.length > 4) {
    push(key.slice(0, -2))
    push(key.slice(0, -1))
  }

  return candidates
}

export function normalizePartOfSpeech(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim().toLowerCase()
  if (!trimmed) return null
  return POS_MAP[trimmed] ?? trimmed.slice(0, 12)
}

export function normalizeIpa(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const cleaned = raw.trim().replace(/^\/+|\/+$/g, '').trim()
  return cleaned ? cleaned.slice(0, 64) : null
}

function normalizeAudioUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  let url = raw.trim()
  if (!url) return null
  if (url.startsWith('//')) url = `https:${url}`
  if (!url.startsWith('https://')) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' ? parsed.toString() : null
  } catch {
    return null
  }
}

export interface ParsedFreeDictionary {
  headword: string
  ipa: string | null
  audioUrl: string | null
  partOfSpeech: string | null
  definitionEn: string | null
}

export function parseFreeDictionaryPayload(payload: unknown): ParsedFreeDictionary | null {
  if (!Array.isArray(payload) || payload.length === 0) return null
  const first = payload[0]
  if (!first || typeof first !== 'object') return null
  const entry = first as Record<string, unknown>
  const headword = typeof entry.word === 'string' && entry.word.trim() ? entry.word.trim() : ''
  if (!headword) return null

  let ipa = normalizeIpa(entry.phonetic)
  let preferredAudio: string | null = null
  let fallbackAudio: string | null = null

  if (Array.isArray(entry.phonetics)) {
    for (const item of entry.phonetics) {
      if (!item || typeof item !== 'object') continue
      const p = item as Record<string, unknown>
      if (!ipa) ipa = normalizeIpa(p.text)
      const audio = normalizeAudioUrl(p.audio)
      if (audio) {
        if (/-us\.mp3|\bus\b/i.test(audio)) {
          preferredAudio = audio
          if (normalizeIpa(p.text)) ipa = normalizeIpa(p.text)
        } else if (!fallbackAudio) {
          fallbackAudio = audio
        }
      }
    }
  }

  let partOfSpeech: string | null = null
  let definitionEn: string | null = null
  if (Array.isArray(entry.meanings)) {
    for (const m of entry.meanings) {
      if (!m || typeof m !== 'object') continue
      const meaning = m as Record<string, unknown>
      if (!partOfSpeech) partOfSpeech = normalizePartOfSpeech(meaning.partOfSpeech)
      if (!definitionEn && Array.isArray(meaning.definitions)) {
        for (const d of meaning.definitions) {
          if (d && typeof d === 'object' && typeof (d as Record<string, unknown>).definition === 'string') {
            const text = ((d as Record<string, unknown>).definition as string).trim()
            if (text) {
              definitionEn = text.length > 180 ? `${text.slice(0, 177).trimEnd()}…` : text
              break
            }
          }
        }
      }
      if (partOfSpeech && definitionEn) break
    }
  }

  return {
    headword,
    ipa,
    audioUrl: preferredAudio ?? fallbackAudio,
    partOfSpeech,
    definitionEn,
  }
}

export function convertCommonSimplifiedToTraditional(text: string): string {
  let out = ''
  for (const ch of text) {
    out += SIMPLIFIED_TO_TRADITIONAL[ch] ?? ch
  }
  return out
}

const CJK_RE = /[\u4e00-\u9fff]/u

function sanitizeZhGloss(raw: string, originalKey: string): { text: string; wasSimplified: boolean } | null {
  const withoutTags = raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  if (!withoutTags) return null
  if (/MYMEMORY WARNING|QUERY LENGTH LIMIT|PLEASE SELECT TWO DISTINCT|INVALID EMAIL/i.test(withoutTags)) {
    return null
  }
  if (withoutTags.toLowerCase() === originalKey.toLowerCase()) return null
  if (!CJK_RE.test(withoutTags)) return null
  const stripped = withoutTags.replace(/[。.!！]+$/u, '').trim()
  if (!stripped) return null
  const converted = convertCommonSimplifiedToTraditional(stripped)
  const wasSimplified = converted !== stripped
  const text = converted.length > 80 ? `${converted.slice(0, 77).trimEnd()}…` : converted
  return { text, wasSimplified }
}

// Reviewed, context-independent senses. Lesson vocabulary takes precedence in the reader.
const reviewed = new Map<string, string>([
  ['geometry', '幾何學'],
  ['heat', '熱、熱度；加熱'],
  ['it', '它；可用來指事物、天氣或時間'],
  ['following', '接下來的；跟隨'],
  ['constitution', '憲法；組成；體質'],
  ['legal code', '法典'],
  ['on', '在……上；開啟；關於'],
  ['the', '定冠詞，指特定的人或事物'],
  ['at', '在（某個地點或時間）'],
  ['focuses', '聚焦；專注於'],
  ['bad', '壞的；不好的'],
  ['clear', '清楚的；清除'],
  ['from', '從；來自'],
  ['instead', '反而；改為'],
  ['legal', '法律的；合法的'],
  ['surprising', '令人驚訝的'],
  ['ranked', '排名；列為'],
  ['rules', '規則；統治'],
  ['anthropic', '人類的；與人類有關的'],
])

export function reviewedMeaning(key: string) {
  return reviewed.get(key.toLowerCase())
}

export function parseMyMemoryPayload(payload: unknown, originalKey: string): string | null {
  if (!payload || typeof payload !== 'object') return null
  const data = payload as Record<string, unknown>
  const responseData = data.responseData && typeof data.responseData === 'object'
    ? data.responseData as Record<string, unknown>
    : null
  const isSingleWord = !originalKey.trim().includes(' ')

  type Candidate = { text: string; wasSimplified: boolean; quality: number; match: number; fromPrimary: boolean }
  const scored: Candidate[] = []

  const addCandidate = (raw: unknown, quality: number, match: number, fromPrimary: boolean) => {
    if (typeof raw !== 'string') return
    const cleaned = sanitizeZhGloss(raw, originalKey)
    if (!cleaned) return
    if (scored.some((c) => c.text === cleaned.text)) return
    scored.push({
      text: cleaned.text,
      wasSimplified: cleaned.wasSimplified,
      quality,
      match,
      fromPrimary,
    })
  }

  addCandidate(responseData?.translatedText, 70, Number(responseData?.match ?? 0), true)

  if (Array.isArray(data.matches)) {
    for (const rawMatch of data.matches) {
      if (!rawMatch || typeof rawMatch !== 'object') continue
      const m = rawMatch as Record<string, unknown>
      const seg = typeof m.segment === 'string' ? m.segment.trim().toLowerCase() : ''
      const matchScore = Number(m.match ?? 0)
      // A high fuzzy score for a different segment is not a translation of this word.
      if (seg !== originalKey.toLowerCase()) continue
      addCandidate(m.translation, Number(m.quality ?? 0), matchScore, false)
    }
  }

  if (scored.length === 0) return null

  const rank = (c: Candidate) => {
    // Prefer natively Traditional Chinese entries over Simplified-converted UI TMs.
    let score = c.wasSimplified ? 0 : 100
    score += Math.min(c.quality, 100) * 0.4
    score += Math.min(c.match, 1) * 20
    if (isSingleWord && c.text.length <= 4) score += 10
    if (c.fromPrimary) score += 2
    return score
  }

  scored.sort((a, b) => rank(b) - rank(a))
  return scored[0].text
}

export function parseWiktionaryZhPayload(payload: unknown, originalKey: string): string | null {
  if (!payload || typeof payload !== 'object') return null
  const query = (payload as Record<string, unknown>).query
  if (!query || typeof query !== 'object') return null
  const pages = (query as Record<string, unknown>).pages
  if (!pages || typeof pages !== 'object') return null

  for (const page of Object.values(pages as Record<string, unknown>)) {
    if (!page || typeof page !== 'object') continue
    const extract = (page as Record<string, unknown>).extract
    if (typeof extract !== 'string') continue
    const lines = extract
      .split(/\r?\n/g)
      .map((line) => line.trim())
      .filter((line) => line && !/^=+.*=+$/.test(line) && !/^\[.*\]$/.test(line))
    for (const line of lines) {
      const cleaned = sanitizeZhGloss(line.replace(/^[0-9]+[.)、]\s*/, ''), originalKey)
      if (cleaned) return cleaned.text
    }
  }
  return null
}

export function buildDictionaryLookupResult(input: {
  display: string
  key: string
  dict: ParsedFreeDictionary | null
  dictLemma: string | null
  meaningZh: string | null
  meaningSource: string | null
}): DictionaryLookupEntry | null {
  const { display, key, dict, dictLemma } = input
  const verified = reviewedMeaning(key)
  const meaningZh = verified ?? input.meaningZh
  const meaningSource = verified ? 'reviewed' : input.meaningSource
  if (!dict && !meaningZh) return null

  const headword = dict?.headword ?? display
  const lemma = dictLemma && dictLemma.toLowerCase() !== key ? dictLemma : null
  const sources = [dict ? 'freedict' : null, meaningSource].filter(Boolean) as string[]

  return {
    headword,
    lemma,
    partOfSpeech: dict?.partOfSpeech ?? null,
    ipa: dict?.ipa ?? null,
    audioUrl: dict?.audioUrl ?? null,
    meaningZh: meaningZh ?? null,
    definitionEn: dict?.definitionEn ?? null,
    source: sources.join('+') || 'none',
  }
}
