import { AnswerReadOnlyContext } from './AnswerReadOnlyContext'
import { PracticeRenderer } from './PracticeRenderer'
import { HomeworkRenderer } from './HomeworkRenderer'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { Question } from '../../../types/student-material'
import { letterBoard, PassageContext } from './use-letter-drag'
import { QuestionRenderer } from './QuestionRenderer'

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
  function render(prompt: string, options: string[], itemType: Question['itemType'] = 'sequence') {
    return renderToStaticMarkup(<PassageContext.Provider value={{ blocks: [
      { type: 'paragraph', text: 'First passage.' }, { type: 'paragraph', text: 'Second passage.' },
    ] }}>
      <QuestionRenderer question={{ id: 'q', prompt, itemType, options }} index={0}
        draftAnswers={{ q: 'B' }} onAnswerChange={vi.fn()} />
    </PassageContext.Provider>)
  }
  const flow = render('根據第 1、2 段', ['Read → Write', 'Write → Read'])
  expect(flow).toContain('First passage.')
  expect(flow).toContain('Second passage.')
  expect(flow.match(/class="choice-flow"/g)).toHaveLength(2)
  expect(render('Structure?', ['A → B → C', 'B → A → C'], 'main-idea')).toContain('choice-flow')
  expect(render('Form?', ['carry → carries', 'carry → carrys'], 'grammar')).not.toContain('choice-flow')
  const blanks = render('Paragraph 2: ___ and ___', ['Read', 'Write'])
  expect(blanks).not.toContain('choice-gap')
  expect(blanks).not.toContain('First passage.')
  expect(blanks).toContain('Second passage.')
})

it.each(['practice', 'homework'])('keeps %s partial unit counts and locks the restored response on review', section => {
  const props = { draftAnswers: { second: 'A' }, onAnswerChange: vi.fn() }
  const questions = [sequence]
  const render = (locked: boolean) => renderToStaticMarkup(
    <AnswerReadOnlyContext.Provider value={locked}>
      {section === 'practice'
        ? <PracticeRenderer {...props} practice={[{ id: 's', titleZh: '排序', questions }]} />
        : <HomeworkRenderer {...props} homework={{ questions, purposeZh: '複習' }} segmented />}
    </AnswerReadOnlyContext.Provider>,
  )
  const draft = render(false)
  expect(draft).toContain('已填 1 / 2 格')
  expect(draft).toContain('letter-bank')
  const locked = render(true)
  expect(locked).not.toContain('letter-bank')
  expect(locked).not.toContain('unit-actions')
  expect(locked).toMatch(/<textarea[^>]*readOnly[^>]*>A<\/textarea>/i)
})
