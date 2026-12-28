import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { Question } from '../../../types/student-material'
import { letterBoard, PassageContext } from './use-letter-drag'
import { QuestionRenderer } from './QuestionRenderer'
import { PracticeRenderer } from './PracticeRenderer'

it('shows the localized mission beside an English title without doubling a Chinese title', () => {
  const render = (titleZh: string) => renderToStaticMarkup(<PracticeRenderer
    practice={[{ id: 'm-2', stage: 'apply', titleZh, missionTagZh: '任務 2｜句型實作', instructionsZh: '選一句。', questions: [sequence] }]}
    draftAnswers={{}} onAnswerChange={vi.fn()} />)
  expect(render('simple past')).toContain('任務 2｜句型實作')
  expect(render('simple past')).toContain('simple past')
  expect(render('句型實作')).toContain('實戰應用')
})

const sequence: Question = {
  id: 'q', prompt: 'Put in order. A. Read. B. Write.',
  responseLayout: { type: 'sequence', items: ['first', 'second'].map(responseUnitId =>
    ({ responseUnitId, placeholder: 'Letter A–B' })) },
}
it('restores explicit finite sequences and leaves ambiguous or historical responses editable', () => {
  expect(letterBoard(sequence, { second: 'A' })?.values).toEqual(['', 'A'])
  for (const answers of [{ first: 'A', second: 'A' }, { first: 'A', second: 'I wrote a sentence.' }]) {
    expect(letterBoard(sequence, answers)).toBeUndefined()
  }
  expect(letterBoard({ ...sequence, prompt: 'Order, letters may repeat. A. Read. B. Write.' }, {})).toBeUndefined()
  expect(letterBoard({ ...sequence, prompt: 'Write a sentence.' }, {})).toBeUndefined()
})

it('uses only explicit paragraph references, and keeps multi-blank and multiple-choice order tasks intact', () => {
  function render(prompt: string, options: string[]) {
    return renderToStaticMarkup(<PassageContext.Provider value={{ blocks: [
      { type: 'paragraph', text: 'First passage.' }, { type: 'paragraph', text: 'Second passage.' },
    ] }}>
      <QuestionRenderer question={{ id: 'q', prompt, itemType: 'sequence', options }} index={0}
        draftAnswers={{ q: 'B' }} onAnswerChange={vi.fn()} />
    </PassageContext.Provider>)
  }
  const flow = render('根據第 1、2 段', ['Read → Write', 'Write → Read'])
  expect(flow).toContain('First passage.')
  expect(flow).toContain('Second passage.')
  expect(flow.match(/class="choice-flow"/g)).toHaveLength(2)
  const blanks = render('Paragraph 2: ___ and ___', ['Read', 'Write'])
  expect(blanks).not.toContain('choice-gap')
  expect(blanks).not.toContain('First passage.')
  expect(blanks).toContain('Second passage.')
})
