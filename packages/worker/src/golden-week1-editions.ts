import { type CapAssessmentPlan, computeDeterministicPlanMinutes, type CurriculumPackageV30, type QuestionV25 } from '@paper-english/generator'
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
  choices: Record<string, Choice>
  writing?: Partial<Record<'headline' | 'evidence', { prompt: string; answer: string; explanationZh: string }>>
}
type Task = (Choice | { itemType: 'sentence-production', prompt: string, answer: string, explanationZh: string, options?: never }) & {
  key: string
  target: string
}
type Group = [title: string, instructions: string, tasks: Task[]]

export function buildGoldenEditions(base: GoldenWeek1PacketEnvelope, extension: Extension) {
  for (const key of ['claim', 'correction', 'whyZh', 'transfer', 'model'] as const) {
    if (!extension || typeof extension[key] !== 'string' || !extension[key].trim()) {
      throw new Error(base.slug + ': missing edition field ' + key)
    }
  }
  const source = base.canonicalSource as unknown as CurriculumPackageV30
  const { claim, correction, whyZh, transfer, model } = extension
  const support = base.levelTier === 'support'
  const challenge = base.levelTier === 'challenge'
  const lines = challenge ? [1] : support ? [0, 1, 2, 3, 4] : [0, 1, 2]
  const keys = [
    ...Array.from({ length: 6 }, (_, i) => 'word' + i),
    ...Array.from({ length: 4 }, (_, i) => ['link' + i, 'ending' + i]).flat(),
    ...lines.map(i => 'line' + i), ...(support ? ['note', 'apply'] : ['structure']),
  ]
  const choices = extension.choices ?? {}
  for (const key of Object.keys(choices)) {
    if (!keys.includes(key)) throw new Error(base.slug + ': unknown choice ' + key)
    const item = choices[key]!
    if (!item?.plan) throw new Error(base.slug + ': missing CAP plan for ' + key)
    if (/[a-z]_{2,}|_{2,}[a-z]/i.test(item.prompt)) {
      throw new Error(base.slug + ': use whole-word blanks and fully inflected options for ' + key)
    }
    if (!item.prompt?.trim() || !item.explanationZh?.trim() || !['A', 'B', 'C', 'D'].includes(item.answer)
      || !Array.isArray(item.options) || item.options.length !== 4 || item.options.some(x => !x.trim())
      || new Set(item.options.map(x => x.trim().toLowerCase())).size !== 4) {
      throw new Error(base.slug + ': invalid choices for ' + key)
    }
  }
  // A missing task must never silently replace an edited question with a mechanical one.
  const missing = keys.filter(key => !choices[key])
  if (missing.length) throw new Error(base.slug + ': author contextual choices for ' + missing.join(', '))
  const choice = (key: string, target = 't-read'): Task => ({ ...choices[key]!, key, target })
  const write = (key: string, prompt: string, answer: string, explanationZh: string, target = 't-read'): Task =>
    ({ key, itemType: 'sentence-production', prompt, answer, explanationZh, target })
  for (const key of Object.keys(extension.writing ?? {})) {
    if (support || !(key === 'headline' || (challenge && key === 'evidence'))) throw new Error(base.slug + ': unknown writing task ' + key)
  }
  const editorial = (key: 'headline' | 'evidence'): Task => {
    const item = extension.writing?.[key]
    if (!item?.prompt?.trim() || !item.answer?.trim() || !item.explanationZh?.trim()) {
      throw new Error(base.slug + ': missing writing task ' + key)
    }
    if (key === 'headline' && item.answer.trim().split(/\s+/u).length > 8) throw new Error(base.slug + ': long headline')
    if (key === 'evidence' && !source.studentLesson.reading.blocks.some(b => b.type === 'paragraph' && b.text.includes(item.answer))) {
      throw new Error(base.slug + ': evidence must quote the reading')
    }
    return write(key, item.prompt, item.answer, item.explanationZh)
  }
  const context = (i: number) => choice('word' + i, 't-vocab')
  const follow = (i: number) => choice('link' + i)
  const complete = (i: number) => choice('ending' + i)
  const line = (i: number) => choice('line' + i)
  const note = support
    ? choice('note')
    : write('note', (challenge ? '找出原文證據，用一句英文修正這個說法。' : '只改錯的地方，用一句英文訂正筆記。') + '「' + claim + '」', correction, whyZh)
  const apply = support
    ? choice('apply', 't-comm')
    : write('apply', transfer + ' 用一句英文回答。', model, '可換個說法，保留情境中的關鍵條件。', 't-comm')
  const check: Group = ['核對同學的筆記', '先回想文章，再核對同學的說法。', [note]]
  function readingMission(tasks: Task[], title: string, instructions: string): Group {
    if (tasks.every(t => t.itemType === 'inference')) {
      return ['從線索推論', '先找出文中確定的事，再選出最合理的推論。', tasks]
    }
    if (tasks.every(t => t.itemType === 'context-clue')) {
      return ['從上下文找意思', '讀一讀關鍵字詞前後的句子，看看哪個意思最合適。', tasks]
    }
    if (tasks.some(t => t.itemType === 'main-idea')) {
      return ['從細節看主旨', '對照各段的重點，分清楚文章主旨和個別細節。', tasks]
    }
    return [title, instructions, tasks]
  }
  const middle: [Group, Group, Group] = [
    ['接回文章線索', '對照前後文，找出支持答案的線索。', [follow(0), complete(0), follow(1)]],
    readingMission(challenge ? [choice('structure'), line(1)] : [line(0), line(1), line(2)],
      '讀懂關鍵句', '先讀題目，再回原文確認句子之間的關係。'),
    ['換個情境讀', '把選項放進例句，看看意思通不通。', [context(2), context(3)]],
  ]
  const long: Group[] = [
    readingMission([complete(1), complete(2), complete(3)], '掌握句意', '先想想文中發生了什麼，再逐一核對選項。'),
    ['追蹤段落脈絡', challenge ? '先找線索，再摘出支持判斷的原文短語。' : '對照各段的細節，找出前後關係。',
      [follow(2), support ? line(3) : challenge ? editorial('evidence') : choice('structure'), follow(3)]],
    ['換個角度看文章', support ? '讀懂例句，回到文章，再試著解決新問題。' : '讀懂例句，替文章下標，再用一句英文回答新問題。',
      [context(4), context(5), support ? line(4) : editorial('headline'), apply]],
  ]

  const editions = ([60, 90, 120] as const).map(minutes => {
    const slug = base.slug + '-m' + minutes
    const pkg = structuredClone(source)
    pkg.metadata.jobId = 'golden-w1-job-' + slug
    pkg.metadata.inputFingerprint = 'fp-golden-' + slug
    const groups: Group[] = []
    groups.push(minutes === 60 && computeDeterministicPlanMinutes(pkg) > 60
      ? check : [check[0], '先看例句，再核對同學的說法。', [context(0), context(1), note]])
    if (minutes >= 90) groups.push(middle[0], middle[1])
    if (minutes === 120) groups.push(middle[2], ...long)
    if (minutes === 90) {
      groups.push(['試用在新情境', support ? '先讀例句，再選出適合新情境的回答。' : '先讀例句，再用一句英文回答新問題。', [...middle[2][2], apply]])
    }
    let serial = 0
    for (const [titleZh, instructionsZh, tasks] of groups) {
      const num = pkg.studentLesson.practice.length + 1
      const questions = tasks.map((task): QuestionV25 => {
        const id = 'E' + (++serial)
        if (task.options) {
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
  return editions
}
