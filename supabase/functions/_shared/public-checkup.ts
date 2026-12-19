export type CheckupGradeStage = 'incoming_grade_7' | 'grade_7' | 'grade_8' | 'grade_9'
export type CheckupDomain = 'vocabulary' | 'grammar' | 'reading'
export type CheckupStatus = 'secure' | 'developing' | 'needs_support'
export type BaselineLevelValue = 'needs-support' | 'developing' | 'on-level' | 'advanced'

export type RawCheckupChoice = {
  id: string
  text: string
}

export type RawCheckupPassage = {
  id: string
  title: string
  content: string
  word_count?: number
  wordCount?: number
  grade_band?: string
  gradeBand?: string
  status?: string
}

export type RawCheckupItem = {
  id: string
  domain: CheckupDomain
  skill: string
  difficulty: number
  grade_band?: string
  gradeBand?: string
  response_type?: string
  responseType?: string
  passage_id?: string | null
  passageId?: string | null
  prompt: string
  choices: RawCheckupChoice[] | null
  correct_choice?: string | null
  correctChoice?: string | null
  status?: string
}

export type SanitizedCheckupItem = {
  id: string
  domain: CheckupDomain
  domainLabelZh: string
  skill: string
  skillLabelZh: string
  prompt: string
  choices: RawCheckupChoice[]
  passage: {
    id: string
    title: string
    content: string
  } | null
}

export type CheckupSubmissionResponse = {
  itemId: string
  choiceId: string | null
  skipped?: boolean
}

export type CheckupDomainSummary = {
  domain: CheckupDomain
  labelZh: string
  correct: number
  total: number
  skipped: number
  status: CheckupStatus
  statusLabelZh: string
}

export type CheckupFocusSkill = {
  skill: string
  skillLabelZh: string
  domain: CheckupDomain
  domainLabelZh: string
  tipZh: string
}

export type CheckupItemReview = {
  itemId: string
  order: number
  domain: CheckupDomain
  domainLabelZh: string
  skill: string
  skillLabelZh: string
  prompt: string
  choices: RawCheckupChoice[]
  selectedChoiceId: string | null
  selectedChoiceText: string | null
  correctChoiceId: string
  correctChoiceText: string
  isCorrect: boolean
  skipped: boolean
}

export type CheckupResultSummary = {
  gradeStage: CheckupGradeStage
  gradeStageLabelZh: string
  totalItems: number
  correctCount: number
  skippedCount: number
  overallHeadlineZh: string
  overallSummaryZh: string
  domainSummaries: CheckupDomainSummary[]
  focusSkills: CheckupFocusSkill[]
  itemReviews: CheckupItemReview[]
  suggestedProfilePatch: {
    grade: number
    gradeStage: CheckupGradeStage
    baselineLevel: BaselineLevelValue
    vocabularyLevel: BaselineLevelValue
    grammarLevel: BaselineLevelValue
    readingLevel: BaselineLevelValue
    knownWeaknesses: string
  }
}

export const CHECKUP_ITEM_COUNT = 8

export const CHECKUP_GRADE_STAGE_LABELS: Record<CheckupGradeStage, string> = {
  incoming_grade_7: '小六升國一',
  grade_7: '國一',
  grade_8: '國二',
  grade_9: '國三',
}

export const CHECKUP_DOMAIN_LABELS: Record<CheckupDomain, string> = {
  vocabulary: '單字',
  grammar: '文法',
  reading: '閱讀',
}

export const CHECKUP_STATUS_LABELS: Record<CheckupStatus, string> = {
  secure: '基礎穩固',
  developing: '正在建立',
  needs_support: '優先補強',
}

export const CHECKUP_SKILL_LABELS: Record<string, string> = {
  core_vocabulary: '核心單字',
  contextual_meaning: '情境字義',
  word_form_usage: '詞性與用法',
  basic_sentence_structure: '基本句型',
  verb_tense_agreement: '時態與主詞動詞一致',
  questions_and_negatives: '問句與否定',
  modifiers_and_relations: '修飾語與關係表達',
  complex_structures: '複合句型',
  explicit_information: '找文章重點資訊',
  main_idea: '掌握段落主旨',
  vocabulary_in_context: '從上下文猜字義',
  inference: '推論理解',
  information_integration: '跨句資訊整合',
}

export const CHECKUP_SKILL_TIPS: Record<string, string> = {
  core_vocabulary: '先每天認識 3–5 個生活高頻單字，搭配一句短例句記最有效。',
  contextual_meaning: '記單字時別只背中文，試著看看它在整句話裡扮演的意思。',
  word_form_usage: '留意名詞、動詞、形容詞在句子裡的位置，少背死規則就能選對。',
  basic_sentence_structure: '練習先抓出句子的主角（主詞）和動作（動詞），句子就不容易亂掉。',
  verb_tense_agreement: '看到時間關鍵字（例如 yesterday / every day）就先圈起來，提醒自己檢查動詞變化。',
  questions_and_negatives: '做問句和否定句時，特別檢查 be 動詞或 do/does/did 有沒有出現並配對主角。',
  modifiers_and_relations: '多看形容詞、副詞或介系詞接在哪個字後面，習慣常見搭配就能更快讀懂。',
  complex_structures: '長句子不用一次看完，試著從連接詞（because / when / that）切兩段讀會清楚很多。',
  explicit_information: '閱讀題先看題目問什麼，再回文章找同一組關鍵字，準確率會立刻提高。',
  main_idea: '讀完短文先問自己一句話：「這段主要在講什麼？」抓大方向就不容易被細節騙到。',
  vocabulary_in_context: '遇到沒背過的字別緊張，先看前後句是開心、擔心還是對比，通常就能推出意思。',
  inference: '答案常不會一字不差寫在文章裡，練習把兩個線索連在一起想想「作者沒明說的是什麼」。',
  information_integration: '遇到比較時間、地點或人物的題目，先用筆簡單寫下各自條件，就不容易看混。',
}

export function isValidCheckupGradeStage(value: unknown): value is CheckupGradeStage {
  return (
    value === 'incoming_grade_7' ||
    value === 'grade_7' ||
    value === 'grade_8' ||
    value === 'grade_9'
  )
}

function getGradeNumber(gradeStage: CheckupGradeStage): number {
  if (gradeStage === 'grade_8') return 8
  if (gradeStage === 'grade_9') return 9
  return 7
}

function getTargetDifficultyRange(gradeStage: CheckupGradeStage): [number, number] {
  switch (gradeStage) {
    case 'incoming_grade_7':
      return [1, 2]
    case 'grade_7':
      return [1, 3]
    case 'grade_8':
      return [2, 4]
    case 'grade_9':
      return [3, 5]
  }
}

function getPreferredGradeBands(gradeStage: CheckupGradeStage): string[] {
  switch (gradeStage) {
    case 'incoming_grade_7':
    case 'grade_7':
      return ['grade_7', 'all', 'mixed']
    case 'grade_8':
      return ['grade_8', 'grade_7', 'all', 'mixed']
    case 'grade_9':
      return ['grade_9', 'grade_8', 'all', 'mixed']
  }
}

function itemResponseType(item: RawCheckupItem): string {
  return item.response_type ?? item.responseType ?? ''
}

function itemPassageId(item: RawCheckupItem): string | null {
  return item.passage_id ?? item.passageId ?? null
}

function itemGradeBand(item: RawCheckupItem): string {
  return item.grade_band ?? item.gradeBand ?? 'all'
}

function itemCorrectChoice(item: RawCheckupItem): string {
  return (item.correct_choice ?? item.correctChoice ?? '').trim()
}

function passageWordCount(passage: RawCheckupPassage): number {
  return passage.word_count ?? passage.wordCount ?? 999
}

function passageGradeBand(passage: RawCheckupPassage): string {
  return passage.grade_band ?? passage.gradeBand ?? 'mixed'
}

function isEligibleSingleChoice(item: RawCheckupItem): boolean {
  if (item.status && item.status !== 'active') return false
  if (itemResponseType(item) !== 'single_choice') return false
  if (!Array.isArray(item.choices) || item.choices.length < 2) return false
  if (!itemCorrectChoice(item)) return false
  return true
}

function shuffle<T>(list: readonly T[], rng: () => number): T[] {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = copy[i]
    copy[i] = copy[j]
    copy[j] = tmp
  }
  return copy
}

function pickDistinctSkills(
  pool: readonly RawCheckupItem[],
  count: number,
  gradeStage: CheckupGradeStage,
  rng: () => number,
): RawCheckupItem[] {
  const [minDiff, maxDiff] = getTargetDifficultyRange(gradeStage)
  const preferredBands = getPreferredGradeBands(gradeStage)

  const inRange = pool.filter((item) => item.difficulty >= minDiff && item.difficulty <= maxDiff)
  const preferred = inRange.filter((item) => preferredBands.includes(itemGradeBand(item)))

  const orderedTiers = [
    shuffle(preferred, rng),
    shuffle(inRange.filter((item) => !preferredBands.includes(itemGradeBand(item))), rng),
    shuffle(pool.filter((item) => item.difficulty < minDiff || item.difficulty > maxDiff), rng),
  ]

  const picked: RawCheckupItem[] = []
  const pickedIds = new Set<string>()
  const pickedSkills = new Set<string>()

  // First pass: prefer distinct skills
  for (const tier of orderedTiers) {
    for (const item of tier) {
      if (picked.length >= count) break
      if (pickedIds.has(item.id) || pickedSkills.has(item.skill)) continue
      picked.push(item)
      pickedIds.add(item.id)
      pickedSkills.add(item.skill)
    }
  }

  // Fallback pass: fill remaining if distinct skills weren't enough
  for (const tier of orderedTiers) {
    for (const item of tier) {
      if (picked.length >= count) break
      if (pickedIds.has(item.id)) continue
      picked.push(item)
      pickedIds.add(item.id)
    }
  }

  return picked
}

export function assembleCheckupItems(
  allItems: readonly RawCheckupItem[],
  allPassages: readonly RawCheckupPassage[],
  gradeStage: CheckupGradeStage,
  rng: () => number = Math.random,
): { items: RawCheckupItem[]; passage: RawCheckupPassage | null } {
  const activeItems = allItems.filter(isEligibleSingleChoice)
  const activePassageMap = new Map<string, RawCheckupPassage>()
  for (const passage of allPassages) {
    if (!passage.status || passage.status === 'active') {
      activePassageMap.set(passage.id, passage)
    }
  }

  const vocabPool = activeItems.filter((item) => item.domain === 'vocabulary')
  const grammarPool = activeItems.filter((item) => item.domain === 'grammar')
  const readingPool = activeItems.filter((item) => {
    if (item.domain !== 'reading') return false
    const pid = itemPassageId(item)
    return Boolean(pid && activePassageMap.has(pid))
  })

  const selectedVocab = pickDistinctSkills(vocabPool, 2, gradeStage, rng)
  const selectedGrammar = pickDistinctSkills(grammarPool, 3, gradeStage, rng)

  // Group reading items by passage and pick a concise passage matching the grade band
  const byPassage = new Map<string, RawCheckupItem[]>()
  for (const item of readingPool) {
    const pid = itemPassageId(item)!
    const list = byPassage.get(pid) ?? []
    list.push(item)
    byPassage.set(pid, list)
  }

  const preferredBands = getPreferredGradeBands(gradeStage)
  const [minDiff, maxDiff] = getTargetDifficultyRange(gradeStage)

  const candidatePassages: Array<{
    passage: RawCheckupPassage
    items: RawCheckupItem[]
    score: number
  }> = []

  for (const [pid, items] of byPassage.entries()) {
    if (items.length < 3) continue
    const passage = activePassageMap.get(pid)!
    const wc = passageWordCount(passage)
    const band = passageGradeBand(passage)
    const inRangeCount = items.filter((i) => i.difficulty >= minDiff && i.difficulty <= maxDiff).length
    const bandMatch = preferredBands.includes(band) ? 2 : 0
    // Prefer shorter mobile-friendly passages (<= 220 words) that still match grade band & difficulty
    const lengthScore = wc <= 180 ? 3 : wc <= 240 ? 2 : wc <= 320 ? 1 : 0
    candidatePassages.push({
      passage,
      items,
      score: bandMatch * 10 + lengthScore * 4 + inRangeCount,
    })
  }

  candidatePassages.sort((a, b) => b.score - a.score)

  let selectedPassage: RawCheckupPassage | null = null
  let selectedReading: RawCheckupItem[] = []

  if (candidatePassages.length > 0) {
    const topScore = candidatePassages[0].score
    const topTier = candidatePassages.filter((c) => c.score >= topScore - 4).slice(0, 6)
    const chosen = topTier[Math.floor(rng() * topTier.length)] ?? candidatePassages[0]
    selectedPassage = chosen.passage
    selectedReading = pickDistinctSkills(chosen.items, 3, gradeStage, rng)
  }

  const combined = [...selectedVocab, ...selectedGrammar, ...selectedReading]
  if (combined.length < CHECKUP_ITEM_COUNT) {
    throw new Error('insufficient_checkup_items')
  }

  return {
    items: combined.slice(0, CHECKUP_ITEM_COUNT),
    passage: selectedPassage,
  }
}

export function sanitizeCheckupItem(
  item: RawCheckupItem,
  passage: RawCheckupPassage | null,
): SanitizedCheckupItem {
  const pid = itemPassageId(item)
  const attachPassage = item.domain === 'reading' && passage && pid === passage.id
  return {
    id: item.id,
    domain: item.domain,
    domainLabelZh: CHECKUP_DOMAIN_LABELS[item.domain],
    skill: item.skill,
    skillLabelZh: CHECKUP_SKILL_LABELS[item.skill] ?? item.skill,
    prompt: item.prompt,
    choices: (item.choices ?? []).map((c) => ({ id: c.id, text: c.text })),
    passage: attachPassage
      ? {
          id: passage.id,
          title: passage.title,
          content: passage.content,
        }
      : null,
  }
}

function domainStatusFromScore(correct: number, total: number): CheckupStatus {
  if (total <= 0) return 'developing'
  const ratio = correct / total
  if (ratio >= 0.99) return 'secure'
  if (total === 2) return correct === 1 ? 'developing' : 'needs_support'
  if (ratio >= 0.66) return 'developing'
  return 'needs_support'
}

function baselineFromRatio(correct: number, total: number): BaselineLevelValue {
  if (total <= 0) return 'developing'
  const ratio = correct / total
  if (ratio >= 0.875) return 'on-level'
  if (ratio >= 0.625) return 'developing'
  return 'needs-support'
}

export function gradeCheckupSubmission(
  items: readonly RawCheckupItem[],
  responses: readonly CheckupSubmissionResponse[],
  gradeStage: CheckupGradeStage,
): CheckupResultSummary {
  const responseMap = new Map<string, CheckupSubmissionResponse>()
  for (const r of responses) {
    if (r && typeof r.itemId === 'string') {
      responseMap.set(r.itemId, r)
    }
  }

  const domainBuckets: Record<CheckupDomain, { correct: number; total: number; skipped: number }> = {
    vocabulary: { correct: 0, total: 0, skipped: 0 },
    grammar: { correct: 0, total: 0, skipped: 0 },
    reading: { correct: 0, total: 0, skipped: 0 },
  }

  const missedSkillOrder: Array<{ skill: string; domain: CheckupDomain; skipped: boolean }> = []
  const itemReviews: CheckupItemReview[] = []

  let correctCount = 0
  let skippedCount = 0

  items.forEach((item, index) => {
    const resp = responseMap.get(item.id)
    const correctChoiceId = itemCorrectChoice(item)
    const choices = (item.choices ?? []).map((c) => ({ id: c.id, text: c.text }))
    const skipped = !resp || resp.skipped === true || !resp.choiceId
    const selectedChoiceId = skipped ? null : (resp?.choiceId ?? null)
    const isCorrect = !skipped && selectedChoiceId === correctChoiceId

    const bucket = domainBuckets[item.domain]
    bucket.total += 1
    if (skipped) {
      bucket.skipped += 1
      skippedCount += 1
    }
    if (isCorrect) {
      bucket.correct += 1
      correctCount += 1
    } else {
      missedSkillOrder.push({ skill: item.skill, domain: item.domain, skipped })
    }

    const selectedText = selectedChoiceId
      ? choices.find((c) => c.id === selectedChoiceId)?.text ?? null
      : null
    const correctText = choices.find((c) => c.id === correctChoiceId)?.text ?? correctChoiceId

    itemReviews.push({
      itemId: item.id,
      order: index + 1,
      domain: item.domain,
      domainLabelZh: CHECKUP_DOMAIN_LABELS[item.domain],
      skill: item.skill,
      skillLabelZh: CHECKUP_SKILL_LABELS[item.skill] ?? item.skill,
      prompt: item.prompt,
      choices,
      selectedChoiceId,
      selectedChoiceText: selectedText,
      correctChoiceId,
      correctChoiceText: correctText,
      isCorrect,
      skipped,
    })
  })

  const domainSummaries: CheckupDomainSummary[] = (['vocabulary', 'grammar', 'reading'] as const).map(
    (domain) => {
      const b = domainBuckets[domain]
      const status = domainStatusFromScore(b.correct, b.total)
      return {
        domain,
        labelZh: CHECKUP_DOMAIN_LABELS[domain],
        correct: b.correct,
        total: b.total,
        skipped: b.skipped,
        status,
        statusLabelZh: CHECKUP_STATUS_LABELS[status],
      }
    },
  )

  const seenFocus = new Set<string>()
  const focusSkills: CheckupFocusSkill[] = []
  for (const miss of missedSkillOrder) {
    if (focusSkills.length >= 2) break
    if (seenFocus.has(miss.skill)) continue
    seenFocus.add(miss.skill)
    focusSkills.push({
      skill: miss.skill,
      skillLabelZh: CHECKUP_SKILL_LABELS[miss.skill] ?? miss.skill,
      domain: miss.domain,
      domainLabelZh: CHECKUP_DOMAIN_LABELS[miss.domain],
      tipZh: CHECKUP_SKILL_TIPS[miss.skill] ?? '先從短句子與生活例句開始練習，慢慢把觀念接起來就好。',
    })
  }

  const totalItems = items.length
  const gradeStageLabelZh = CHECKUP_GRADE_STAGE_LABELS[gradeStage]

  let overallHeadlineZh = '已經找到最值得先補的地方囉'
  let overallSummaryZh = `這 8 題答對了 ${correctCount} 題${skippedCount > 0 ? `（有 ${skippedCount} 題先跳過）` : ''}。這不是考試分數，只是幫我們看清楚：接下來先陪孩子把力氣花在哪裡最有效。`

  if (correctCount === totalItems) {
    overallHeadlineZh = '這 8 題全部答對，基礎很不錯！'
    overallSummaryZh = `這 ${totalItems} 題${gradeStageLabelZh}方向的題目孩子都穩穩答對了。接下來可以透過更有趣的長篇閱讀與會考推論題，慢慢把難度往上拉。`
  } else if (correctCount >= 6) {
    overallHeadlineZh = '底子很穩，把 1–2 個小關卡補起來就會順很多'
    overallSummaryZh = `這 ${totalItems} 題答對 ${correctCount} 題。孩子大多數基礎都有抓到，只要先加強下面標出來的重點，閱讀與寫題都會更輕鬆。`
  } else if (correctCount >= 3) {
    overallHeadlineZh = '有抓到方向了，先從最容易見效的觀念開始'
    overallSummaryZh = `這 ${totalItems} 題答對 ${correctCount} 題${skippedCount > 0 ? `（跳過 ${skippedCount} 題）` : ''}。不用一次全部補完，先把下面 1–2 個重點練熟，信心就會慢慢回來。`
  } else {
    overallHeadlineZh = '現在開始補剛剛好，先把最常用的基礎接起來'
    overallSummaryZh = `這 ${totalItems} 題答對 ${correctCount} 題${skippedCount > 0 ? `（跳過 ${skippedCount} 題）` : ''}。別擔心，先從孩子喜歡的短主題和基礎句型出發，每天 10 分鐘就會看到不一樣。`
  }

  const vocabBucket = domainBuckets.vocabulary
  const grammarBucket = domainBuckets.grammar
  const readingBucket = domainBuckets.reading

  const knownWeaknesses = focusSkills.length > 0
    ? `3 分鐘弱點體檢建議優先練習：${focusSkills.map((s) => `${s.domainLabelZh}（${s.skillLabelZh}）`).join('、')}。`
    : ''

  return {
    gradeStage,
    gradeStageLabelZh,
    totalItems,
    correctCount,
    skippedCount,
    overallHeadlineZh,
    overallSummaryZh,
    domainSummaries,
    focusSkills,
    itemReviews,
    suggestedProfilePatch: {
      grade: getGradeNumber(gradeStage),
      gradeStage,
      baselineLevel: baselineFromRatio(correctCount, totalItems),
      vocabularyLevel: baselineFromRatio(vocabBucket.correct, vocabBucket.total),
      grammarLevel: baselineFromRatio(grammarBucket.correct, grammarBucket.total),
      readingLevel: baselineFromRatio(readingBucket.correct, readingBucket.total),
      knownWeaknesses,
    },
  }
}
