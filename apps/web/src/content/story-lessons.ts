import { STUDENT_PERSONAS } from './story-personas'
import type { StudentLesson } from '../types/student-material'

const stories = {
  'last-shot': {
    ending: 'Mia caught it and scored just as the bell rang. Leo smiled. His last pass was more important than his last shot.',
    words: [['hesitate', 'v.', '猶豫', 'Don’t hesitate to ask.'], ['score', 'v.', '得分', 'Can we score again?']],
    rule: '過去式的否定句', tip: 'didn’t 已經表示過去，後面接原形動詞。',
    example: 'Leo didn’t shoot.',
    question: 'Why did Leo pass the ball?', options: ['Mia was close to the basket.', 'Mia was far away.', 'The game was over.'], correct: 0,
    clue: '找出 near the basket，再看 Leo 接著做了什麼。',
    grammar: 'Mia didn’t ___ the ball.', choices: ['dropped', 'drop', 'drops'], key: 1,
    writing: '用 didn’t 寫出 Leo 最後沒有做的事。',
  },
  'last-train': {
    ending: 'The girl slowly lowers her hand. A boy on the platform takes a step forward, then stops. For a moment, we feel how hard it is to say goodbye.',
    words: [['wave', 'v.', '揮手', 'We wave to the driver.'], ['platform', 'n.', '月台', 'I wait on the platform.']],
    rule: '用 who 補充人物動作', tip: '從 who 往前找人，再把 who 後面的動作接回那個人。',
    example: 'I see a boy who takes a step forward.',
    question: 'Who waves goodbye?', options: ['The animator', 'The girl', 'The boy'], correct: 1,
    clue: 'a girl 緊接著 who is waving，揮手的是車窗裡的女孩。',
    grammar: 'The girl ___ is waving looks sad.', choices: ['where', 'when', 'who'], key: 2,
    writing: '用 who 把男孩和他往前走的動作寫在同一句裡。',
  },
  'deep-blue': {
    ending: 'Imagine watching a whale rest near the surface. It rises for air and then slips below the waves again. Even during a quiet rest, that short trip matters.',
    words: [['surface', 'v.', '浮出水面', 'We watch a whale surface.'], ['breath', 'n.', '一口氣', 'Take a deep breath.']],
    rule: '用 although 連接反差', tip: 'although 引出讓步的情況，另一句說出與預期不同的事。同一句不再加 but。',
    example: 'Although whales live in water, they need air.',
    question: 'Why does the whale rise?', options: ['To find a boat', 'To catch a fish', 'To breathe'], correct: 2,
    clue: 'surface to breathe 中的 to 說明了浮上來的目的。',
    grammar: '___ the whale is resting, it still needs air.', choices: ['Although', 'So', 'And'], key: 0,
    writing: '用 although 描述鯨魚的生活環境和呼吸方式。',
  },
} as const

export function storyLesson(slug: string | null) {
  const persona = STUDENT_PERSONAS.find(p => p.illustration === slug)
  if (!persona) return
  const data = stories[persona.illustration]
  const passage = persona.before + persona.focus + persona.after + ' ' + data.ending
  const questions = [
    { questionId: 'R1', prompt: data.question, options: [...data.options], key: data.correct, explanation: data.clue },
    { questionId: 'G1', prompt: data.grammar, options: [...data.choices], key: data.key, explanation: data.tip },
  ]
  const writing = { questionId: 'H1', prompt: data.writing }
  const lesson: StudentLesson = {
    opening: { goalsZh: [data.rule, '回到故事找出作答線索'], howToUseZh: persona.note },
    vocabulary: data.words.map(([word, partOfSpeech, meaningZh, exampleEn]) => ({ id: word, word, partOfSpeech, meaningZh, exampleEn })),
    reading: { title: persona.title, passage, genre: 'narrative', readingTipsZh: [persona.hintTrigger.split('？')[0] + '？'] },
    instruction: [{ id: 'focus', titleZh: data.rule, explanationZh: data.tip,
      workedExamples: [{ example: data.example, walkthroughZh: persona.hintBody }] }],
    practice: [{ id: 'practice', titleZh: '故事與句型', instructionsZh: '每題選一個答案。',
      questions: questions.map(({ questionId, prompt, options }) => ({ id: questionId, questionId, prompt, options, type: 'multiple-choice' })) }],
    selfCheckZh: ['我能指出支持答案的句子', '我能用自己的話說明句型'],
    homework: { purposeZh: '用一句英文重述故事。', questions: [{ ...writing, id: 'H1', type: 'sentence-writing', writingLines: 3 }] },
  }
  const references = questions.map(({ questionId, options, key, explanation }) =>
    ({ questionId, answer: 'ABC'[key] + '. ' + options[key], explanation }))
  references.push({ questionId: 'H1', answer: data.example, explanation: data.tip })
  return { persona, lesson, questions: [...questions, writing], references, focus: data.rule }
}
