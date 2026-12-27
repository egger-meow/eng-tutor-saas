import type { Material } from './materials'
import type {
  ChildMaterialReflection,
  HomeworkSubmissionResult,
  SubmissionResult,
} from './student-material-api'
import type { ExamSprintBadgeInfo } from '../components/dashboard/LearningMemoryReceiptCard'

export type Week2Blueprint = {
  strengthLine: string
  reviewTargets: string[]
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

export function buildWeek2Blueprint({
  childName,
  materialTitle,
  learningFocus,
  submission,
  homeworkSubmission,
  reflection,
  examSprint,
}: {
  childName: string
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
    ? `線上已計分客觀題答對 ${correct} / ${objectiveTotal} 題`
    : '已交卷，目前沒有可計分的線上作答'
  const baseOutcome = [score, unanswered && `未作答 ${unanswered} 題`, open && `開放題 ${open} 題（不計分）`].filter(Boolean).join('，')
  const hwSuffix = homeworkSubmission?.results?.length && homeworkSubmission.results.every(r => r.status !== 'unanswered') ? '・已完成隔天複習' : ''
  const titlePrefix = materialTitle?.trim() ? `在《${materialTitle.trim()}》中，` : ''
  const strengthLine = `${titlePrefix}${baseOutcome}${hwSuffix}`

  const seen = new Set<string>()
  const reviewTargets: string[] = []
  for (const item of incorrectItems) {
    const raw = item.likely_misconception_zh?.trim() || item.explanation_zh?.trim() || ''
    if (!raw) continue
    const concise = truncateClean(raw, 84)
    if (seen.has(concise)) continue
    seen.add(concise)
    reviewTargets.push(concise)
    if (reviewTargets.length >= 2) break
  }

  if (reviewTargets.length === 0) {
    if (!objectiveTotal) {
      reviewTargets.push('可搭配紙本或開放題一起回顧，先了解孩子的想法。')
    } else if (unanswered) {
      reviewTargets.push('先一起看看未作答的題目，找出需要協助的地方。')
    } else if (incorrectItems.length === 0) {
      reviewTargets.push('這次已計分的客觀題全對，可以試著說明解題方法。')
    } else if (learningFocus?.trim()) {
      reviewTargets.push(`針對「${truncateClean(learningFocus, 60)}」換一個新情境再複習一次。`)
    } else {
      reviewTargets.push('依這次的實際作答題型，在第 2 份安排對應的觀念鞏固練習。')
    }
  }

  let pacingAdjustment: string
  if (reflection?.difficulty_feel === 'easy') {
    pacingAdjustment = `${childName}覺得上次有點簡單，第 2 份會適度提升文章深度與挑戰題。`
  } else if (reflection?.difficulty_feel === 'just_right') {
    pacingAdjustment = `${childName}覺得難度剛剛好，第 2 份會維持目前節奏並延伸新概念。`
  } else if (reflection?.difficulty_feel === 'hard') {
    pacingAdjustment = `${childName}覺得上次有點難，第 2 份會增加中文鷹架與分段引導提示。`
  } else {
    pacingAdjustment = '可以先問孩子哪些地方需要更多時間或提示。'
  }

  let topicDirection: string
  if (reflection?.next_topic_wish === 'custom' && reflection.custom_topic_note?.trim()) {
    topicDirection = `${childName}許願下次想看：「${truncateClean(reflection.custom_topic_note, 60)}」`
  } else if (reflection?.next_topic_wish === 'keep_interest') {
    topicDirection = `${childName}想繼續目前這個興趣主題，第 2 份會深入延伸新角度。`
  } else if (reflection?.next_topic_wish === 'try_new') {
    topicDirection = `${childName}想換個新主題試試看，第 2 份會切換成全新興趣故事。`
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

  return {
    strengthLine,
    reviewTargets,
    pacingAdjustment,
    topicDirection,
    examScopeLine,
  }
}
