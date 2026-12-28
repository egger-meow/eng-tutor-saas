import { createContext, useRef, useState, type PointerEvent } from 'react'
import type { Question, ReadingSection } from '../../../types/student-material'

export const PassageContext = createContext<ReadingSection | undefined>(undefined)

// Only a one-to-one, explicitly labelled bank can replace free-text response units.
export function letterBoard(q: Question, answers: Record<string, string>) {
  const layout = q.responseLayout
  if (q.options?.length || layout?.type !== 'sequence') return
  const items = layout.items
  if (!items?.length || items.length < 2 || items.length > 26 ||
    new Set(items.map(i => i.responseUnitId)).size !== items.length) return
  const markers = [...q.prompt.matchAll(/(?:^|\s)([A-Z])\.\s+/g)]
  if (markers.length !== items.length) return
  const intro = q.prompt.slice(0, markers[0].index).trim()
  if (!/\b(order|sequence)\b/i.test(intro) || /repeat|more than once|reuse|may use|not used|twice/i.test(intro)) return
  const cards = markers.map((m, i) => ({
    letter: m[1], text: q.prompt.slice(m.index! + m[0].length, markers[i + 1]?.index).trim(),
  }))
  const last = String.fromCharCode(64 + items.length)
  if (!items.every((item, i) => item.responseUnitId && !item.relationToNext && cards[i].text &&
    cards[i].letter === String.fromCharCode(65 + i) &&
    /^Letter A\s*[-–—]\s*[B-Z]$/i.test(item.placeholder?.trim() ?? '') &&
    item.placeholder!.trim().toUpperCase().endsWith(last))) return
  const values = items.map(item => answers[item.responseUnitId!] ?? '')
  const used = values.filter(Boolean)
  if (new Set(used).size !== used.length || used.some(v => !cards.some(c => c.letter === v))) return
  return { intro, items, cards, values }
}

// Only the small letter handles capture touch. Text remains scrollable on narrow screens.
export function useLetterDrag(drop: (letter: string, index: number) => void) {
  const root = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; id: number } | null>(null)
  const [drag, setDrag] = useState<{ x: number; y: number; letter: string; slot?: number }>()
  function reset() { start.current = null; setDrag(undefined) }
  function slotAt(e: PointerEvent) {
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]')
    return target && root.current?.contains(target) ? Number(target.dataset.slot) : undefined
  }
  function handle(letter: string) {
    return {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.dataset.moved = ''
        e.currentTarget.setPointerCapture(e.pointerId)
        start.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        const p = start.current
        if (!p || p.id !== e.pointerId || Math.hypot(p.x - e.clientX, p.y - e.clientY) < 6) return
        e.currentTarget.dataset.moved = 'yes'
        setDrag({ x: e.clientX, y: e.clientY, letter, slot: slotAt(e) })
      },
      onPointerUp(e: PointerEvent<HTMLElement>) {
        if (start.current?.id !== e.pointerId) return
        const slot = e.currentTarget.dataset.moved ? slotAt(e) : undefined
        reset()
        if (slot !== undefined) drop(letter, slot)
      },
      onPointerCancel: reset, onLostPointerCapture: reset,
      onClickCapture(e: React.MouseEvent<HTMLElement>) {
        if (e.detail && e.currentTarget.dataset.moved) e.stopPropagation()
      },
    }
  }
  const ghost = drag && <span aria-hidden className="letter-float" style={{ left: drag.x, top: drag.y }}>{drag.letter}</span>
  return { root, handle, ghost, over: drag?.slot }
}
