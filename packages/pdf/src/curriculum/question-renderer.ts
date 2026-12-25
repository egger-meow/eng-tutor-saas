import type { CurriculumPackage, CurriculumQuestion, ResponseLayout } from '@paper-english/generator'
import { escapeHtml as h } from '../escape-html.js'

const OPTION_PREFIX_REGEX = /^(?:\([A-Da-d]\)|\[[A-Da-d]\]|[A-Da-d][).:])\s*/u
const CLEAN_SHORT_LABEL_REGEX = /^[A-Z]\d{1,2}$/u
const SLUG_NUMBER_REGEX = /^[a-z]+(\d+)[_-]/iu

export function formatDisplayQuestionLabel(rawId: string, globalIndex?: number): string {
  const trimmed = rawId.trim()
  if (CLEAN_SHORT_LABEL_REGEX.test(trimmed)) return trimmed
  if (globalIndex !== undefined) return `Q${globalIndex + 1}`
  const match = SLUG_NUMBER_REGEX.exec(trimmed)
  if (match) return `Q${match[1]}`
  return 'Q'
}

export function buildQuestionDisplayLabelMap(pkg: CurriculumPackage): Map<string, string> {
  const map = new Map<string, string>()
  let idx = 0
  if (Array.isArray(pkg.studentLesson?.practice)) {
    for (const stage of pkg.studentLesson.practice) {
      if (!Array.isArray(stage?.questions)) continue
      for (const q of stage.questions) {
        if (q?.id && !map.has(q.id)) {
          map.set(q.id, formatDisplayQuestionLabel(q.id, idx))
        }
        idx += 1
      }
    }
  }
  if (Array.isArray(pkg.studentLesson?.homework?.questions)) {
    for (const q of pkg.studentLesson.homework.questions) {
      if (q?.id && !map.has(q.id)) {
        map.set(q.id, formatDisplayQuestionLabel(q.id, idx))
      }
      idx += 1
    }
  }
  return map
}

function cleanOptionText(text: string): string {
  if (typeof text !== 'string') return text
  return text.replace(OPTION_PREFIX_REGEX, '').trim()
}

function renderOptions(options: readonly string[]): string {
  const cleaned = options.map(cleanOptionText)
  const isShort = cleaned.every((opt) => opt.length <= 28)
  const containerClass = isShort ? 'options-grid' : 'options-stack'

  const optionItems = cleaned.map((option, index) => {
    const marker = `(${String.fromCharCode(65 + index)})`
    return `<div class="option-item">
  <span class="option-marker">${marker}</span>
  <span class="option-text">${h(option)}</span>
</div>`
  }).join('\n')

  return `<div class="${containerClass}">
  ${optionItems}
</div>`
}

function renderWritingLines(count: number): string {
  if (count <= 0) return ''
  const lines = Array.from({ length: count }, () => '<div class="writing-line"></div>').join('\n')
  return `<div class="writing-lines-container">
  ${lines}
</div>`
}

export type RenderedUnitAnswer = {
  answer: string
  acceptedAnswers?: readonly string[]
  explanationZh?: string
}

export function renderOrganizerTable(
  layout: Extract<ResponseLayout, { type: 'table' | 'organizer' }>,
  unitAnswersMap?: Map<string, RenderedUnitAnswer>,
): string {
  const headerCells = layout.headers.map((hText: string) => `<th>${h(hText)}</th>`).join('')
  let slotNum = 0
  const rowsHtml = layout.rows.map((row) => {
    const labelCell = row.label ? `<td class="organizer-row-label">${h(row.label)}</td>` : ''

    let cells = ''
    if (Array.isArray(row.cells) && row.cells.length > 0) {
      cells = row.cells.map((cell) => {
        if (cell.responseUnitId) {
          slotNum += 1
          const badge = `<span class="unit-badge">[${slotNum}]</span>`
          if (unitAnswersMap && unitAnswersMap.has(cell.responseUnitId)) {
            const ua = unitAnswersMap.get(cell.responseUnitId)!
            const ansText = `<span class="unit-filled-answer"><strong>${h(ua.answer)}</strong></span>`
            const variants = ua.acceptedAnswers && ua.acceptedAnswers.length > 0
              ? `<div class="unit-accepted-variants small muted">也可：${h(ua.acceptedAnswers.join(' / '))}</div>`
              : ''
            const expl = ua.explanationZh
              ? `<div class="unit-explanation small muted">${h(ua.explanationZh)}</div>`
              : ''
            return `<td class="organizer-cell organizer-filled-slot">${badge} ${ansText}${variants}${expl}</td>`
          }
          const placeholder = cell.placeholder ? `<span class="unit-placeholder">${h(cell.placeholder)}</span>` : ''
          return `<td class="organizer-cell organizer-response-slot">${badge} ${placeholder}</td>`
        }
        return `<td class="organizer-cell">${cell.text ? h(cell.text) : ''}</td>`
      }).join('')
    } else {
      const valueCellsCount = row.label ? Math.max(1, layout.headers.length - 1) : layout.headers.length
      cells = Array.from({ length: valueCellsCount }, (_, idx) => {
        const val = row.values && row.values[idx] ? h(row.values[idx]!) : ''
        return `<td class="organizer-cell">${val}</td>`
      }).join('')
    }

    return `<tr>${labelCell}${cells}</tr>`
  }).join('\n')

  return `<div class="response-organizer-container">
  <table class="response-organizer-table">
    <thead>
      <tr>${headerCells}</tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</div>`
}

export function renderSequenceLayout(
  layout: Extract<ResponseLayout, { type: 'sequence' }>,
  unitAnswersMap?: Map<string, RenderedUnitAnswer>,
): string {
  const isHorizontal = layout.layoutDirection === 'horizontal'
  let slotNum = 0
  const itemsHtml = layout.items.map((item, idx) => {
    const stepNumHtml = item.stepNumber !== undefined
      ? `<span class="sequence-step-num">${h(String(item.stepNumber))}</span>`
      : `<span class="sequence-step-num">${idx + 1}</span>`
    const labelHtml = item.label ? `<div class="sequence-label">${h(item.label)}</div>` : ''

    let contentHtml = ''
    if (item.responseUnitId) {
      slotNum += 1
      const badge = `<span class="unit-badge">(${slotNum})</span>`
      if (unitAnswersMap && unitAnswersMap.has(item.responseUnitId)) {
        const ua = unitAnswersMap.get(item.responseUnitId)!
        const ansText = `<span class="sequence-filled-answer"><strong>${h(ua.answer)}</strong></span>`
        const variants = ua.acceptedAnswers && ua.acceptedAnswers.length > 0
          ? `<div class="sequence-accepted-variants small muted">也可：${h(ua.acceptedAnswers.join(' / '))}</div>`
          : ''
        const expl = ua.explanationZh
          ? `<div class="sequence-explanation small muted">${h(ua.explanationZh)}</div>`
          : ''
        contentHtml = `<div class="sequence-filled-slot">${badge} ${ansText}${variants}${expl}</div>`
      } else {
        const placeholder = item.placeholder ? `<span class="unit-placeholder">${h(item.placeholder)}</span>` : ''
        contentHtml = `<div class="sequence-response-slot">${badge} ${placeholder}</div>`
      }
    } else if (item.content) {
      contentHtml = `<div class="sequence-content">${h(item.content)}</div>`
    }

    const relationHtml = item.relationToNext
      ? `<div class="sequence-relation"><span class="relation-badge">${h(item.relationToNext)}</span></div>`
      : (idx < layout.items.length - 1 ? `<div class="sequence-relation"><span class="relation-arrow">${isHorizontal ? '→' : '↓'}</span></div>` : '')

    return `<div class="sequence-node-wrapper">
      <div class="sequence-node">
        <div class="sequence-node-header">${stepNumHtml}${labelHtml}</div>
        ${contentHtml}
      </div>
      ${relationHtml}
    </div>`
  }).join('\n')

  return `<div class="response-sequence-container ${isHorizontal ? 'sequence-horizontal' : 'sequence-vertical'}">
    ${itemsHtml}
  </div>`
}

export function renderQuestionCard(question: CurriculumQuestion, displayLabel?: string): string {
  const label = displayLabel ?? formatDisplayQuestionLabel(question.id)
  const optionsHtml = question.options && question.options.length > 0
    ? renderOptions(question.options)
    : ''

  let responseHtml = ''
  if (question.responseLayout) {
    if (question.responseLayout.type === 'table' || question.responseLayout.type === 'organizer') {
      responseHtml = renderOrganizerTable(question.responseLayout)
    } else if (question.responseLayout.type === 'sequence') {
      responseHtml = renderSequenceLayout(question.responseLayout)
    } else if (question.responseLayout.type === 'lines') {
      responseHtml = renderWritingLines(question.responseLayout.lineCount ?? question.writingLines)
    }
  } else {
    responseHtml = renderWritingLines(question.writingLines)
  }

  return `<article class="question-card">
  <div class="question-header">
    <div class="question-qid">${h(label)}</div>
  </div>
  <p class="question-prompt">${h(question.prompt)}</p>
  ${optionsHtml}
  ${responseHtml}
</article>`
}
