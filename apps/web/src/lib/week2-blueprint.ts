import type { Question } from '../types/student-material'
import type { Material } from './materials'
import type {
  ChildMaterialReflection,
  HomeworkSubmissionResult,
  SubmissionResult,
} from './student-material-api'
import type { ExamSprintBadgeInfo } from '../components/dashboard/LearningMemoryReceiptCard'

export type Week2Blueprint = {
  focus: string
  evidence: string
  practice: string
  strengthLine: string
  pacingAdjustment: string
  topicDirection: string
  examScopeLine: string | null
}

function truncateClean(text: string, maxLen = 84): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, maxLen - 1)}…`
}

export function isWeek1FreeUnlockEligible({
  material,
  submission,
  hasActivePaidSubscription,
  hasAcceptedNextJob,
}: {
  material: Pick<Material, 'week_number'>
  submission: SubmissionResult | null
  hasActivePaidSubscription: boolean
  hasAcceptedNextJob: boolean
}): boolean {
  if (!submission) return false
  if (hasActivePaidSubscription) return false
  if (hasAcceptedNextJob) return false
  return material.week_number === 1 || material.week_number == null
}

const practiceCues = new Map([
  ['detail', ['找細節', '換一篇短文，先圈出題目問的對象，再找出描述它的那句話。最後比較兩個相似選項，說出哪個細節對不上。']],
  ['inference', ['推論', '讀一個新情境，把兩個線索連起來推測結果，再指出哪個選項缺少依據。']],
  ['context-clue', ['用上下文猜字義', '把生字放進新句子，先遮住它猜意思，再放回原句檢查前後是否通順。']],
  ['grammar', ['文法', '保留同一句話，換掉主詞或時間。比較兩個版本，找出哪個字也得跟著改。']],
  ['vocabulary', ['單字運用', '把同一個字放進兩個生活情境，選出合適用法，再用自己的例子造句。']],
])

export function buildWeek2Blueprint({
  reviewId,
  childName,
  questions = [],
  materialTitle,
  learningFocus,
  submission,
  homeworkSubmission,
  reflection,
  examSprint,
}: {
  childName: string
  reviewId?: string
  questions?: Question[]
  materialTitle?: string | null
  learningFocus?: string | null
  submission: SubmissionResult
  homeworkSubmission?: HomeworkSubmissionResult | null
  reflection?: ChildMaterialReflection | null
  examSprint?: ExamSprintBadgeInfo | null
}): Week2Blueprint {
  const results = submission.results ?? []
  const correct = results.filter((r) => r.status === 'correct').length
  const incorrectItems = results.filter((r) => r.status === 'incorrect')
  const objectiveTotal = correct + incorrectItems.length

  const unanswered = results.filter(r => r.status === 'unanswered').length
  const open = results.filter(r => r.status === 'open_review').length
  const score = objectiveTotal > 0
    ? `線上計分題答對 ${correct} / ${objectiveTotal} 題`
    : '已交卷，目前沒有可計分的線上作答'
  const baseOutcome = [score, unanswered && `未作答 ${unanswered} 題`, open && `開放題 ${open} 題（不計分）`].filter(Boolean).join('，')
  const hwSuffix = homeworkSubmission?.results?.length && homeworkSubmission.results.every(r => r.status !== 'unanswered') ? '・已完成隔天複習' : ''
  const titlePrefix = materialTitle?.trim() ? `在《${materialTitle.trim()}》中，` : ''
  const types = new Map(questions.map(q => [q.id || q.questionId, q.itemType]))
  const cue = (id: string) => practiceCues.get(types.get(id) ?? '')
  const target = incorrectItems.find(item => item.question_id === reviewId)
    ?? incorrectItems.find(item => cue(item.question_id)) ?? incorrectItems[0]
  const missed = target && cue(target.question_id)
  const success = results.filter(item => item.status === 'correct')
    .map(item => cue(item.question_id)).find(item => item && item !== missed)
  const evidence = [
    success && `${childName}這次答對了「${success[0]}」的題目`,
    missed && `「${missed[0]}」有答錯的題目`,
  ].filter(Boolean).join('，')
  const strengthLine = `${titlePrefix}${baseOutcome}${hwSuffix}${evidence ? '。' + evidence + '。' : ''}`

  const pacingAdjustment = reflection?.difficulty_feel === 'easy'
    ? '覺得偏簡單，建議多一道挑戰。'
    : reflection?.difficulty_feel === 'just_right'
      ? '難度剛好，維持目前節奏。'
      : reflection?.difficulty_feel === 'hard'
        ? '覺得有點難，建議分段閱讀，加上中文提示。'
        : ''

  let topicDirection: string
  if (reflection?.next_topic_wish === 'custom' && reflection.custom_topic_note?.trim()) {
    topicDirection = `${childName}許願下次想看：「${truncateClean(reflection.custom_topic_note, 60)}」`
  } else if (reflection?.next_topic_wish === 'keep_interest') {
    topicDirection = `想繼續目前這個興趣主題，換個角度讀。`
  } else if (reflection?.next_topic_wish === 'try_new') {
    topicDirection = `下次想換個新主題。`
  } else if (reflection?.next_topic_wish === 'exam_sprint') {
    topicDirection = examSprint?.active
      ? `${childName}許願加強段考準備，第 2 份會依已設定的段考目標（${examSprint.label || '校內段考'}）安排考前練習。`
      : `${childName}許願加強段考準備，第 2 份會安排貼近校內段考題型的閱讀與文法練習（歡迎在檔案補上段考日期與範圍）。`
  } else {
    topicDirection = `延續 ${childName} 的興趣檔案，安排全新閱讀主題。`
  }

  const examScopeLine = examSprint?.active
    ? `已納入近期段考目標${examSprint.label ? `（${examSprint.label}）` : ''}${examSprint.daysUntil !== null ? `・倒數 ${examSprint.daysUntil} 天` : ''}`
    : null

  const detail = target?.likely_misconception_zh?.trim() || target?.explanation_zh?.trim()
  const observation = target
    ? detail || `有 ${incorrectItems.length} 題答錯，先比較所選答案和正解。`
    : !objectiveTotal ? '還沒有可計分的答案，先從短文裡的一個細節開始。'
      : unanswered ? '還有題目未作答，先從已完成的部分延伸。'
        : '這次已計分的客觀題全對，可以試著說明解題方法。'
  const context = learningFocus?.trim() ? `用「${truncateClean(learningFocus, 60)}」的新例子` : '換個情境'

  return {
    focus: missed?.[0] ?? (target ? '辨別選項差異' : objectiveTotal ? '說出解題理由' : '讀懂題意'),
    evidence: observation,
    practice: target ? missed?.[1] ?? `${context}再練一次。先找出支持答案的線索，再比較容易混淆的兩種說法。`
      : objectiveTotal ? '換一個情境，試著先說出理由，再看選項核對。' : '先讀一段短文，用自己的話說出一個細節，再回原文核對。',
    strengthLine,
    pacingAdjustment,
    topicDirection,
    examScopeLine,
  }
}
