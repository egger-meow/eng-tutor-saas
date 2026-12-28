import { questionAnswerKeys } from '../../../lib/material-session-plan'
import { ParagraphReference, SequenceBoard } from './QuestionTools'
import { letterBoard, useLetterDrag } from './use-letter-drag'
import type { Question } from '../../../types/student-material'
import { ProjectedContent } from './ProjectedContent'
import { useAnswerReadOnly } from './AnswerReadOnlyContext'
import { useContext, useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from 'react'
import { FlaggedQuestionsContext, ResultFilterContext, SubmissionResultsContext } from './SubmissionResultsContext'
import { QuestionExplanationCard } from './QuestionExplanationCard'

function AutoResizeTextarea({ value, onChange, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    function resize(field: HTMLTextAreaElement) {
      field.style.height = 'auto'
      field.style.height = (field.scrollHeight + field.offsetHeight - field.clientHeight) + 'px'
    }
    resize(el)
    if (typeof ResizeObserver === 'undefined') return
    let width = el.clientWidth
    const observer = new ResizeObserver(() => {
      if (width === el.clientWidth) return
      width = el.clientWidth
      resize(el)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [value])
  return (
    <textarea
      ref={ref}
      value={value}
      onChange={onChange}
      {...rest}
    />
  )
}

export interface QuestionRendererProps {
  question: Question
  wordBank?: string[]
  index: number
  draftAnswers: Record<string, string>
  onAnswerChange: (key: string, value: string, immediate?: boolean) => void
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

function formatReferenceAnswerText(raw: string): string {
  return raw.replace(/^Answers vary\.\s*Example:\s*/i, '答案不唯一 · 範例：')
}

function splitReferenceItems(raw: string): string[] {
  const localized = formatReferenceAnswerText(raw)
  const parts = localized
    .split(/\s*;\s*/g)
    .map((part) => part.trim())
    .filter(Boolean)
  return parts.length > 1 ? parts : [localized]
}

function collectStudentAnswerText(
  question: Question,
  qId: string,
  draftAnswers: Record<string, string>,
): string {
  const direct = draftAnswers[qId]?.trim()
  if (direct) return direct
  const layout = question.responseLayout
  if (!layout) return ''
  const parts: string[] = []
  if (layout.type === 'table' || layout.type === 'organizer') {
    for (const row of layout.rows ?? []) {
      for (const cell of row.cells ?? []) {
        if (cell.responseUnitId) {
          const val = draftAnswers[cell.responseUnitId]?.trim()
          if (val) parts.push(val)
        }
      }
    }
  } else if (layout.type === 'sequence') {
    for (const item of layout.items ?? []) {
      if (item.responseUnitId) {
        const val = draftAnswers[item.responseUnitId]?.trim()
        if (val) parts.push(val)
      }
    }
  }
  return parts.join(' / ')
}

function promptPhrases(prompt: string) {
  // Keep short quoted phrases and sentence starters together, including bilingual hints.
  return Array.from(prompt.matchAll(/(?:^|["'“‘「]|用\s*|(?:^|[\s(])(?:use|with)\s+)([a-z]+(?:['’][a-z]+)?(?: +[a-z]+(?:['’][a-z]+)?){1,5})(?=\.{3}|…|["'”’」])/gi),
    match => match[1]).slice(0, 3)
}

export function QuestionRenderer({
  question,
  wordBank,
  index,
  draftAnswers,
  onAnswerChange,
}: QuestionRendererProps) {
  const readOnly = useAnswerReadOnly()
  const qId = question.id || question.questionId || `q-${index}`
  const result = useContext(SubmissionResultsContext).find(item => item.question_id === qId)
  const flaggedIds = useContext(FlaggedQuestionsContext)
  const activeFilter = useContext(ResultFilterContext)
  const isFlagged = flaggedIds.includes(qId)
  const isHiddenByFilter = Boolean(result && activeFilter !== 'all' && result.status !== activeFilter)
  const selectedAnswer = draftAnswers[qId] ?? ''
  const [lastTap, setLastTap] = useState<{ id: string; before: string; after: string }>()
  function typeAnswer(value: string) {
    setLastTap(undefined)
    onAnswerChange(qId, value)
  }
  function addWord(word: string) {
    const after = selectedAnswer.trimEnd() + (selectedAnswer.trim() && word !== '.' ? ' ' : '') + word
    setLastTap({ id: qId, before: selectedAnswer, after })
    onAnswerChange(qId, after, true)
  }

  const hasOptions = Array.isArray(question.options) && question.options.length > 0
  const hasReferenceAnswer = Boolean(result?.correct_answer && (!hasOptions || !question.options?.some((option, i) => result.correct_answer === option || result.correct_answer === OPTION_LETTERS[i])))
  const isOpenComparison = Boolean(hasReferenceAnswer && !hasOptions && result)
  const studentWrittenSummary = isOpenComparison ? collectStudentAnswerText(question, qId, draftAnswers) : ''
  const referenceItems = hasReferenceAnswer && result?.correct_answer ? splitReferenceItems(result.correct_answer) : []
  // Use only learner-visible words. Never derive hints from the key or results.
  const tokens = wordBank && !readOnly && !hasOptions
    ? [...new Set([
        ...promptPhrases(question.prompt),
        ...(question.prompt.match(/[A-Za-z]+(?:['’][a-z]+)?/g) ?? []).slice(-10),
        ...wordBank.filter(Boolean).slice(0, 10), 'I', 'The', 'is', 'can', 'and', 'because', 'it', 'was', 'to', '.',
      ])]
    : []
  const layout = question.responseLayout
  const [manual, setManual] = useState(false)
  const eligible = readOnly ? undefined : letterBoard(question, draftAnswers)
  const board = manual ? undefined : eligible
  const keys = questionAnswerKeys(question)
  const missing = keys.findIndex(key => !draftAnswers[key]?.trim())
  const filled = keys.filter(key => draftAnswers[key]?.trim()).length
  const flows = question.itemType === 'sequence' && question.options?.every(option => {
    const steps = option.split('→')
    return steps.length >= 2 && steps.length <= 5 && steps.every(step => step.trim())
  })
  const gap = hasOptions && !layout && question.options!.length <= OPTION_LETTERS.length &&
    question.options!.every(option => option.length <= 55) && question.prompt.match(/_{3,}/g)?.length === 1
    ? question.prompt.split(/(_{3,})/) : null
  const fill = question.options?.find((option, i) => selectedAnswer === OPTION_LETTERS[i] || selectedAnswer === option)
  const drag = useLetterDrag(letter => { if (!readOnly && gap) onAnswerChange(qId, letter, true) })
  const needsLegacyResponse = !hasOptions && layout && (
    ((layout.type === 'table' || layout.type === 'organizer') && !layout.rows?.some(row => row.cells?.some(cell => cell.responseUnitId)))
    || (layout.type === 'sequence' && !layout.items?.some(item => item.responseUnitId))
  )

  return (
    <div
      className={`question-card ${hasReferenceAnswer ? 'question-card-reviewed' : ''} ${isFlagged ? 'question-card-flagged' : ''}`}
      data-layout={hasOptions ? "choice" : layout?.type ?? "writing"}
      ref={drag.root}
      id={`q-card-${qId}`}
      hidden={isHiddenByFilter}
    >
      <div className="question-heading">
        <span className="question-number">Q{index + 1}.</span>
        <p id={`prompt-${qId}`} className="question-prompt">{gap ? <>
          {gap[0]}<span className="choice-gap" data-slot={0} data-over={drag.over === 0}>{fill || gap[1]}</span>{gap[2]}
        </> : board?.intro ?? question.prompt}</p>
        {result && <span className={`paper-result-status paper-result-status--${result.status}`}>
          {{ correct: '答對', incorrect: '答錯', unanswered: '未作答', open_review: '寫作題 · 對照參考答案' }[result.status]}
        </span>}
        {isFlagged && (
          <span className="paper-result-flagged-tag">建議一起看（作答偏簡短或重複）</span>
        )}
      </div>

      <ParagraphReference prompt={question.prompt} />
      {gap && !readOnly && <div className="gap-actions">
        <small role="status">{fill ? '已填入 ' + fill + '，可改選。' : '點選答案，或拖字母到空格。'}</small>
        {fill && <button type="button" onClick={() => onAnswerChange(qId, '', true)}>清除</button>}
      </div>}
      {drag.ghost}
      {tokens.length > 0 && (!layout || layout.type === 'lines') && (
        <details className="review-words">
          <summary>想不起來？點詞拼句</summary>
          <div>
            {tokens.map(word => (
              <button type="button" className="button button-secondary button-sm" key={word}
                onClick={() => addWord(word)}>
                {word}
              </button>
            ))}
          </div>
          {lastTap?.id === qId && lastTap.after === selectedAnswer && (
            <button type="button" className="button button-secondary button-sm" onClick={() => {
              setLastTap(undefined)
              onAnswerChange(qId, lastTap.before, true)
            }}>復原上一步</button>
          )}
          <small>點一下就加到句尾，也可以在下面自己改。</small>
        </details>
      )}
      <div className="question-response">
      {hasReferenceAnswer && <p className="paper-response-label">你的作答</p>}
      {/* 1. Multiple Choice Questions */}
      {hasOptions && (
        <div className="options-grid" role="group" aria-label={question.prompt}>
          {question.options!.map((opt, optIdx) => {
            const letter = OPTION_LETTERS[optIdx] ?? String(optIdx + 1)
            // Support matching either the letter 'A' or the full text
            const isSelected = selectedAnswer === letter || selectedAnswer === opt
            const isCorrect = result?.correct_answer === letter || result?.correct_answer === opt

            return (
              <div
                key={optIdx}
                className={`option-card ${isSelected ? 'selected' : ''} ${isCorrect ? 'option-correct' : ''} ${result?.status === 'incorrect' && isSelected ? 'option-incorrect' : ''}`}
                role="button"
                tabIndex={readOnly ? -1 : 0}
                aria-disabled={readOnly}
                aria-pressed={isSelected}
                onClick={() => { if (!readOnly) onAnswerChange(qId, letter, true) }}
                onKeyDown={(e) => {
                  if (!readOnly && (e.key === ' ' || e.key === 'Enter')) {
                    e.preventDefault()
                    onAnswerChange(qId, letter, true)
                  }
                }}
              >
                <div className="option-badge" {...(gap && !readOnly ? drag.handle(letter) : {})}>{letter}</div>
                <div className="option-text">
                  {flows ? <ol className="choice-flow">{opt.split('→').map((step, n) =>
                    <li key={n}>{step.trim()}</li>)}</ol> : opt}
                  {result?.status === 'incorrect' && isSelected && <span className="option-result-label option-result-label--wrong">你選的</span>}
                  {isCorrect && <span className="option-result-label">✓ 正解</span>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* 2. Structured Layouts (Table / Organizer / Sequence / Lines) */}
      {board && <SequenceBoard board={board} write={onAnswerChange} />}
      {!board && !hasOptions && layout && (
        <div>
          {/* Table or Organizer */}
          {(layout.type === 'table' || layout.type === 'organizer') && (
            <div className="response-table-wrapper">
              <table className="response-grid-table">
                {layout.headers && (
                  <thead>
                    <tr>
                      {layout.headers.map((h: string, hIdx: number) => (
                        <th key={hIdx} scope="col">{h}</th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody>
                  {layout.rows?.map((row, rIdx: number) => (
                    <tr key={rIdx}>
                      {row.label && <th scope="row" data-column={layout.headers?.[0]}>{row.label}</th>}
                      {row.values?.map((v: string, vIdx: number) => (
                        <td key={vIdx} data-column={layout.headers?.[vIdx + (row.label ? 1 : 0)]}>{v}</td>
                      ))}
                      {row.cells?.map((cell, cIdx: number) => {
                        const cellKey = cell.responseUnitId ?? `${qId}-cell-${rIdx}-${cIdx}`
                        return (
                          <td key={cIdx} data-column={layout.headers?.[cIdx + (row.label ? 1 : 0)]}>
                            {cell.responseUnitId ? (
                              readOnly && result ? <p className="response-grid-answer">{draftAnswers[cellKey]?.trim() || '未作答'}</p> : <AutoResizeTextarea
                                rows={2}
                                aria-label={`${question.prompt} · ${row.label ?? `第 ${rIdx + 1} 列`} · ${layout.headers?.[cIdx + (row.label ? 1 : 0)] ?? `欄 ${cIdx + 1}`}`}
                                readOnly={readOnly}
                                className="response-grid-input"
                                placeholder={cell.placeholder ?? '填寫作答…'}
                                value={draftAnswers[cellKey] ?? ''}
                                onChange={(e) => onAnswerChange(cellKey, e.target.value)}
                              />
                            ) : (
                              <span>{cell.text ?? ''}</span>
                            )}
                          </td>
                        )
                      })}
                      {Array.from({ length: Math.max(0, (layout.headers?.length ?? 0) - (row.label ? 1 : 0) - (row.values?.length ?? 0) - (row.cells?.length ?? 0)) }, (_, offset) => {
                        const column = (row.label ? 1 : 0) + (row.values?.length ?? 0) + (row.cells?.length ?? 0) + offset
                        return <td key={`blank-${column}`} data-column={layout.headers?.[column]}><span className="response-empty-cell">寫在下方作答區</span></td>
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Sequence */}
          {layout.type === 'sequence' && (
            <div className="sequence-container">
              {layout.items?.map((item, sIdx: number) => {
                const itemKey = item.responseUnitId ?? `${qId}-seq-${sIdx}`
                return (
                  <div key={sIdx} className="sequence-item-card">
                    <span className="sequence-step-num">{item.stepNumber ?? sIdx + 1}</span>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      {item.label && <strong>{item.label}</strong>}
                      {item.content && <span style={{ color: 'var(--color-text)' }}>{item.content}</span>}
                      {item.responseUnitId && (
                        readOnly && result ? (
                          <p className="response-grid-answer">{draftAnswers[itemKey]?.trim() || '未作答'}</p>
                        ) : (
                          <AutoResizeTextarea
                            rows={2}
                            aria-label={`${question.prompt} · ${item.label ?? `步驟 ${sIdx + 1}`}`}
                            readOnly={readOnly}
                            className="response-grid-input"
                            placeholder={item.placeholder ?? '請輸入該步驟的作答…'}
                            value={draftAnswers[itemKey] ?? ''}
                            onChange={(e) => onAnswerChange(itemKey, e.target.value)}
                          />
                        )
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {!['table', 'organizer', 'sequence', 'lines'].includes(layout.type) && <ProjectedContent value={layout} />}
          {/* Lines */}
          {layout.type === 'lines' && (
            <AutoResizeTextarea
              aria-labelledby={`prompt-${qId}`}
              readOnly={readOnly}
              className="ruled-textarea"
              placeholder="在此輸入你的答案…"
              value={selectedAnswer}
              onChange={(e) => typeAnswer(e.target.value)}
              rows={layout.lineCount ?? 2}
            />
          )}
        </div>
      )}

      {/* 3. Written Response Default / Fallback */}
      {needsLegacyResponse && <p className="muted">參照上方表格或步驟，在下方依序寫下各部分的答案。</p>}
      {!hasOptions && (!layout || needsLegacyResponse || !['table', 'organizer', 'sequence', 'lines'].includes(layout.type)) && (
        <AutoResizeTextarea
          aria-labelledby={`prompt-${qId}`}
          readOnly={readOnly}
          className="ruled-textarea"
          placeholder="在此輸入你的答案…"
          value={selectedAnswer}
          onChange={(e) => typeAnswer(e.target.value)}
          rows={question.writingLines && question.writingLines > 0 ? question.writingLines : 2}
        />
      )}
      </div>
      {!readOnly && keys.length > 1 && <div className="unit-actions">
        <span role="status">
          <i aria-hidden="true">{keys.map(key => <b key={key} data-filled={!!draftAnswers[key]?.trim()} />)}</i>
          已填 {filled} / {keys.length} 格
        </span>
        {!board && missing >= 0 && <button type="button" onClick={() =>
          drag.root.current?.querySelectorAll('textarea')[missing]?.focus()}>找未填格</button>}
        {eligible && <button type="button" onClick={() => setManual(!manual)}>{manual ? '用字母卡' : '改用輸入'}</button>}
      </div>}
      {!readOnly && hasOptions && selectedAnswer && !gap && <div className="unit-actions">
        <button type="button" onClick={() => onAnswerChange(qId, '', true)}>取消選取</button>
      </div>}
      {hasReferenceAnswer && isOpenComparison ? (
        <div className="paper-comparison-grid">
          <div className="paper-comparison-col paper-comparison-student">
            <span className="paper-result-answer-label">你的作答</span>
            <p className="paper-comparison-text">{studentWrittenSummary || '未作答'}</p>
          </div>
          <div className="paper-comparison-col paper-comparison-reference">
            <span className="paper-result-answer-label">參考寫法</span>
            {referenceItems.length > 1 ? (
              <ul className="paper-reference-list">
                {referenceItems.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="paper-comparison-text">{referenceItems[0]}</p>
            )}
          </div>
        </div>
      ) : hasReferenceAnswer ? (
        <div className="paper-result-answer">
          <span className="paper-result-answer-label">{result?.status === 'open_review' ? '參考寫法' : '正解'}</span>
          {referenceItems.length > 1 ? (
            <ul className="paper-reference-list">
              {referenceItems.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            <p>{referenceItems[0]}</p>
          )}
        </div>
      ) : null}
      {result && <QuestionExplanationCard result={result} />}
    </div>
  )
}
