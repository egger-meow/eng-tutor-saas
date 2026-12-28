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
      promptNote: 'Yesterday we ___ to the park.', responseNote: 'go', optionNotes: ['go', 'went'], canonicalAnswerNote: 'went' },
    { materialId: 'demo-week-2', questionId: 'past-b', status: 'incorrect',
      promptNote: 'I ___ a kite last Sunday.', responseNote: 'see', optionNotes: ['see', 'saw'], canonicalAnswerNote: 'saw' },
    { materialId: 'demo-week-2', questionId: 'reflection', status: 'open_review',
      promptNote: 'Which part would you like to practise?', responseNote: 'I want to tell a story about last week.' },
  ],
}

export const sampleOutput: Review = {
  observations: [
    { ref: 'Q1', quote: 'Yesterday', focus: '昨天的動作', childZh: '你選了 go。圈出表示時間的字 Yesterday，昨天去要用 went。',
      parentZh: '孩子選了現在式 go，題目說的是昨天。請孩子指出時間詞。', practice: '換個地點，分別用今天和昨天描述行程。' },
    { ref: 'Q2', quote: 'last Sunday', focus: '上週的事', childZh: '你選了 see，但上週日已經過去了，要用 saw。',
      parentZh: '孩子選了 see，可以問上週日看到風箏該怎麼說。', practice: '換成上週六看見小狗，試著說完整句子。' },
  ],
}
