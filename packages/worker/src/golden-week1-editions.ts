import { computeDeterministicPlanMinutes, type CurriculumPackageV30 } from '@paper-english/generator'
import type { GoldenWeek1PacketEnvelope } from './golden-week1-library.js'

type Extension = {
  approvedHashes?: Partial<Record<60 | 90 | 120, string>>
  claim: string
  correction: string
  whyZh: string
  transfer: string
  model: string
  headline: string
}
type Task = [prompt: string, answer: string, explanation: string, target?: string]

export function buildGoldenEditions(base: GoldenWeek1PacketEnvelope, extension: Extension) {
  for (const key of ['claim', 'correction', 'whyZh', 'transfer', 'model', 'headline'] as const) {
    if (!extension || typeof extension[key] !== 'string' || !extension[key].trim()) {
      throw new Error(base.slug + ': missing edition field ' + key)
    }
  }
  const source = base.canonicalSource as unknown as CurriculumPackageV30
  const { claim, correction, whyZh, transfer, model, headline } = extension
  const paragraphs = source.studentLesson.reading.blocks.filter(b => b.type === 'paragraph')
  const vocabulary = source.studentLesson.vocabulary
  const vocabTask = (index: number): Task => {
    const v = vocabulary[index]!
    return ['把「' + v.exampleZh + '」譯成英文，使用 ' + v.word + '。', v.exampleEn, '確認 ' + v.word + ' 在句中表示「' + v.meaningZh + '」，時態和句意合理即可。', 't-vocab']
  }
  const opening = paragraphs[0]
  if (opening?.type !== 'paragraph' || vocabulary.length < 5) throw new Error(base.slug + ': incomplete reading')
  const first = opening.text.split(/(?<=[.!?])\s/u)[0]!
  const embedded = (s: string) => s.startsWith('Jun ') ? s : s[0]!.toLowerCase() + s.slice(1)
  const groups: [string, Task[]][] = [
    ['替同學核對筆記', [
      ['同學寫下「' + claim + '」請依原文用英文改正。', correction, whyZh],
      [transfer, model, '答案可不同。請確認做法能解決題目中的問題，並且符合文章線索。', 't-comm'],
    ]],
    ['幫校刊編輯下標', [
      ['寫一個不超過八個英文單字的新標題，讓人想讀下去。', headline, '點出文章特有的事物或反差，保留一點懸念。'],
      ['為你的標題找證據。從開頭抄出一句能帶讀者進入情境的話。', first, '從首段找出人物、物品或場景。不必逐字符合範例。'],
      ['用兩句英文告訴編輯，讀者可能誤會什麼、實際情況又如何。第一句用 Some people think 開頭。', 'Some people think ' + embedded(claim) + ' But ' + embedded(correction), '先交代誤會，再說明真相。' + whyZh],
    ]],
    ['遮住單字卡，試著還原英文', [vocabTask(0), vocabTask(2), vocabTask(4)]],
    ['設計一場真假快問快答', [
      ['把「替同學核對筆記」裡的錯誤筆記改成一道英文是非題，用 Is it true that 開頭。', 'Is it true that ' + embedded(claim).slice(0, -1) + '?', 'that 後面保留直述句的語序。', 't-gram'],
      ['同伴答錯了。先用英文鼓勵對方，再指出一個關鍵線索。', 'Good try! ' + correction, '回應要友善，並指出具體事實。' + whyZh, 't-comm'],
      ['交換角色。寫一句英文請對方指出課文的證據，別直接問答案。', 'Which sentence helped you decide?', '問哪一句提供幫助，讓對方說出判斷依據。', 't-comm'],
    ]],
    ['錄一段英文預告', [
      ['先用一個英文問題邀請聽眾猜猜看，問題裡要提到一個課文單字。', 'What comes to mind when you hear the word “' + vocabulary[1]!.word + '”?', '問題要與主題有關，並留給聽眾猜測空間。', 't-vocab'],
      ['把第一段的場景和你的新標題串成兩句英文開場白。', 'Welcome to “' + headline + '.” ' + first, '先介紹節目，再讓聽眾走進文章開頭。'],
      ['邀請聽眾留言。用英文問他們原本怎麼想，以及哪一點改變了想法。', 'What did you think at first? What changed your mind?', '分別問原先的想法和改變的原因。', 't-comm'],
      ['最後替下一集留一個生活應用問題。用 What would you do 或請聽眾留言的方式，重新提出校刊任務前的情境題。', 'Leave us a comment. ' + transfer, '可換人物或地點，保留原本需要解決的問題。', 't-comm'],
    ]],
  ]
  return ([60, 90, 120] as const).map((minutes, index) => {
    const slug = base.slug + '-m' + minutes
    const pkg = structuredClone(source)
    pkg.metadata.jobId = 'golden-w1-job-' + slug
    pkg.metadata.inputFingerprint = 'fp-golden-' + slug
    let n = 0
    for (const [titleZh, tasks] of groups.slice(0, 1 + index * 2)) {
      const num = pkg.studentLesson.practice.length + 1
      const selected = minutes === 60 && computeDeterministicPlanMinutes(pkg) > 60 ? tasks.slice(0, 1) : tasks
      const questions = selected.map(([prompt, answer, explanation, target = 't-read']) => {
        const id = 'E' + (++n)
        pkg.answers.push({ questionId: id, answer, acceptedAnswers: [], explanationZh: explanation, likelyMisconceptionZh: null, followUpZh: null })
        return { id, targetIds: [pkg.learningPlan.targets.some(t => t.id === target) ? target : 't-read'], itemType: 'sentence-production' as const, prompt, writingLines: 4, difficulty: 'on-level' as const }
      })
      pkg.studentLesson.practice.push({ id: 'm-' + num, stage: 'mission', titleZh, missionTagZh: '任務 ' + num + '｜' + titleZh, instructionsZh: '用英文作答。可以先說給同伴聽，再寫下來。', hintZh: '先找出文中相關的動作或物品。', questions })
    }
    pkg.learningPlan.estimatedMinutes = computeDeterministicPlanMinutes(pkg)
    pkg.parentSummary.completionCheckZh = '確認孩子完成 ' + pkg.studentLesson.practice.length + ' 個任務及 ' + pkg.studentLesson.homework.questions.length + ' 題作業，請孩子說明為什麼這句話有問題：「' + claim + '」'
    pkg.studentLesson.opening.howToUseZh = '本週約 ' + pkg.learningPlan.estimatedMinutes + ' 分鐘。先讀文章和例句，再分次完成任務，隔天做作業。'
    return { ...base, slug, approvedHash: extension.approvedHashes?.[minutes], targetMinutes: minutes, canonicalSource: pkg as unknown as Record<string, unknown> }
  })
}
