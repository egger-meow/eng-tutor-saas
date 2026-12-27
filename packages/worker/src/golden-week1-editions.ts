import { retrieveCapPrecedents, type CapAssessmentPlan, computeDeterministicPlanMinutes, type CurriculumPackageV30, type QuestionV25 } from '@paper-english/generator'
import type { GoldenWeek1PacketEnvelope } from './golden-week1-library.js'

type Choice = {
  prompt: string
  options: string[]
  answer: 'A' | 'B' | 'C' | 'D'
  explanationZh: string
  plan?: CapAssessmentPlan
  itemType: 'vocabulary' | 'context-clue' | 'inference' | 'sequence' | 'main-idea' | 'author-purpose' | 'detail' | 'grammar'
}
type Extension = {
  approvedHashes?: Partial<Record<60 | 90 | 120, string>>
  claim: string
  correction: string
  whyZh: string
  transfer: string
  model: string
  headline: string
  choices?: Record<string, Choice>
}
type Task = (Choice | { itemType: 'sentence-production', prompt: string, answer: string, explanationZh: string, options?: never }) & {
  key: string
  target: string
}
type Group = [title: string, instructions: string, tasks: Task[]]

function rotate<T>(items: T[], offset: number) {
  return [...items.slice(offset), ...items.slice(0, offset)]
}

function splitAt(text: string, fraction: number) {
  const words = text.trim().split(/\s+/u)
  const i = Math.round(words.length * fraction)
  return [words.slice(0, i).join(' '), words.slice(i).join(' ')] as const
}

export function buildGoldenEditions(base: GoldenWeek1PacketEnvelope, extension: Extension) {
  for (const key of ['claim', 'correction', 'whyZh', 'transfer', 'model', 'headline'] as const) {
    if (!extension || typeof extension[key] !== 'string' || !extension[key].trim()) {
      throw new Error(base.slug + ': missing edition field ' + key)
    }
  }
  const source = base.canonicalSource as unknown as CurriculumPackageV30
  const { claim, correction, whyZh, transfer, model, headline } = extension
  const support = base.levelTier === 'support'
  const challenge = base.levelTier === 'challenge'
  const vocabulary = source.studentLesson.vocabulary
  const paragraphs = source.studentLesson.reading.blocks.filter(b => b.type === 'paragraph')
    .map(b => b.text.trim().split(/(?<=[.!?])\s+(?=[A-Z“"])/u))
  const sentences = paragraphs.flat().filter(s => s.split(/\s+/u).length >= 5)
  const pairs = paragraphs.flatMap(p => p.slice(1).map((next, i) => [p[i]!, next] as const))
  if (sentences.length < 5 || pairs.length < 4 || vocabulary.length < 6) {
    throw new Error(base.slug + ': need six vocabulary cards, five sentences and four within-paragraph transitions')
  }
  const seed = Array.from(base.slug).reduce((n, ch) => n + ch.charCodeAt(0), 0)
  const choice = (key: string, itemType: Choice['itemType'], prompt: string, correct: string, others: string[],
    explanationZh: string, evidence: string[], target = 't-read'): Task => {
    const override = extension.choices?.[key]
    if (override && !override.plan) throw new Error(base.slug + ': missing CAP plan for ' + key)
    const recall = itemType === 'vocabulary'
    const link = key.startsWith('link')
    const across = key === 'structure'
    const orderTask = itemType === 'sequence' && !link
    const operation = across ? 'Reconstruct the order of details across the article'
      : recall ? 'Match a whole example to its meaning in context'
      : link ? 'Trace the next statement within one paragraph'
      : orderTask ? 'Reconstruct the word order of a reading-linked sentence'
      : 'Use the first clause to recover the original sentence ending'
    const plan: CapAssessmentPlan = override?.plan ?? {
      learningObjective: operation, primarySkill: across ? 'text_structure' : recall ? 'vocabulary_in_context' : link ? 'text_structure'
        : orderTask ? 'grammar_in_context' : 'explicit_detail',
      secondarySkills: recall ? [] : ['explicit_detail'], genre: 'article_informational',
      targetLanguageDifficulty: support ? 'A1_elementary' : 'A2_basic', targetCognitiveDepth: across ? 'D2_single_step_inference' : 'D1_verbatim_retrieval',
      evidenceMode: recall ? 'sentence_context' : 'text_only',
      evidenceSpan: across ? 'multi_paragraph_global' : link ? 'cross_sentence_local' : 'single_sentence',
      evidenceScope: recall ? 'vocabulary_table' : 'primary_reading',
      evidenceAnchors: evidence.map(anchorText => {
        const index = source.studentLesson.reading.blocks.findIndex(b => b.type === 'paragraph' && b.text.includes(anchorText))
        if (index < 0) throw new Error(base.slug + ': missing reading evidence for ' + anchorText)
        return { location: 'studentLesson.reading.blocks.' + index + '.text', anchorText }
      }),
      reasoningOperations: [operation], distractorStrategies: [orderTask ? 'reversed constituent order'
        : recall ? 'meaning of a different example' : 'true fragment from the wrong context'],
      precedentMode: 'anchor', borrowedDesignPrinciples: [operation], precedentRefs: [],
      intentionalRecall: recall, noPrecedentReason: null,
    }
    if (!override && !recall) {
      const [card] = retrieveCapPrecedents(plan, undefined, 1)
      if (!card) throw new Error(base.slug + ': no CAP precedent for ' + key)
      plan.precedentRefs = [card.ref]
    }
    const distractors = [...new Set(others)].filter(x => x !== correct).slice(0, 3)
    const at = (seed + Array.from(key).reduce((n, c) => n * 31 + c.charCodeAt(0), 0)) % 4
    distractors.splice(at, 0, correct)
    const item = override ?? { itemType, prompt, options: distractors, answer: 'ABCD'[at] as Choice['answer'], explanationZh }
    if (!['A', 'B', 'C', 'D'].includes(item.answer) || item.options?.length !== 4 || new Set(item.options.map(x => x.trim())).size !== 4) {
      throw new Error(base.slug + ': invalid choices for ' + key)
    }
    return { ...item, key, target, plan }
  }
  const write = (key: string, prompt: string, answer: string, explanationZh: string, target = 't-read'): Task =>
    ({ key, itemType: 'sentence-production', prompt, answer, explanationZh, target })
  const context = (i: number) => {
    const card = vocabulary[i]!
    return choice('word' + i, 'vocabulary', '哪個意思最符合這句話？ ' + card.exampleEn, card.exampleZh,
      rotate(vocabulary, i).map(v => v.exampleZh), card.word + ' 在這裡表示「' + card.meaningZh + '」。' + card.exampleZh, [], 't-vocab')
  }
  const order = (key: string, cue: string, text: string, why: string, target = 't-read', excerpts?: string[]) => {
    const [first, rest] = splitAt(text, 1 / 3)
    const [middle, last] = splitAt(rest, 0.5)
    const parts = excerpts ?? [first, middle, last]
    if (parts.some(part => !part)) throw new Error(base.slug + ': incomplete word cards for ' + key)
    const patterns = ['123', '132', '213', '231', '312', '321']
    const pattern = patterns[(seed + key.charCodeAt(key.length - 1)) % patterns.length]!
    const cards = [...pattern].map((n, i) => '(' + (i + 1) + ') ' + parts[Number(n) - 1]).join('  ')
    const correct = [...'123'].map(n => String(pattern.indexOf(n) + 1)).join('')
    const display = (s: string) => [...s].join(' → ')
    const words = new Set(text.toLowerCase().match(/[a-z]{4,}/g))
    const score = (s: string) => (s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter(w => words.has(w)).length
    const evidence = sentences.includes(text) ? text : [...sentences].sort((a, b) => score(b) - score(a))[0]!
    return choice(key, 'sequence', cue + ' ' + cards, display(correct), rotate(patterns, seed % patterns.length).map(display),
      text + ' ' + why, excerpts ?? [evidence], target)
  }
  const follow = (i: number) => {
    const index = Math.floor(i * pairs.length / 4)
    const [before, after] = pairs[index]!
    const short = (sentence: string) => {
      if (!support) return sentence
      const words = sentence.split(/\s+/u)
      return words.length <= 5 ? sentence : words.slice(0, 5).join(' ') + ' …'
    }
    const cue = support ? '看原文，下一句怎麼開頭？ ' : '依原文，哪一句緊接在這句後面？ '
    return choice('link' + i, 'sequence', cue + before, short(after),
      rotate(pairs, index).map(p => p[1]).filter(s => s !== before).map(short), '回到同一段，連起來讀一次。' + before + ' ' + after, [before, after])
  }
  const complete = (i: number) => {
    const [start, end] = splitAt(sentences[i]!, 0.55)
    return choice('ending' + i, 'context-clue', '依照文意，句子後半段是哪一個？ ' + start + ' …', end,
      rotate(sentences, i).map(s => splitAt(s, 0.55)[1]), '把前後線索連起來。' + sentences[i], [sentences[i]!])
  }
  const note = support
    ? order('note', '同學寫了「' + claim + '」選出訂正句的語序。', correction, whyZh)
    : write('note', (challenge ? '找出原文證據，用一句英文修正這個說法。' : '只改錯的地方，用一句英文訂正筆記。') + '「' + claim + '」', correction, whyZh)
  const apply = support
    ? order('apply', '看情境，幫同學排好回答。' + transfer, model, '確認回答有解決題目中的問題。', 't-comm')
    : write('apply', transfer + ' 用一句英文回答。', model, '可換個說法，保留情境中的關鍵條件。', 't-comm')
  const rebuild = (i: number) => order('line' + i, '找出原句的語序。', sentences[sentences.length - 1 - i]!, '對照原文，找出連在一起的詞。')
  const check: Group = ['核對同學的筆記', '先回想文章，再核對同學的說法。', [note]]
  const excerpts = [sentences[0]!, sentences[Math.floor(sentences.length / 2)]!, sentences.at(-1)!]
  const structure = () => order('structure', '依文章鋪陳，把三個線索排回原來順序。', excerpts.join(' '),
    '先找開場，再看作者怎麼帶到最後的重點。', 't-read', excerpts)
  const middle: Group[] = [
    ['接回文章線索', '回到原文，看看前後兩句怎麼接。', [follow(0), complete(0), follow(1)]],
    [challenge ? '重建文章脈絡' : '重組句子', challenge ? '先看段落順序，再確認句子語序。' : '先找主詞和動作，再確認語序。', challenge ? [structure(), rebuild(1)] : [rebuild(0), rebuild(1), rebuild(2)]],
    ['換個情境讀', '從例句找線索，再處理新問題。', [context(2), context(3)]],
  ]
  const long: Group[] = [
    ['補回句意', '讀完前半句，預測後面的意思。', [complete(1), complete(2), complete(3)]],
    ['追蹤段落脈絡', '把句子放回原文，找出前後關係。', [follow(2), support ? rebuild(3) : structure(), follow(3)]],
    ['換個角度看文章', '先讀懂例句，再回到文章。', [context(4), context(5), support ? rebuild(4)
      : write('headline', '用八個英文單字以內替文章下標，凸顯' + (challenge ? '容易被忽略的反差。' : '文章重點。'), headline, '標題要點出本文特有的事物或關係。')]],
  ]
  if (challenge) {
    long[1]![2][1] = write('evidence', '編輯想引用文章開場吸引讀者。摘錄一句交代情境的原文。',
      paragraphs[0]![0]!, '核對原文，接受能交代人物、事物或場景的其他開場句。')
  }

  const used = new Set<string>()
  const editions = ([60, 90, 120] as const).map(minutes => {
    const slug = base.slug + '-m' + minutes
    const pkg = structuredClone(source)
    pkg.metadata.jobId = 'golden-w1-job-' + slug
    pkg.metadata.inputFingerprint = 'fp-golden-' + slug
    const groups: Group[] = []
    groups.push(minutes === 60 && computeDeterministicPlanMinutes(pkg) > 60
      ? check : [check[0], '先看例句，再核對同學的說法。', [context(0), context(1), note]])
    if (minutes >= 90) groups.push(...middle)
    if (minutes === 120) groups.push(...long)
    if (minutes >= 90) {
      const last = groups.pop()!
      groups.push(['試用在新情境', '讀懂例句，再想想文章裡的做法能怎麼用。', [...last[2], apply]])
    }
    let serial = 0
    for (const [titleZh, instructionsZh, tasks] of groups) {
      const num = pkg.studentLesson.practice.length + 1
      const questions = tasks.map((task): QuestionV25 => {
        const id = 'E' + (++serial)
        if (task.options) {
          used.add(task.key)
          const plan = task.plan!
          pkg.qualityEvidence.criticalChecks.push({ id: 'cap-plan:' + id, passed: true, evidence: JSON.stringify(plan) })
          pkg.qualityEvidence.precedentRefs = [...new Set([...pkg.qualityEvidence.precedentRefs, ...plan.precedentRefs])]
        }
        pkg.answers.push({ questionId: id, answer: task.answer, acceptedAnswers: [], explanationZh: task.explanationZh, likelyMisconceptionZh: null, followUpZh: null })
        const target = pkg.learningPlan.targets.find(t => t.id === task.target) ?? pkg.learningPlan.targets.find(t => t.domain === 'reading')
        if (!target) throw new Error(slug + ': missing learning target')
        return { id, targetIds: [target.id], itemType: task.itemType, prompt: task.prompt,
          ...(task.options ? { options: task.options } : {}), writingLines: task.options ? 0 : 2,
          difficulty: support ? 'supported' : challenge && !task.options ? 'stretch' : 'on-level' }
      })
      pkg.studentLesson.practice.push({ id: 'm-' + num, stage: 'mission', titleZh, missionTagZh: '任務 ' + num + '｜' + titleZh, instructionsZh, hintZh: null, questions })
    }
    pkg.learningPlan.estimatedMinutes = computeDeterministicPlanMinutes(pkg)
    pkg.parentSummary.completionCheckZh = '請孩子指出原文中能訂正這則筆記的線索：「' + claim + '」'
    pkg.studentLesson.opening.howToUseZh = '先讀短文，再對照核心單字與文法。分次完成任務，隔天再複習。'
    return { ...base, slug, approvedHash: extension.approvedHashes?.[minutes], targetMinutes: minutes, canonicalSource: pkg as unknown as Record<string, unknown> }
  })
  for (const key of Object.keys(extension.choices ?? {})) {
    if (!used.has(key)) throw new Error(base.slug + ': unknown choice ' + key)
  }
  return editions
}
