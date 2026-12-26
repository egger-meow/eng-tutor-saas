import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { StageStepperBar } from './StageStepperBar'
import { StudentLessonRenderer } from './StudentLessonRenderer'
import type { MaterialSessionPlan } from '../../../lib/material-session-plan'
import type { StudentLesson } from '../../../types/student-material'

const samplePlan: MaterialSessionPlan = {
  firstStep: 'stage-1',
  steps: [
    { id: 'stage-1', label: '先讀先試 (約 10 分鐘)', chapterId: 'reading', questionIds: ['q1', 'q2'], descriptionZh: '' },
    { id: 'stage-2', label: '理解與練習', chapterId: 'instruction', questionIds: ['q3'], descriptionZh: '' },
    { id: 'stage-3', label: '複習與作業', chapterId: 'homework', questionIds: ['h1'], descriptionZh: '' },
  ],
}

const sampleLesson: StudentLesson = {
  opening: { goalsZh: ['目標一'] },
  reading: { title: 'Redstone Logic', passage: 'Redstone powers blocks.', blocks: [] },
  vocabulary: [{ id: 'v1', word: 'power', partOfSpeech: 'v.', definition: '驅動', exampleEn: 'It powers blocks.', exampleZh: '它驅動方塊。' }],
  instruction: [{ id: 'inst-1', titleZh: 'be 動詞', explanationZh: '用法說明' }],
  practice: [
    {
      id: 'p1',
      stage: 'guided',
      titleZh: '第一階段',
      questions: [
        { id: 'q1', prompt: 'Question One', options: ['A', 'B'] },
        { id: 'q2', prompt: 'Question Two', options: ['A', 'B'] },
        { id: 'q3', prompt: 'Question Three', options: ['A', 'B'] },
      ],
    },
  ],
  homework: {
    purposeZh: '隔天複習',
    questions: [{ id: 'h1', prompt: 'Homework One', options: ['A', 'B'] }],
  },
}

describe('StageStepperBar & Segmented StudentLessonRenderer', () => {
  it('renders 3 friendly stage pills and full-page toggle', () => {
    const html = renderToStaticMarkup(
      <StageStepperBar
        plan={samplePlan}
        activeStageId="stage-1"
        answers={{ q1: 'A', q2: 'B' }}
        submitted={false}
        onSelectStage={vi.fn()}
        onToggleFullPage={vi.fn()}
      />,
    )
    expect(html).toContain('讀懂故事')
    expect(html).toContain('學會使用')
    expect(html).toContain('隔天再記一次')
    expect(html).toContain('全頁檢視')
    expect(html).toContain('aria-current="step"')
  })

  it('renders only stage-1 reading and first 2 questions when activeStageId is stage-1', () => {
    const html = renderToStaticMarkup(
      <StudentLessonRenderer
        lesson={sampleLesson}
        answers={{}}
        selfCheck={[]}
        readOnly={false}
        activeStageId="stage-1"
        onAnswerChange={vi.fn()}
        onToggleSelfCheck={vi.fn()}
      />,
    )
    expect(html).toContain('Redstone Logic')
    expect(html).toContain('Question One')
    expect(html).toContain('Question Two')
    expect(html).not.toContain('Question Three')
    expect(html).not.toContain('Homework One')
  })

  it('keeps review keys hidden even if a legacy main result includes them', () => {
    const html = renderToStaticMarkup(
      <StudentLessonRenderer lesson={sampleLesson} answers={{}} selfCheck={[]} readOnly
        activeStageId="stage-3" homeworkReadOnly={false}
        results={[{ question_id: 'h1', status: 'unanswered', correct_answer: 'B' }]}
        onAnswerChange={vi.fn()} onToggleSelfCheck={vi.fn()} />,
    )
    expect(html).toContain('Homework One')
    expect(html).not.toContain('option-correct')
    expect(html).not.toContain('正解')
  })

  it('renders stage-2 instruction, PassagePeek trigger, and preserves Q3 numbering', () => {
    const html = renderToStaticMarkup(
      <StudentLessonRenderer
        lesson={sampleLesson}
        answers={{}}
        selfCheck={[]}
        readOnly={false}
        activeStageId="stage-2"
        onAnswerChange={vi.fn()}
        onToggleSelfCheck={vi.fn()}
      />,
    )
    expect(html).toContain('be 動詞')
    expect(html).toContain('看原文')
    expect(html).toContain('Q3.')
    expect(html).toContain('Question Three')
    expect(html).not.toContain('Question One')
  })
})
