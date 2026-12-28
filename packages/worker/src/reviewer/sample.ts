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
  observations: [{ strategy: 'time', evidence: ['Q1', 'Q2'] }],
}
