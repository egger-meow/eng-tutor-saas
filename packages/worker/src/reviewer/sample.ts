import type { Review } from './review.js'

// Fictional student-performance-v1 snapshot. Never read customer data for this exercise.
export const synthetic = {
  projectionVersion: 'student-performance-v1',
  recentSubmissions: [
    { materialId: 'demo-week-2', counts: { correct: 4, incorrect: 2, ungraded: 1, unanswered: 1 } },
    { materialId: 'demo-week-1', counts: { correct: 3, incorrect: 3, ungraded: 1, unanswered: 1 } },
  ],
  items: [
    { materialId: 'demo-week-2', questionId: 'past-a', status: 'incorrect',
      promptNote: 'Yesterday we ___ to the park.', responseNote: 'go', canonicalAnswerNote: 'went' },
    { materialId: 'demo-week-2', questionId: 'past-b', status: 'incorrect',
      promptNote: 'I ___ a kite last Sunday.', responseNote: 'see', canonicalAnswerNote: 'saw' },
    { materialId: 'demo-week-2', questionId: 'reflection', status: 'open_review',
      promptNote: 'Which part would you like to practise?', responseNote: 'I want to tell a story about last week.' },
  ],
}

export const sampleOutput: Review = {
  childZh: '你已經完成了七題！下次說故事時，先圈出表示時間的字，再看看動詞要不要變化。',
  parentZh: '兩題都有過去時間的線索，孩子選了現在式。可以一起聊聊昨天做過的事，練習用英文說一句。',
  quality: 'no_concern_observed',
  observations: [{
    focusZh: '過去時間和不規則動詞', evidence: ['Q1', 'Q2'], confidence: 'medium',
    nextAction: 'transfer_check', suggestionZh: '換成校外教學的情境，確認能否依時間線索選擇動詞形式。',
  }],
}
