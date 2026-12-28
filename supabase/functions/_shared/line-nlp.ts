import {
  BOT_IDENTITY_PHRASES,
  HANDOFF_EXPLICIT,
  HANDOFF_FRUSTRATION,
  LINE_INTENT_CORPUS,
  LINE_VARIANT_MAP,
  WAKE_PHRASES,
  type CorpusIntent,
} from './line-intent-corpus.ts'

export type LineIntent = CorpusIntent | 'human_handoff' | 'bot_identity' | 'wake' | 'fallback'

export type LineClassificationResult = {
  intent: LineIntent
  score: number
  matchedCues: string[]
  runnerUp?: { intent: CorpusIntent; score: number }
}

const INTENT_PRIORITY: CorpusIntent[] = [
  'cancel_refund',
  'plan_term',
  'value_price',
  'answer_security',
  'ai_misuse',
  'ai_trust',
  'parent_support',
  'listening_speaking',
  'comparison',
  'exam_sprint',
  'difficulty_adjust',
  'grade_curriculum',
  'account_binding',
  'print_vs_online',
  'learning_progress',
  'study_desk',
  'monthly_plan',
  'content_overview',
  'personalization',
  'delivery_timing',
  'capacity_waitlist',
  'checkup',
  'sample',
  'billing',
  'materials',
  'guide',
  'faq',
  'thanks',
  'greeting',
]

export function normalizeLineText(raw: string): string {
  let text = raw.normalize('NFKC').toLowerCase().trim()
  if (!text) return ''

  for (const [from, to] of LINE_VARIANT_MAP) {
    if (text.includes(from)) {
      text = text.split(from).join(to)
    }
  }

  // Keep CJK Unified Ideographs, ASCII letters/digits, and spaces; strip punctuation/emoji
  text = text.replace(/[^\u4e00-\u9fff\u3400-\u4dbfa-z0-9\s]/g, ' ')
  return text.replace(/\s+/g, ' ').trim()
}

function compactText(normalized: string): string {
  return normalized.replace(/\s+/g, '')
}

function containsCue(normalized: string, compact: string, cue: string): boolean {
  const normCue = normalizeLineText(cue)
  if (!normCue) return false
  return normalized.includes(normCue) || compact.includes(compactText(normCue))
}

function scoreCorpusIntent(
  normalized: string,
  compact: string,
  intent: CorpusIntent,
): { score: number; matched: string[] } {
  const entry = LINE_INTENT_CORPUS[intent]
  let score = 0
  const matched: string[] = []

  for (const phrase of entry.exact) {
    const normPhrase = normalizeLineText(phrase)
    const compactPhrase = compactText(normPhrase)
    if (!compactPhrase) continue
    if (compact === compactPhrase || (compactPhrase.length >= 4 && compact.includes(compactPhrase))) {
      score += 10
      matched.push(`exact:${phrase}`)
      break
    }
  }

  for (const groups of entry.compounds) {
    const hits: string[] = []
    const allSatisfied = groups.every((alts) => {
      const found = alts.find((alt) => containsCue(normalized, compact, alt))
      if (found) hits.push(found)
      return Boolean(found)
    })
    if (allSatisfied) {
      score += 5
      matched.push(`compound:${hits.join('+')}`)
    }
  }

  for (const cue of entry.strong) {
    if (containsCue(normalized, compact, cue)) {
      score += 4
      matched.push(`strong:${cue}`)
    }
  }

  for (const cue of entry.weak) {
    if (containsCue(normalized, compact, cue)) {
      score += 1.5
      matched.push(`weak:${cue}`)
    }
  }

  for (const cue of entry.exclude) {
    if (containsCue(normalized, compact, cue)) {
      score -= 3
    }
  }

  return { score, matched }
}

export function classifyLineIntent(rawText: string): LineClassificationResult {
  const normalized = normalizeLineText(rawText)
  const compact = compactText(normalized)
  if (!compact) {
    return { intent: 'fallback', score: 0, matchedCues: [] }
  }

  for (const wake of WAKE_PHRASES) {
    const compactWake = compactText(normalizeLineText(wake))
    if (compact === compactWake || compact.startsWith(compactWake)) {
      return { intent: 'wake', score: 20, matchedCues: [`wake:${wake}`] }
    }
  }

  for (const botPhrase of BOT_IDENTITY_PHRASES) {
    if (containsCue(normalized, compact, botPhrase)) {
      return { intent: 'bot_identity', score: 20, matchedCues: [`bot_identity:${botPhrase}`] }
    }
  }

  for (const explicit of HANDOFF_EXPLICIT) {
    if (containsCue(normalized, compact, explicit)) {
      return { intent: 'human_handoff', score: 20, matchedCues: [`handoff:${explicit}`] }
    }
  }

  const scored: Array<{ intent: CorpusIntent; score: number; matched: string[] }> = []
  for (const intent of INTENT_PRIORITY) {
    const { score, matched } = scoreCorpusIntent(normalized, compact, intent)
    if (score > 0) {
      scored.push({ intent, score, matched })
    }
  }

  // Greeting/thanks should only win when the message is short or has no real topic match
  const hasTopicMatch = scored.some(
    (item) => item.intent !== 'greeting' && item.intent !== 'thanks' && item.score >= 4,
  )
  const filtered = scored.filter((item) => {
    if (item.intent === 'greeting' || item.intent === 'thanks') {
      return !hasTopicMatch && compact.length <= 12
    }
    return true
  })

  filtered.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return INTENT_PRIORITY.indexOf(a.intent) - INTENT_PRIORITY.indexOf(b.intent)
  })

  const best = filtered[0]
  const runnerUp = filtered[1]
    ? { intent: filtered[1].intent, score: filtered[1].score }
    : undefined

  // Check frustration cues against best topic score
  const matchedFrustrations = HANDOFF_FRUSTRATION.filter((cue) =>
    containsCue(normalized, compact, cue),
  )
  if (matchedFrustrations.length > 0) {
    const handoffScore = Math.min(12, matchedFrustrations.length * 6)
    if (!best || handoffScore >= best.score) {
      return {
        intent: 'human_handoff',
        score: handoffScore,
        matchedCues: matchedFrustrations.map((c) => `frustration:${c}`),
        runnerUp: best ? { intent: best.intent, score: best.score } : undefined,
      }
    }
  }

  if (!best || best.score < 2.5) {
    return {
      intent: 'fallback',
      score: best?.score ?? 0,
      matchedCues: best?.matched ?? [],
      runnerUp: best ? { intent: best.intent, score: best.score } : undefined,
    }
  }

  return {
    intent: best.intent,
    score: best.score,
    matchedCues: best.matched,
    runnerUp,
  }
}
