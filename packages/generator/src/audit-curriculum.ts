import { instructionTexts } from './instruction-content.js'
import { access, readFile } from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'
import { findForbiddenPersonalizationJargon, validateCurriculumPackage, type CurriculumValidationResult } from './validate-curriculum-package.js'
import type { CurriculumPackage } from './curriculum-package-schema.js'
import { extractBlockTexts, resolveQuestionAnswerLetter } from './normalize-curriculum-package.js'
import vocabulary2000 from './curriculum-maps/official/vocabulary-2000.json' with { type: 'json' }
import { evaluateWorkloadFit, isWithinWorkloadExceptionBand, WORKLOAD_BUDGET_EXCEPTION_CHECK_ID } from './workload-fit.js'
import { auditCapPrecedentPackage, auditReadingEvidenceBoundary } from './cap-precedent-audit.js'
import { normalizePromptVersion, isPromptVersionGte } from './engine-version.js'
import { auditLexicalRetrievalQuality } from './lexical-retrieval-audit.js'

export { normalizePromptVersion, isPromptVersionGte }

export type CurriculumAuditBudget = number | { targetMinutes?: number; declaredWeeklyMinutes?: number; declaredBudgetMinutes?: number }

export type CurriculumAuditTier = 'auto-derived' | 'structural-critical' | 'semantic-critical'

export type CurriculumAuditFinding = {
  tier: CurriculumAuditTier
  dimension: string
  severity: 'info' | 'warning' | 'critical'
  message: string
}

export type CurriculumAuditReport = {
  passed: boolean
  findings: CurriculumAuditFinding[]
  summary: { questions: number; words: number; targets: number; tokenEfficiencySignals: number }
}

const canonicalVocabSet = new Set(vocabulary2000.map((v) => v.word.toLowerCase()))

const IRREGULAR_BASE_FORMS: Readonly<Record<string, string>> = {
  // be / have / do
  has: 'have', had: 'have', having: 'have',
  am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be',
  does: 'do', did: 'do', done: 'do', doing: 'do',
  // irregular verbs
  ate: 'eat', eaten: 'eat',
  became: 'become', begun: 'begin', began: 'begin',
  bit: 'bite', bitten: 'bite',
  blew: 'blow', blown: 'blow',
  broke: 'break', broken: 'break',
  bought: 'buy', brought: 'bring', built: 'build',
  caught: 'catch', chose: 'choose', chosen: 'choose',
  came: 'come', cost: 'cost', cut: 'cut',
  drawn: 'draw', drew: 'draw', driven: 'drive', drove: 'drive',
  drank: 'drink', drunk: 'drink',
  fallen: 'fall', fell: 'fall', felt: 'feel',
  found: 'find', flown: 'fly', flew: 'fly',
  forgot: 'forget', forgotten: 'forget',
  froze: 'freeze', frozen: 'freeze',
  gave: 'give', given: 'give', went: 'go', gone: 'go',
  grew: 'grow', grown: 'grow',
  heard: 'hear', held: 'hold', kept: 'keep',
  knew: 'know', known: 'know',
  laid: 'lay', led: 'lead', left: 'leave',
  lost: 'lose', made: 'make', meant: 'mean',
  met: 'meet', paid: 'pay', read: 'read',
  ridden: 'ride', rode: 'ride', risen: 'rise', rose: 'rise',
  ran: 'run', said: 'say', saw: 'see', seen: 'see',
  sold: 'sell', sent: 'send', shook: 'shake', shaken: 'shake',
  shone: 'shine', shot: 'shoot', shown: 'show', showed: 'show',
  shut: 'shut', slept: 'sleep', slid: 'slide',
  spoken: 'speak', spoke: 'speak', spent: 'spend',
  stood: 'stand', stole: 'steal', stolen: 'steal',
  struck: 'strike', stricken: 'strike',
  swam: 'swim', swum: 'swim',
  taken: 'take', took: 'take', taught: 'teach',
  told: 'tell', thought: 'think', thrown: 'throw', threw: 'throw',
  understood: 'understand', woke: 'wake', woken: 'wake',
  wore: 'wear', worn: 'wear', won: 'win', written: 'write', wrote: 'write',
  // irregular plurals & nouns
  children: 'child', men: 'man', women: 'woman', feet: 'foot', teeth: 'tooth',
  mice: 'mouse', people: 'person', data: 'data',
}

const IRREGULAR_INFLECTIONS: Readonly<Record<string, string[]>> = Object.entries(IRREGULAR_BASE_FORMS).reduce(
  (acc, [inflected, base]) => {
    acc[base] = acc[base] ? [...acc[base], inflected] : [inflected]
    return acc
  },
  {} as Record<string, string[]>,
)

function comparativeBaseCandidates(word: string, suffix: 'er' | 'est'): string[] {
  const stem = word.slice(0, -suffix.length)
  const candidates = new Set<string>([stem, `${stem}e`])

  // happier/happiest -> happy
  if (stem.endsWith('i') && stem.length > 1) candidates.add(`${stem.slice(0, -1)}y`)

  // thinner/thinnest -> thin; bigger/biggest -> big
  if (stem.length >= 2 && stem.at(-1) === stem.at(-2) && /[bcdfghjklmnpqrstvwxyz]$/u.test(stem)) {
    candidates.add(stem.slice(0, -1))
  }

  return [...candidates]
}

function isApprovedWord(word: string, taughtWords: Set<string>): boolean {
  const normalized = word.toLowerCase().replace(/[’‘]/gu, "'").replace(/^[^a-z0-9]+|[^a-z0-9]+$/gu, '')
  let w = normalized
  if (w.endsWith("'s")) w = w.slice(0, -2)
  if (!w || /^\d+$/u.test(w) || w.length <= 2) return true

  if (w.includes('-')) {
    const parts = w.split(/-+/u).filter(Boolean)
    if (parts.length > 1 && parts.every((part) => isApprovedWord(part, taughtWords))) return true
  }

  if (taughtWords.has(w) || canonicalVocabSet.has(w)) return true

  // Common basic contractions / auxiliaries / compounds / test instructional terms
  if ([
    'cannot', 'don', 't', 'doesn', 'didn', 'won', 'can', 'could', 'not', 'isn', 'aren', 'wasn', 'weren',
    'hasn', 'haven', 'hadn', 'couldn', 'shouldn', 'wouldn', 'should', 'would', 'might', 'must',
    's', 're', 've', 'll', 'd', 'm',
    'option', 'opt', 'recall', 'blank', 'item', 'choice', 'passage', 'sentence', 'statement', 'question',
    'answer', 'code', 'text', 'clue', 'vocabulary', 'vocab', 'grammar', 'reading', 'writing',
    'listen', 'listening', 'speak', 'speaking', 'cite', 'explain', 'underline', 'circle', 'fill',
    'meaning', 'dialogue', 'pronunciation',
  ].includes(w)) {
    return true
  }

  // Common inflections & stems (against both official 2000 vocabulary and weekly taught words)
  const isBase = (stem: string) => taughtWords.has(stem) || canonicalVocabSet.has(stem)
  const irregularBase = IRREGULAR_BASE_FORMS[w]
  if (irregularBase && isBase(irregularBase)) return true

  // Transparent prefixes
  if (w.startsWith('un') && (isBase(w.slice(2)) || (IRREGULAR_BASE_FORMS[w.slice(2)] && isBase(IRREGULAR_BASE_FORMS[w.slice(2)]!)))) return true
  if (w.startsWith('re') && (isBase(w.slice(2)) || (IRREGULAR_BASE_FORMS[w.slice(2)] && isBase(IRREGULAR_BASE_FORMS[w.slice(2)]!)))) return true
  if (w.startsWith('dis') && isBase(w.slice(3))) return true
  if (w.startsWith('mis') && isBase(w.slice(3))) return true
  if (w.startsWith('non') && isBase(w.slice(3))) return true
  if (w.startsWith('pre') && isBase(w.slice(3))) return true

  // Suffixes
  if (w.endsWith('s') && isBase(w.slice(0, -1))) return true
  if (w.endsWith('es') && isBase(w.slice(0, -2))) return true
  if (w.endsWith('ies') && isBase(w.slice(0, -3) + 'y')) return true
  if (w.endsWith('ed') && (isBase(w.slice(0, -2)) || isBase(w.slice(0, -1)))) return true
  if (w.endsWith('ied') && isBase(w.slice(0, -3) + 'y')) return true
  if (w.endsWith('ing') && (isBase(w.slice(0, -3)) || isBase(w.slice(0, -3) + 'e') || isBase(w.slice(0, -4)))) return true
  if (w.endsWith('ly') && (isBase(w.slice(0, -2)) || isBase(w.slice(0, -1)))) return true
  if (w.endsWith('y') && isBase(w.slice(0, -1))) return true // e.g. shine -> shiny
  if (w.endsWith('er') && comparativeBaseCandidates(w, 'er').some(isBase)) return true
  if (w.endsWith('est') && comparativeBaseCandidates(w, 'est').some(isBase)) return true
  if (w.endsWith('ty') && (isBase(w.slice(0, -2)) || isBase(w.slice(0, -1)))) return true
  if (w.endsWith('ity') && (isBase(w.slice(0, -3)) || isBase(w.slice(0, -3) + 'e'))) return true
  if (w.endsWith('able') && (isBase(w.slice(0, -4)) || isBase(w.slice(0, -4) + 'e'))) return true
  if (w.endsWith('ible') && isBase(w.slice(0, -4))) return true
  if (w.endsWith('ment') && isBase(w.slice(0, -4))) return true
  if (w.endsWith('ness') && (isBase(w.slice(0, -4)) || isBase(w.slice(0, -5) + 'y'))) return true
  if (w.endsWith('less') && isBase(w.slice(0, -4))) return true
  if (w.endsWith('ful') && (isBase(w.slice(0, -3)) || isBase(w.slice(0, -4) + 'y'))) return true
  if (w.endsWith('ion') && (isBase(w.slice(0, -3)) || isBase(w.slice(0, -3) + 'e') || isBase(w.slice(0, -4)) || isBase(w.slice(0, -4) + 'e') || isBase(w.slice(0, -5)))) return true
  if (w.endsWith('al') && (isBase(w.slice(0, -2)) || isBase(w.slice(0, -2) + 'e') || isBase(w.slice(0, -2) + 'ic') || isBase(w.slice(0, -2) + 'y'))) return true
  if (w.endsWith('ic') && (isBase(w.slice(0, -2)) || isBase(w.slice(0, -2) + 'y') || isBase(w.slice(0, -2) + 'e') || isBase(w.slice(0, -2) + 'ist'))) return true

  // Common educational compound words formed by 2 approved base words (e.g. sunlight = sun + light)
  if (w.length >= 6) {
    for (let split = 3; split <= w.length - 3; split += 1) {
      const left = w.slice(0, split)
      const right = w.slice(split)
      if (isBase(left) && isBase(right)) return true
    }
  }

  return false
}

function getValidWordVariants(word: string): Set<string> {
  const w = word.toLowerCase().trim().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gu, '')
  const variants = new Set<string>([w])
  if (!w || w.length < 2) return variants

  // Add irregular inflections if base word is known
  const inflections = IRREGULAR_INFLECTIONS[w]
  if (inflections) {
    for (const inf of inflections) variants.add(inf)
  }

  // Controlled inflection rules
  // 1. Plural / 3rd person singular s/es/ies
  if (w.endsWith('y') && !/[aeiou]y$/u.test(w)) {
    variants.add(w.slice(0, -1) + 'ies')
    variants.add(w.slice(0, -1) + 'ied')
    variants.add(w.slice(0, -1) + 'ier')
    variants.add(w.slice(0, -1) + 'iest')
  } else if (/(?:s|sh|ch|x|z|o)$/u.test(w)) {
    variants.add(w + 'es')
  } else if (w.endsWith('e')) {
    variants.add(w + 's')
    variants.add(w + 'd')
    variants.add(w.slice(0, -1) + 'ing')
    variants.add(w + 'r')
    variants.add(w + 'st')
  } else {
    variants.add(w + 's')
  }

  // 2. Past tense & participles ed / ing
  if (!w.endsWith('e')) {
    variants.add(w + 'ed')
    variants.add(w + 'ing')
    if (/[bcdfghjklmnpqrstvwxyz][aeiou][bcdfghjklmnprstvz]$/u.test(w) && w.length >= 3) {
      const lastChar = w.slice(-1)
      variants.add(w + lastChar + 'ed')
      variants.add(w + lastChar + 'ing')
      variants.add(w + lastChar + 'er')
      variants.add(w + lastChar + 'est')
    }
  }

  // 3. Adverb / adjective / comparative
  variants.add(w + 'ly')
  variants.add(w + 'er')
  variants.add(w + 'est')

  // 4. Reverse stem (in case target word in vocab list is already inflected)
  if (w.endsWith('ies') && w.length > 4) variants.add(w.slice(0, -3) + 'y')
  if (w.endsWith('ied') && w.length > 4) variants.add(w.slice(0, -3) + 'y')
  if (w.endsWith('ing') && w.length > 4) {
    variants.add(w.slice(0, -3))
    variants.add(w.slice(0, -3) + 'e')
  }
  if (w.endsWith('ed') && w.length > 3) {
    variants.add(w.slice(0, -2))
    variants.add(w.slice(0, -1))
  }
  if (w.endsWith('es') && w.length > 3) {
    variants.add(w.slice(0, -2))
  }
  if (w.endsWith('s') && w.length > 2) {
    variants.add(w.slice(0, -1))
  }

  return variants
}

function lexicalUnitTokens(value: string): string[] {
  return value.toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/gu) ?? []
}

function wordAppearsInText(word: string, text: string): boolean {
  const unitTokens = lexicalUnitTokens(word)
  if (unitTokens.length === 0) return true
  const tokens = text.toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/gu) ?? []
  const unitVariants = unitTokens.map(getValidWordVariants)
  for (let start = 0; start <= tokens.length - unitTokens.length; start += 1) {
    if (unitVariants.every((variants, offset) => variants.has(tokens[start + offset]!))) return true
  }
  return false
}

const STANDARD_EDUCATIONAL_PROPER_NOUNS = [
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'alex', 'allen', 'amy', 'andy', 'ann', 'bella', 'ben', 'chris', 'cindy', 'david', 'diana', 'emma', 'eric', 'ethan', 'eva', 'gary', 'grace', 'hank', 'helen', 'jack', 'jay', 'jerry', 'john', 'jonathan', 'kelly', 'ken', 'kevin', 'kobe', 'leo', 'lisa', 'lucy', 'mary', 'max', 'may', 'mia', 'mike', 'mina', 'patty', 'paul', 'peggy', 'peter', 'ross', 'roy', 'sam', 'sara', 'sarah', 'tom', 'tony', 'vicky', 'willy', 'zoe',
  'taiwan', 'taipei', 'kaohsiung', 'taichung', 'tainan', 'taitung', 'hualien', 'yilan', 'japan', 'tokyo', 'america', 'usa', 'uk', 'london', 'canada', 'australia', 'china', 'asia', 'europe',
]

function buildAllowedEntitiesSet(pkg: CurriculumPackage): Set<string> {
  const allowed = new Set<string>(STANDARD_EDUCATIONAL_PROPER_NOUNS)

  for (const block of pkg.studentLesson.reading.blocks) {
    if (block.type === 'dialogue' && block.speaker) {
      for (const token of block.speaker.toLowerCase().match(/[a-z0-9]+/gu) ?? []) {
        if (token.length >= 2) allowed.add(token)
      }
    }
  }

  const grounding = 'grounding' in pkg && pkg.grounding ? (pkg.grounding as { topic?: string; sources?: Array<{ title?: string }> }) : null
  const interestSources = [
    ...pkg.learnerSnapshot.specificInterests,
    ...pkg.learnerSnapshot.changedInterests,
    pkg.metadata.childId,
    ...(grounding?.topic ? [grounding.topic] : []),
    ...(grounding?.sources ? grounding.sources.map((s) => s.title || '') : []),
  ]
  for (const source of interestSources) {
    if (typeof source === 'string') {
      for (const token of source.toLowerCase().match(/[a-z0-9]+/gu) ?? []) {
        if (token.length >= 2) allowed.add(token)
      }
    }
  }

  return allowed
}

function words(value: string): number { return value.trim().split(/\s+/u).filter(Boolean).length }
function cjk(value: string): number { return (value.match(/[\u3400-\u9fff]/gu) ?? []).length }
const NON_EXECUTABLE_INSTRUCTION_ZH = /^(?:加油|待補|待填|無|略|任務|說明|練習|題目|todo|tbd|n\/a)[！!。.？?\s]*$/iu

function hasExecutableInstructionZh(value: string): boolean { return cjk(value) >= 1 && !NON_EXECUTABLE_INSTRUCTION_ZH.test(value.trim()) }

/** Strict diagnostics for curriculum development. Production uses the publication policy. */
export function auditCurriculumPackage(
  input: unknown,
  declaredBudgetMinutes?: CurriculumAuditBudget,
): CurriculumAuditReport {
  return auditCurriculumValidation(validateCurriculumPackage(input), declaredBudgetMinutes)
}

export function auditCurriculumValidation(
  parsed: CurriculumValidationResult,
  declaredBudgetMinutes?: CurriculumAuditBudget,
): CurriculumAuditReport {
  const declaredBudget = typeof declaredBudgetMinutes === 'number'
    ? declaredBudgetMinutes
    : typeof declaredBudgetMinutes === 'object' && declaredBudgetMinutes !== null
      ? (declaredBudgetMinutes.targetMinutes ?? declaredBudgetMinutes.declaredWeeklyMinutes ?? declaredBudgetMinutes.declaredBudgetMinutes)
      : undefined

  if (!parsed.success) {
    return {
      passed: false,
      findings: parsed.issues.map((issue) => ({
        tier: 'structural-critical',
        dimension: 'deterministic-validation',
        severity: 'critical',
        message: `${issue.path}: ${issue.message}`,
      })),
      summary: { questions: 0, words: 0, targets: 0, tokenEfficiencySignals: 0 },
    }
  }
  const pkg: CurriculumPackage = parsed.curriculumPackage
  const questions = [...pkg.studentLesson.practice.flatMap((stage) => stage.questions), ...pkg.studentLesson.homework.questions]
  const blockTexts = extractBlockTexts(pkg.studentLesson.reading.blocks)
  const passageWords = blockTexts.reduce((total, text) => total + words(text), 0)
  const findings: CurriculumAuditFinding[] = []

  // Finisher policy: deterministic validation fails closed only on objective integrity
  // failures. Heuristic quality signals must not reject otherwise valid material.
  // The official 2000-word list is a planning reference, never a publish allowlist;
  // advisory dimensions surface to the Independent Critic for semantic judgment.
  const warningOnlyHeuristicDimensions = new Set([
    'lexical-ceiling',
    'student-facing-leakage',
    'cognitive-load',
    'lexical-unit-mix',
    'lexical-anchor',
    'mcq-position-leakage',
    'grounding-substance',
    'grounding-coverage',
    'parent-personalization',
  ])
  const add = (tier: CurriculumAuditTier, dimension: string, severity: CurriculumAuditFinding['severity'], message: string) => {
    const effectiveSeverity = severity === 'critical' && warningOnlyHeuristicDimensions.has(dimension) ? 'warning' : severity
    findings.push({ tier, dimension, severity: effectiveSeverity, message })
  }

  const rawPrompt = pkg.metadata.promptVersion ?? ''
  if (isPromptVersionGte(rawPrompt, 3, 3, 3)) {
    const heading = (value: string, path: string) => {
      const divider = value.indexOf('｜')
      if (divider < 1 || !/[A-Za-z]/u.test(value.slice(0, divider)) || !/\p{Script=Han}/u.test(value.slice(divider + 1))) {
        add('structural-critical', 'reading-headings', 'critical', `BILINGUAL_HEADING_REQUIRED: ${path} needs English｜繁中短標.`)
      }
    }
    const reading = pkg.studentLesson.reading
    heading(reading.title, 'studentLesson.reading.title')
    reading.blocks.forEach((block, i) => {
      if (block.type === 'subheading') heading(block.text, `studentLesson.reading.blocks.${i}.text`)
    })
  }
  const isCapGovernedPrompt = isPromptVersionGte(rawPrompt, 2, 9)
  const isCritic5DimGovernedPrompt = isPromptVersionGte(rawPrompt, 2, 10)

  if (isPromptVersionGte(rawPrompt, 2, 11, 1)) {
    const lexicalRetrievalAudit = auditLexicalRetrievalQuality(pkg)
    for (const message of lexicalRetrievalAudit.findings) {
      add('semantic-critical', 'lexical-retrieval-quality', 'critical', message)
    }
  }
  if (isCapGovernedPrompt) {
    const capAudit = auditCapPrecedentPackage(pkg)
    for (const message of capAudit.findings) add('semantic-critical', 'cap-precedent-floor', 'critical', message)
  }

  const evidenceAudit = auditReadingEvidenceBoundary(pkg)
  for (const message of evidenceAudit.findings) {
    add('semantic-critical', 'evidence-boundary', 'critical', message)
  }

  if ('grounding' in pkg) {
    const densityExceptionGenres = new Set(['notice', 'schedule', 'instructions'])
    const hasDensityException = densityExceptionGenres.has(pkg.studentLesson.reading.genre) && pkg.qualityEvidence.criticalChecks.some(
      (check) => check.id === 'grounding-density-exception' && check.passed && check.evidence.trim().length > 0,
    )
    if (pkg.grounding.facts.length < 2 || (pkg.grounding.facts.length < 3 && !hasDensityException)) {
      add('semantic-critical', 'grounding-substance', 'critical', 'Grounded primary reading requires at least three concrete researched propositions or a specific passed grounding-density-exception check.')
    }
    if (pkg.grounding.claims.length < 2 || (pkg.grounding.claims.length < 3 && !hasDensityException)) {
      add('semantic-critical', 'grounding-coverage', 'critical', 'Grounding must bind at least three factual claims to actual primary-reading prose unless a specific density exception is justified.')
    }
    const claimedBlocks = new Set(pkg.grounding.claims.map((claim) => claim.location.split('.')[3]))
    if (claimedBlocks.size < 2 && pkg.studentLesson.reading.blocks.length >= 2 && !hasDensityException) {
      add('semantic-critical', 'grounding-coverage', 'critical', 'Grounded claims must inform more than one primary-reading block instead of appearing as a detachable fact label.')
    }
    if (pkg.grounding.temporalMode === 'current') {
      const researchedAt = Date.parse(pkg.grounding.researchedAt)
      const newestPublishedAt = Math.max(...pkg.grounding.sources.map((source) => Date.parse(source.publishedAt!)))
      if (newestPublishedAt > researchedAt) {
        add('semantic-critical', 'grounding-freshness', 'critical', 'Current grounding cannot cite a publication timestamp later than researchedAt.')
      }
    }
  }

  if (pkg.studentLesson.opening.goalsZh.length < 2 || cjk(pkg.studentLesson.opening.howToUseZh) < 8) add('semantic-critical', 'self-study', 'warning', '開場中文目標或使用說明偏少；請確認學生仍能自行理解如何使用教材。')
  if (pkg.studentLesson.instruction.some((section) => !('blocks' in section) && (section.workedExamples.length < 2 || section.commonMistakes.length < 1))) add('semantic-critical', 'self-study', 'warning', '部分新概念的 worked examples / 錯誤對照較少；由 Critic 判斷是否真的影響自學。')
  if (pkg.studentLesson.reading.blocks.length < 2 || passageWords < 120) add('semantic-critical', 'substance', 'warning', `閱讀只有 ${passageWords} 字，可能不足以承載 planned skill。`)
  if (pkg.studentLesson.vocabulary.length > 15) add('semantic-critical', 'cognitive-load', 'warning', '核心單字超過 15 個，可能造成不必要負擔。')
  const phraseCount = pkg.studentLesson.vocabulary.filter((v) => lexicalUnitTokens(v.word).length > 1).length
  if (phraseCount > 4) add('semantic-critical', 'lexical-unit-mix', 'warning', `核心詞彙含 ${phraseCount} 個片語或搭配，超過 1–2 個的建議比例（通融上限 4 個）。請確認是否喧賓奪主，並保留真正比單字更有學習價值的詞彙單位。`)
  if (pkg.metadata.schemaVersion !== '3.0.0' && !pkg.studentLesson.practice.some((stage) => stage.stage === 'retrieval')) add('semantic-critical', 'retrieval', 'critical', '缺少隔天或延遲提取練習。')
  if (questions.length > 70) add('auto-derived', 'token-efficiency', 'warning', '題目超過 70 題；請刪除重複題並保留能區分學習狀態的證據。')

  if (pkg.studentLesson.reading.genre === 'dialogue' && !pkg.studentLesson.reading.blocks.some((b) => b.type === 'dialogue')) add('semantic-critical', 'alignment', 'critical', '閱讀體裁標示為對話 (dialogue)，但內容未包含任何 dialogue blocks。')
  if (pkg.studentLesson.reading.genre === 'schedule' && !pkg.studentLesson.reading.blocks.some((b) => b.type === 'schedule-row')) add('semantic-critical', 'alignment', 'critical', '閱讀體裁標示為時刻表/日程 (schedule)，但內容未包含任何 schedule-row blocks。')
  if (pkg.studentLesson.reading.genre === 'notice' && !pkg.studentLesson.reading.blocks.some((b) => b.type === 'notice')) add('semantic-critical', 'alignment', 'critical', '閱讀體裁標示為公告 (notice)，但內容未包含任何 notice blocks。')

  const interestText = [...pkg.learnerSnapshot.specificInterests, ...pkg.learnerSnapshot.changedInterests].join(' ').toLocaleLowerCase()
  const allowedEntities = buildAllowedEntitiesSet(pkg)

  const rawPassageText = blockTexts.join(' ')
  const taughtVocab = new Set(pkg.studentLesson.vocabulary.flatMap((v) => lexicalUnitTokens(v.word)))

  // Lexical Anchor: new/extension words MUST appear in reading passage
  for (const vocab of pkg.studentLesson.vocabulary) {
    if (!wordAppearsInText(vocab.word, rawPassageText)) {
      if (vocab.status === 'new' || vocab.status === 'extension') {
        add(
          'semantic-critical',
          'lexical-anchor',
          'critical',
          `全新/延伸核心單字 "${vocab.word}" 未出現在閱讀文章中。文章是新單字學習的必要語境錨點，新單字必須直接融入閱讀文章。`,
        )
      } else {
        add(
          'auto-derived',
          'lexical-anchor',
          'warning',
          `複習/常錯核心單字 "${vocab.word}" 未出現在閱讀文章中。建議盡可能在文章中提供語境。`,
        )
      }
    }
  }

  const adaptiveExtensionTexts: string[] = []
  if (pkg.studentLesson.adaptiveExtension) {
    if (pkg.studentLesson.adaptiveExtension.contentZh) {
      adaptiveExtensionTexts.push(pkg.studentLesson.adaptiveExtension.contentZh)
    }
    if (pkg.studentLesson.adaptiveExtension.taskZh) {
      adaptiveExtensionTexts.push(pkg.studentLesson.adaptiveExtension.taskZh)
    }
  }

  const studentFacingTexts: string[] = [
    rawPassageText,
    ...pkg.studentLesson.instruction.flatMap((inst) => instructionTexts(inst)),
    ...questions.map((q) => `${q.prompt} ${(q.options ?? []).join(' ')}`),
    ...adaptiveExtensionTexts,
  ]
  const allStudentTokens = studentFacingTexts.join(' ').match(/[a-zA-Z]+(?:['’][a-zA-Z]+)?(?:-[a-zA-Z]+)*/gu) ?? []

  const unapprovedWordCounts = new Map<string, number>()
  for (const token of allStudentTokens) {
    const clean = token.replace(/[’‘]/gu, "'").replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/gu, '')
    if (!clean) continue
    if (isApprovedWord(clean, taughtVocab)) continue
    let normalized = clean.toLowerCase()
    if (normalized.endsWith("'s")) normalized = normalized.slice(0, -2)
    if (allowedEntities.has(normalized)) continue

    unapprovedWordCounts.set(normalized, (unapprovedWordCounts.get(normalized) ?? 0) + 1)
  }

  // Detect context-clue target questions
  const contextClueQuestions = questions.filter((q) =>
    q.itemType === 'context-clue' ||
    /\b(?:mean|meaning|definition|refer|refers|means)\b/i.test(q.prompt)
  )

  const untaughtTargetWords: string[] = []
  for (const [unapprovedWord] of unapprovedWordCounts.entries()) {
    for (const q of contextClueQuestions) {
      const promptLower = q.prompt.toLowerCase()
      const escapedWord = unapprovedWord.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
      const regex = new RegExp(`\\b${escapedWord}\\b`, 'iu')
      if (regex.test(promptLower) || promptLower.includes(`"${unapprovedWord}"`) || promptLower.includes(`“${unapprovedWord}”`)) {
        untaughtTargetWords.push(unapprovedWord)
        break
      }
    }
  }

  const repeatedUnapprovedWords = Array.from(unapprovedWordCounts.entries())
    .filter(([_, count]) => count >= 2)
    .map(([w]) => w)

  const uniqueUnapproved = Array.from(unapprovedWordCounts.keys())

  if (untaughtTargetWords.length > 0) {
    add(
      'semantic-critical',
      'lexical-ceiling',
      'critical',
      `語境推論/字義題直接以未列入核心單字且超出課綱範圍的單字 (${untaughtTargetWords.join(', ')}) 作為作答標的。超出課綱之生難字若作為題目核心測驗目標，必須列入核心單字教學。`,
    )
  }

  if (repeatedUnapprovedWords.length > 0) {
    add(
      'semantic-critical',
      'lexical-ceiling',
      'warning',
      `教材中重複出現 (${repeatedUnapprovedWords.slice(0, 12).join(', ')}) 等未在 2000 單字表且未列入本週教學的生難字。請 Critic 判斷是否造成理解障礙。`,
    )
  } else if (uniqueUnapproved.length > 3) {
    add(
      'semantic-critical',
      'lexical-ceiling',
      'warning',
      `教材中出現多個未在課綱 2000 單字表內、亦未列入本週核心單字說明的詞彙 (${uniqueUnapproved.slice(0, 12).join(', ')})。請 Critic 檢視是否需要簡化或納入核心單字。`,
    )
  } else if (uniqueUnapproved.length >= 1) {
    add(
      'auto-derived',
      'lexical-ceiling',
      'warning',
      `教材中出現少數超綱且未說明的單字 (${uniqueUnapproved.slice(0, 12).join(', ')})。`,
    )
  }

  const ELEMENTARY_NEW_VOCAB_SET = new Set([
    'about', 'story', 'team', 'rule', 'good', 'new', 'big', 'time', 'people', 'work',
    'play', 'game', 'day', 'year', 'thing', 'way', 'man', 'world', 'life', 'hand',
    'part', 'child', 'book', 'word', 'home', 'water', 'room', 'make', 'come', 'take',
    'give', 'look', 'use', 'find', 'tell', 'ask', 'feel', 'try', 'call',
  ])
  const trivialNewWords = pkg.studentLesson.vocabulary
    .filter((v) => v.status === 'new' && ELEMENTARY_NEW_VOCAB_SET.has(v.word.trim().toLowerCase()))
    .map((v) => v.word)
  if (trivialNewWords.length >= 2 && uniqueUnapproved.length >= 4) {
    add(
      'semantic-critical',
      'lexical-ceiling',
      'warning',
      `本週 new 核心單字包含偏基礎詞彙 (${trivialNewWords.join(', ')})，但閱讀中仍有未教的較難詞彙 (${uniqueUnapproved.slice(0, 12).join(', ')})。請優先將真正較難且有用的詞列入核心單字。`,
    )
  }

  // Advisory scan for student-facing / parent-facing internal ID, jargon, Read-First, and total-minute leaks
  const RAW_INTERNAL_ID_RE = /\b(?:q\d+[_-][a-z0-9_-]+|tgt-[a-z0-9-]+|g[789]-[a-z0-9-]+|prac-m\d+|mission-\d+-[a-z0-9-]+)\b/iu
  const INLINE_QNUM_ZH_RE = /(?:[\u3400-\u9fff]\s*\bq\d+\b|\bq\d+\b\s*[\u3400-\u9fff])/iu
  const RAW_SCHEMA_TERM_RE = /\b(?:fact-box|schedule-row|responseLayout|unitAnswers|studentLesson|paper-cut\/\d|cap-plan:)\b/iu
  const RAW_DIFFICULTY_ENUM_RE = /[（(]\s*(?:supported|on-level|stretch)\s*[）)]/iu
  const READ_FIRST_CONTRADICTION_RE = /先(?:看|讀|背|瀏覽)[^。！？\n]{0,12}(?:單字|字彙)[^。！？\n]{0,12}(?:再|→|->|接著)[^。！？\n]{0,12}(?:短文|文章|閱讀)/u
  const HARDCODED_MINUTES_RE = /(?:約|需時|總時間|共)\s*(\d{2,3})\s*分鐘/u

  const leakageHits: string[] = []
  const checkProseLeak = (location: string, text: string | null | undefined) => {
    if (!text) return
    const idMatch = RAW_INTERNAL_ID_RE.exec(text) ?? INLINE_QNUM_ZH_RE.exec(text)
    if (idMatch) leakageHits.push(`${location}: 內部代碼 "${idMatch[0]}"`)
    const schemaMatch = RAW_SCHEMA_TERM_RE.exec(text) ?? RAW_DIFFICULTY_ENUM_RE.exec(text)
    if (schemaMatch) leakageHits.push(`${location}: 系統術語 "${schemaMatch[0]}"`)
  }

  checkProseLeak('opening.howToUseZh', pkg.studentLesson.opening.howToUseZh)
  for (const [i, goal] of pkg.studentLesson.opening.goalsZh.entries()) {
    checkProseLeak(`opening.goalsZh[${i}]`, goal)
  }
  for (const [i, text] of blockTexts.entries()) checkProseLeak(`reading.blocks[${i}]`, text)
  checkProseLeak('reading.contextZh', pkg.studentLesson.reading.contextZh)
  if ('didYouKnowZh' in pkg.studentLesson.reading && typeof pkg.studentLesson.reading.didYouKnowZh === 'string') {
    checkProseLeak('reading.didYouKnowZh', pkg.studentLesson.reading.didYouKnowZh)
  }
  for (const [i, tip] of (pkg.studentLesson.reading.readingTipsZh ?? []).entries()) {
    checkProseLeak(`reading.readingTipsZh[${i}]`, tip)
  }
  for (const inst of pkg.studentLesson.instruction) {
    checkProseLeak(`instruction.${inst.id}`, inst.titleZh)
    for (const t of instructionTexts(inst)) checkProseLeak(`instruction.${inst.id}`, t)
  }
  for (const stage of pkg.studentLesson.practice) {
    checkProseLeak(`practice.${stage.id}`, `${stage.titleZh} ${stage.instructionsZh} ${stage.hintZh ?? ''}`)
    for (const q of stage.questions) checkProseLeak(`practice.${stage.id}.question`, `${q.prompt} ${(q.options ?? []).join(' ')}`)
  }
  checkProseLeak('homework.purposeZh', pkg.studentLesson.homework.purposeZh)
  for (const q of pkg.studentLesson.homework.questions) checkProseLeak('homework.question', `${q.prompt} ${(q.options ?? []).join(' ')}`)
  for (const [i, sc] of (pkg.studentLesson.selfCheckZh ?? []).entries()) checkProseLeak(`selfCheckZh[${i}]`, sc)
  for (const [i, t] of adaptiveExtensionTexts.entries()) checkProseLeak(`adaptiveExtension[${i}]`, t)
  checkProseLeak('parentSummary.focusZh', pkg.parentSummary.focusZh)
  checkProseLeak('parentSummary.completionCheckZh', pkg.parentSummary.completionCheckZh)
  for (const [i, item] of (pkg.parentSummary.observeZh ?? []).entries()) checkProseLeak(`parentSummary.observeZh[${i}]`, item)
  for (const [i, item] of (pkg.parentSummary.personalizationZh ?? []).entries()) checkProseLeak(`parentSummary.personalizationZh[${i}]`, item)
  for (const ans of pkg.answers) {
    checkProseLeak(`answers.${ans.questionId}.answer`, ans.answer)
    checkProseLeak(`answers.${ans.questionId}.explanationZh`, ans.explanationZh)
    checkProseLeak(`answers.${ans.questionId}.followUpZh`, ans.followUpZh)
    checkProseLeak(`answers.${ans.questionId}.likelyMisconceptionZh`, ans.likelyMisconceptionZh)
  }

  if (pkg.metadata.schemaVersion === '3.0.0' && READ_FIRST_CONTRADICTION_RE.test(pkg.studentLesson.opening.howToUseZh)) {
    leakageHits.push('opening.howToUseZh: 與 Schema 3.0 Read First 順序相反（應先讀短文再對照單字）')
  }

  for (const [loc, text] of [
    ['opening.howToUseZh', pkg.studentLesson.opening.howToUseZh],
    ['parentSummary.completionCheckZh', pkg.parentSummary.completionCheckZh],
  ] as const) {
    if (!text) continue
    const m = HARDCODED_MINUTES_RE.exec(text)
    if (m) {
      const stated = Number(m[1])
      if (Math.abs(stated - pkg.learningPlan.estimatedMinutes) >= 5) {
        leakageHits.push(`${loc}: 寫死總時間 ${stated} 分鐘，與系統計算 ${pkg.learningPlan.estimatedMinutes} 分鐘差距 >= 5`)
      }
    }
  }

  for (const hit of leakageHits.slice(0, 12)) {
    add('semantic-critical', 'student-facing-leakage', 'warning', hit)
  }

  // 5 Mandatory Critic Dimensions for prompt versions >= 2.10.0 / schema 2.3.0
  // Prompt >= 3.0.0 adds Dimension 6: reader-pull (VETO).
  const MANDATORY_CRITIC_DIMENSIONS = isPromptVersionGte(rawPrompt, 3, 0)
    ? ([
        'evidence-boundary',
        'answer-entailment',
        'lexical-integrity',
        'task-topology',
        'level-calibration',
        'reader-pull',
      ] as const)
    : ([
        'evidence-boundary',
        'answer-entailment',
        'lexical-integrity',
        'task-topology',
        'level-calibration',
      ] as const)

  if (isCritic5DimGovernedPrompt) {
    const checks = pkg.qualityEvidence.criticalChecks ?? []
    const findingsList = pkg.qualityEvidence.criticFindings ?? []

    // 1. Critic Coverage
    for (const dim of MANDATORY_CRITIC_DIMENSIONS) {
      const checkMatch = checks.find(
        (c) => c.id === dim || c.id === `critic-${dim}` || c.id.includes(dim),
      )
      const findingMatch = findingsList.find(
        (f) => f.dimension === dim || f.dimension.includes(dim),
      )

      const evidenceText = checkMatch?.evidence || findingMatch?.finding || ''
      const hasEvidence = typeof evidenceText === 'string' && evidenceText.trim().length > 0

      if (!checkMatch && !findingMatch) {
        add(
          'semantic-critical',
          'critic-coverage',
          'critical',
          `缺少資深審查者 (Critic) 對 "${dim}" 維度的檢驗紀錄。品質合約要求對 5 項核心維度進行實質審查。`,
        )
      } else if (!hasEvidence) {
        add(
          'semantic-critical',
          'critic-coverage',
          'critical',
          `資深審查者 (Critic) 對 "${dim}" 維度缺少非空白審查證據。`,
        )
      }

      // 2. Mandatory Dimension Acceptance (must have a passed check)
      if (checkMatch && checkMatch.passed === false) {
        add(
          'semantic-critical',
          'critic-acceptance',
          'critical',
          `資深審查者 (Critic) 檢驗 "${dim}" 維度未通過 (passed: false)。必須由修復引擎完成修復並通過檢驗後方可發布。`,
        )
      } else if (!checkMatch || !checkMatch.passed) {
        add(
          'semantic-critical',
          'critic-acceptance',
          'critical',
          `資深審查者 (Critic) 對 "${dim}" 維度尚未驗證通過 (缺少 passed: true 紀錄)。`,
        )
      }
    }

    // 3. Global Critical Checks Acceptance (all criticalChecks must be passed)
    for (const check of checks) {
      if (check.passed === false) {
        add(
          'semantic-critical',
          'critic-acceptance',
          'critical',
          `關鍵檢驗項目 "${check.id}" 未通過 (passed: false)。必須由修復引擎完成修復並通過檢驗後方可發布。`,
        )
      }
    }

    // 4. Critic Findings Resolution Check
    for (const f of findingsList) {
      if (f.severity === 'critical') {
        if (!f.resolution || f.resolution.trim().length === 0) {
          add(
            'semantic-critical',
            'critic-acceptance',
            'critical',
            `資深審查者 (Critic) 在 "${f.dimension}" 發現未修復的重大缺失: "${f.finding}"。必須由修復引擎完成修復並記錄 resolution。`,
          )
        }
      }
    }
  }

  const targetIds = new Set(pkg.learningPlan.targets.map((target) => target.id))
  const covered = new Set(questions.flatMap((question) => question.targetIds))
  for (const targetId of targetIds) if (!covered.has(targetId)) add('semantic-critical', 'alignment', 'critical', `學習目標 ${targetId} 沒有任何可觀察題目。`)
  const targetStages = new Map<string, Set<string>>()
  for (const section of pkg.studentLesson.practice) {
    if (!hasExecutableInstructionZh(section.instructionsZh)) add('semantic-critical', 'self-study', 'critical', `${section.id} 缺少可執行的中文任務說明。`)
    else if (cjk(section.instructionsZh) < 4) add('auto-derived', 'self-study', 'warning', `${section.id} 的中文任務說明很短；請確認孩子不需口頭補充也能執行。`)
    for (const question of section.questions) {
      for (const targetId of question.targetIds) {
        const stages = targetStages.get(targetId) ?? new Set<string>()
        stages.add(section.stage)
        targetStages.set(targetId, stages)
      }
    }
  }
  for (const question of pkg.studentLesson.homework.questions) {
    for (const targetId of question.targetIds) {
      const stages = targetStages.get(targetId) ?? new Set<string>()
      stages.add('homework')
      targetStages.set(targetId, stages)
    }
  }
  for (const targetId of targetIds) {
    const stages = targetStages.get(targetId) ?? new Set<string>()
    if (stages.size !== 1) continue
    if (stages.has('guided')) add('semantic-critical', 'evidence-plan', 'critical', `主要學習目標 ${targetId} 只有引導練習，缺少獨立、轉移、產出、提取或作業證據。`)
    else add('auto-derived', 'evidence-plan', 'warning', `輔助學習目標 ${targetId} 只在單一階段留下證據；若它是本週主要目標，應加入引導後的獨立、轉移、產出或提取證據。`)
  }
  if (pkg.metadata.schemaVersion !== '3.0.0') {
    const stageNames = new Set<string>(pkg.studentLesson.practice.map((stage) => stage.stage))
    for (const stage of ['guided', 'independent', 'cap-transfer', 'production', 'retrieval'] as const) if (!stageNames.has(stage)) add('semantic-critical', 'self-study', 'critical', `缺少 ${stage} 階段。`)
  }

  const independentSection = pkg.studentLesson.practice.find((s) => s.stage === 'independent')
  if (independentSection) {
    const hasOrganizerTask = independentSection.questions.some((q) =>
      q.itemType === 'short-response' ||
      q.itemType === 'sequence' ||
      q.writingLines >= 1 ||
      (q.targetIds && q.targetIds.some((tid: string) => tid.includes('reading') || tid.includes('inference') || tid.includes('evidence')))
    )
    if (!hasOrganizerTask) {
      add('semantic-critical', 'evidence-organizer', 'warning', 'independent 階段應包含至少一題引導孩子整理文本證據（如條件/結果對照、因果脈絡或結構化檢索）的任務，以建立轉移作答的依據。')
    }
  }

  const minutes = pkg.learningPlan.estimatedMinutes
  if (typeof declaredBudget === 'number' && declaredBudget > 0) {
    const fit = evaluateWorkloadFit(declaredBudget, minutes)
    const exception = pkg.qualityEvidence.criticalChecks.find(
      (check) => check.id === WORKLOAD_BUDGET_EXCEPTION_CHECK_ID && check.passed,
    )
    const hasSubstantiveEvidence = Boolean(exception && exception.evidence.trim().length > 0)
    const isWithinExceptionBand = isWithinWorkloadExceptionBand(declaredBudget, minutes)
    if (exception && !hasSubstantiveEvidence) {
      add('semantic-critical', 'workload-calibration', 'critical', `${WORKLOAD_BUDGET_EXCEPTION_CHECK_ID} requires non-empty evidence explaining why the learner benefits from this bounded exception.`)
    } else if (exception && !isWithinExceptionBand) {
      add('semantic-critical', 'workload-calibration', 'critical', `${WORKLOAD_BUDGET_EXCEPTION_CHECK_ID} cannot bypass the deterministic 65%-125% hard bound for targetMinutes=${declaredBudget}; actual workload is ${minutes} minutes.`)
    } else if (fit.code === 'BUDGET_UNDERFILLED' && !exception) {
      add('semantic-critical', 'workload-calibration', 'critical', `BUDGET_UNDERFILLED: deterministic workload ${minutes} minutes is below the ${fit.minimumMinutes}-${fit.maximumMinutes} minute band for targetMinutes=${declaredBudget}. Add useful dependent practice, reasoning, retrieval, writing, or a justified adaptive extension; never alter duration metadata.`)
    } else if (fit.code === 'BUDGET_OVERFILLED' && !exception) {
      add('semantic-critical', 'workload-calibration', 'critical', `BUDGET_OVERFILLED: deterministic workload ${minutes} minutes is above the ${fit.minimumMinutes}-${fit.maximumMinutes} minute band for targetMinutes=${declaredBudget}. Remove low-value redundancy while preserving every required stage and target evidence; never alter duration metadata.`)
    }
  } else if (minutes < 55 || minutes > 140) {
    add('auto-derived', 'workload-calibration', 'warning', `教材預估 ${minutes} 分鐘，未提供每週可用時間，請確認份量是否合適。`)
  }

  const lessonText = JSON.stringify({ title: pkg.studentLesson.reading.title, context: pkg.studentLesson.reading.contextZh, blocks: pkg.studentLesson.reading.blocks, strategy: pkg.learningPlan.personalizationStrategy }).toLocaleLowerCase()
  if (interestText && !interestText.split(/[,，、;；\s]+/u).filter((term) => term.length >= 2).some((term) => lessonText.includes(term))) add('semantic-critical', 'personalization', 'warning', '具體興趣沒有在教材情境或個人化策略留下可追溯證據。')
  if (pkg.qualityEvidence.feedbackApplied.length === 0) add('semantic-critical', 'feedback-loop', 'critical', '沒有記錄本週如何使用回饋。')
  if (pkg.trackingDelta.hypothesesToVerify.length === 0) add('semantic-critical', 'tracking', 'critical', '沒有下一週待驗證假設。')
  if (pkg.metadata.inputFingerprint === 'unknown') add('semantic-critical', 'provenance', 'critical', '缺少可重現的 input fingerprint。')
  if (pkg.answers.some((answer) => cjk(answer.explanationZh) < 4)) add('semantic-critical', 'answer-explanation-depth', 'warning', '部分答案的中文理由較短；建議補充足以協助孩子自行訂正的線索或規則。')
  const followUpCount = pkg.answers.filter((answer) => answer.followUpZh !== null).length
  if (followUpCount > Math.max(2, Math.ceil(pkg.answers.length / 4))) add('semantic-critical', 'parent-burden', 'warning', `有 ${followUpCount} 題要求額外追問；家長答案應以核對答案為主。`)

  if (pkg.parentSummary.focusZh) {
    const jargon = findForbiddenPersonalizationJargon(pkg.parentSummary.focusZh)
    if (jargon) {
      add('semantic-critical', 'parent-personalization', 'critical', `parentSummary.focusZh 含有內部專有名詞或量測術語 ("${jargon}")，請改用家長易懂的學習重點說明。`)
    }
  }

  if (pkg.parentSummary.observeZh) {
    for (const item of pkg.parentSummary.observeZh) {
      const jargon = findForbiddenPersonalizationJargon(item)
      if (jargon) {
        add('semantic-critical', 'parent-personalization', 'critical', `parentSummary.observeZh 含有內部專有名詞或量測術語 ("${jargon}")，必須以家長觀察角度撰寫。`)
      }
    }
  }

  if (pkg.parentSummary.completionCheckZh) {
    const jargon = findForbiddenPersonalizationJargon(pkg.parentSummary.completionCheckZh)
    if (jargon) {
      add('semantic-critical', 'parent-personalization', 'critical', `parentSummary.completionCheckZh 含有內部專有名詞或量測術語 ("${jargon}")。`)
    }
  }

  if (pkg.parentSummary.personalizationZh) {
    for (const reason of pkg.parentSummary.personalizationZh) {
      const jargon = findForbiddenPersonalizationJargon(reason)
      if (jargon) {
        add('semantic-critical', 'parent-personalization', 'critical', `parentSummary.personalizationZh 含有內部引擎專有名詞或量測術語 ("${jargon}")，必須以家長視角的正體中文撰寫。`)
      }
    }
  }

  for (const goal of pkg.studentLesson.opening.goalsZh) {
    const jargon = findForbiddenPersonalizationJargon(goal)
    if (jargon) {
      add('semantic-critical', 'self-study', 'critical', `studentLesson.opening.goalsZh 含有內部術語 ("${jargon}")，必須以學生友善的正體中文撰寫。`)
    }
  }

  // Deterministic MCQ Answer-Position Leakage Gate
  const answerMap = new Map(pkg.answers.map((a) => [a.questionId, a]))
  const mcqLetters: { id: string; letter: string }[] = []

  for (const q of questions) {
    if (Array.isArray(q.options) && q.options.length === 4) {
      const ans = answerMap.get(q.id)
      const resolved = resolveQuestionAnswerLetter(q, ans)
      if (resolved) {
        mcqLetters.push({ id: q.id, letter: resolved.letter })
      }
    }
  }

  const mcqTotal = mcqLetters.length
  if (mcqTotal >= 3) {
    // 1. Identical-position run gate: warn on runs >= 4
    let maxRun = 0
    let maxRunLetter = ''
    let curRun = 0
    let curLetter = ''
    for (const item of mcqLetters) {
      if (item.letter === curLetter) {
        curRun += 1
      } else {
        curLetter = item.letter
        curRun = 1
      }
      if (curRun > maxRun) {
        maxRun = curRun
        maxRunLetter = curLetter
      }
    }

    if (maxRun >= 4) {
      add(
        'semantic-critical',
        'mcq-position-leakage',
        'critical',
        `選擇題正確答案位置連續出現 ${maxRun} 次 "${maxRunLetter}"，存在明顯位置規律洩漏 (run >= 4)。請打散選項順序。`,
      )
    }

    // 2. Single-position concentration gate
    const counts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 }
    for (const item of mcqLetters) {
      counts[item.letter] = (counts[item.letter] ?? 0) + 1
    }
    const maxCount = Math.max(...Object.values(counts))
    const maxLetter = Object.keys(counts).find((k) => counts[k] === maxCount) ?? 'A'

    if (maxCount === mcqTotal) {
      add(
        'semantic-critical',
        'mcq-position-leakage',
        'critical',
        `所有 ${mcqTotal} 題選擇題的正確答案均為 "${maxLetter}"，存在嚴重答案位置集中洩漏。請將選項順序打散至 (A)、(B)、(C)、(D) 各位置。`,
      )
    } else if (mcqTotal >= 6 && maxCount / mcqTotal > 0.60) {
      add(
        'semantic-critical',
        'mcq-position-leakage',
        'critical',
        `選擇題正確答案過度集中於位置 "${maxLetter}" (${maxCount}/${mcqTotal} 題，佔比 ${Math.round((maxCount / mcqTotal) * 100)}% > 60%)。請打散選項順序，避免單一位置比例過高。`,
      )
    }
  }

  const tokenEfficiencySignals = [pkg.learnerSnapshot.recurringMistakes.length > 12, pkg.learnerSnapshot.reviewDue.length > 20, pkg.learnerSnapshot.specificInterests.length > 12, questions.length > 50].filter(Boolean).length
  if (tokenEfficiencySignals >= 2) add('auto-derived', 'token-efficiency', 'warning', `context 有 ${tokenEfficiencySignals} 個過長訊號，應改用摘要與穩定 ID。`)
  return { passed: !findings.some((finding) => finding.severity === 'critical'), findings, summary: { questions: questions.length, words: passageWords, targets: pkg.learningPlan.targets.length, tokenEfficiencySignals } }
}

const CRITIC_ADVISORY_DIMENSIONS = new Set([
  'lexical-ceiling',
  'student-facing-leakage',
  'mcq-position-leakage',
  'lexical-anchor',
  'parent-personalization',
  'self-study',
  'cognitive-load',
])

/** Builds a concise pre-Critic advisory dossier from heuristic diagnostics (never a Finisher gate). */
export function buildCriticAdvisorySummary(
  input: unknown,
  declaredBudgetMinutes?: CurriculumAuditBudget,
): string {
  const report = auditCurriculumPackage(input, declaredBudgetMinutes)
  const relevant = report.findings.filter((f) => CRITIC_ADVISORY_DIMENSIONS.has(f.dimension))
  if (relevant.length === 0) return ''
  const lines = relevant.map((f) => `- [${f.dimension}] ${f.message}`)
  const out = lines.join('\n')
  return out.length <= 1400 ? out : `${out.slice(0, 1397)}...`
}

async function runCli() {
  const path = process.argv.slice(2).find((argument) => argument !== '--')
  if (!path) throw new Error('Usage: tsx src/audit-curriculum.ts <curriculum-package.json>')
  const candidates = isAbsolute(path) ? [path] : [resolve(process.cwd(), path), resolve(process.cwd(), '..', '..', path)]
  let filePath: string | undefined
  for (const candidate of candidates) {
    try { await access(candidate); filePath = candidate; break } catch { /* try next base */ }
  }
  if (!filePath) throw new Error(`Curriculum package not found. Tried: ${candidates.join(', ')}`)
  const input = JSON.parse(await readFile(filePath, 'utf8')) as unknown
  process.stdout.write(`${JSON.stringify(auditCurriculumPackage(input), null, 2)}\n`)
}

if (process.argv[1]?.endsWith('audit-curriculum.ts')) {
  runCli().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
