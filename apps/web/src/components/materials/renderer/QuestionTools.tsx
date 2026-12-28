import { useContext, useState } from 'react'
import { type letterBoard, useLetterDrag, PassageContext } from './use-letter-drag'
import type { QuestionRendererProps } from './QuestionRenderer'
import './question-tools.css'

export function ParagraphReference({ prompt }: { prompt: string }) {
  const reading = useContext(PassageContext)
  const paragraphs = reading?.blocks?.filter(b => b.type === 'paragraph') ?? []
  // Use only references the student can already see. Never retrieve a passage from the key.
  const references = [...prompt.matchAll(/(?:第\s*([\d一二三四五六七八九、，,\s]+)\s*段|\bparagraphs?\s+(\d+(?:\s*(?:and|,)\s*\d+)*))/gi)]
  const indices = new Set(references.flatMap(m => (m[1] ?? m[2]).match(/\d+|[一二三四五六七八九]/g) ?? [])
    .map(s => Number(s) || '一二三四五六七八九'.indexOf(s) + 1))
  if (!indices.size || [...indices].some(i => !paragraphs[i - 1])) return null
  return <details className="question-source">
    <summary>對照第 {[...indices].join('、')} 段</summary>
    {[...indices].map(i => <p key={i} lang="en">{paragraphs[i - 1].text}</p>)}
  </details>
}

export function SequenceBoard({ board, write }: {
  board: NonNullable<ReturnType<typeof letterBoard>>
  write: QuestionRendererProps['onAnswerChange']
}) {
  const { cards, items, values } = board
  const [picked, pick] = useState('')
  const [undo, setUndo] = useState<{ before: string[]; after: string[] }>()
  function commit(next: string[], remember = true) {
    const changes = items.filter((_, i) => next[i] !== values[i])
    if (changes.length) {
      setUndo(remember ? { before: values, after: next } : undefined)
      changes.forEach((item, i) => write(item.responseUnitId!, next[items.indexOf(item)], i === changes.length - 1))
    }
    pick('')
  }
  function place(letter: string, index: number) {
    const next = [...values]
    const from = values.indexOf(letter)
    if (from >= 0) next[from] = next[index]
    next[index] = letter
    commit(next)
  }
  const { root, handle, ghost, over } = useLetterDrag(place)
  const toggle = (letter: string) => pick(picked === letter ? '' : letter)
  return <div ref={root} className="sequence-board" onKeyDown={e => { if (e.key === 'Escape') pick('') }}>
    <div className="event-list">
      {cards.map(({ letter, text }) => <button type="button" key={letter} aria-pressed={picked === letter}
        onClick={() => toggle(letter)}>
        <b {...handle(letter)}>{letter}</b><span>{text}</span>
      </button>)}
    </div>
    <div className="letter-bank">
      {cards.map(({ letter, text }) => <button type="button" key={letter} aria-label={letter + ' ' + text}
        className={values.includes(letter) ? 'placed' : ''} aria-pressed={picked === letter}
        {...handle(letter)} onClick={() => toggle(letter)}>{letter}</button>)}
      <button type="button" className="undo" disabled={!undo || undo.after.some((v, i) => values[i] !== v)}
        onClick={() => undo && commit(undo.before, false)}>↶ 復原</button>
    </div>
    <small role="status">{picked ? '已選 ' + picked + '，點位置放入或交換。' : '拖動字母，或點選卡片再點位置。'}</small>
    {items.map((item, i) => {
      const value = values[i]
      const label = item.label || '位置 ' + (i + 1)
      function choose() {
        if (picked) place(picked, i)
        else if (value) pick(value)
        else root.current?.querySelector<HTMLButtonElement>('.letter-bank button')?.focus()
      }
      return <div className={'event-slot' + (over === i ? ' over' : '')} data-filled={!!value} data-slot={i} key={item.responseUnitId}>
        <button type="button" className="destination" onClick={choose}>
          <span className="sequence-step-num">{item.stepNumber ?? i + 1}</span>
          <span><strong>{item.label}</strong>{item.content && <span>{item.content}</span>}</span>
        </button>
        {value ? <>
          <button type="button" className="move" aria-label={label + '，移動 ' + value} {...handle(value)}
            aria-pressed={picked === value} onClick={choose}>{value}</button>
          <button type="button" className="remove" aria-label={'清除 ' + label}
            onClick={() => commit(values.map((v, j) => i === j ? '' : v))}>×</button>
        </> : <button type="button" className="empty" aria-label={'放入 ' + label} onClick={choose}>{picked || '＋'}</button>}
      </div>
    })}
    {ghost}
  </div>
}
