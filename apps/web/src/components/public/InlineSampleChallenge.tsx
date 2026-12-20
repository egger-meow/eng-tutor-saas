import { useRef, useState, type FormEvent } from 'react'
import type { EnrollmentCta } from '../../lib/enrollment'
import { handleInternalLink } from '../../app/use-route'
import { trackFreeTrialClick, trackSampleClick } from '../../lib/analytics'
import './InlineSampleChallenge.css'

export const SAMPLE_CHALLENGE = {
  title: '圖書館的週末活動',
  noticeTag: 'Public Notice · 國中會考閱讀素養題型',
  passage:
    'City Library will host a "Coding & Storytelling" workshop this Saturday. Due to limited seats, only registered students who arrive 10 minutes early can enter the computer lab. Latecomers will not be admitted under any circumstances.',
  evidencePhrase: 'Latecomers will not be admitted',
  question: 'Q: According to the notice, which of the following is true?',
  options: [
    { key: 'A', text: 'Students can attend the workshop without registration.' },
    { key: 'B', text: 'Anyone arriving after the workshop starts cannot enter.' },
    { key: 'C', text: 'The workshop will take place on Sunday afternoon.' },
    { key: 'D', text: 'There are unlimited seats available in the computer lab.' },
  ],
  correctKey: 'B',
  correctFeedback: {
    badge: '答對了，你找到了同義改寫。',
    explanation:
      '會考關鍵破題點：這題考「同義改寫（Paraphrase）」。題目中的「Latecomers will not be admitted（遲到者概不入場）」同義轉換為選項 (B) 的「arriving after the workshop starts cannot enter」。',
  },
  incorrectFeedback: {
    badge: '再看一次最後一句。',
    explanation:
      '公告說活動在週六，必須先報名，名額有限。最後一句說遲到不能入場，正是選項 (B) 的意思。',
  },
  optionExplanations: {
    A: '公告寫到 only registered students，只有先報名的學生才符合資格；最後一句也寫明遲到者不得入場，所以選 B。',
    B: '會考關鍵破題點：這題考「同義改寫（Paraphrase）」。題目中的「Latecomers will not be admitted（遲到者概不入場）」同義轉換為選項 (B) 的「arriving after the workshop starts cannot enter」。',
    C: '公告寫的是 this Saturday（本週六），不是星期天下午。最後一句說遲到者不得入場，所以選 B。',
    D: '公告寫的是 limited seats（名額有限），不是無限座位。最後一句說遲到者不得入場，所以選 B。',
  } as Record<'A' | 'B' | 'C' | 'D', string>,
  memoryNote:
    '在紙屬英文的正式教材裡，孩子若漏看入場限制，下次就可能換成讀車票，練習找出時間與條件限制。這次試做不會寫入學習紀錄。',
}

function renderPassageWithHighlight(passage: string, evidence: string, highlight: boolean) {
  if (!highlight) return passage
  const idx = passage.indexOf(evidence)
  if (idx === -1) return passage
  return (
    <>
      {passage.slice(0, idx)}
      <mark>{evidence}</mark>
      {passage.slice(idx + evidence.length)}
    </>
  )
}

export function InlineSampleChallenge({ cta }: { cta?: EnrollmentCta } = {}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)
  const [emptyHint, setEmptyHint] = useState(false)
  const firstRadioRef = useRef<HTMLInputElement | null>(null)
  const statusRef = useRef<HTMLDivElement | null>(null)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (checked) {
      setSelectedKey(null)
      setChecked(false)
      setEmptyHint(false)
      requestAnimationFrame(() => firstRadioRef.current?.focus())
      return
    }
    if (!selectedKey) {
      setEmptyHint(true)
      firstRadioRef.current?.focus()
      return
    }
    setEmptyHint(false)
    setChecked(true)
    trackSampleClick('inline_challenge')
    requestAnimationFrame(() => {
      statusRef.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' })
    })
  }

  const isCorrect = checked && selectedKey === SAMPLE_CHALLENGE.correctKey
  const feedback = isCorrect ? SAMPLE_CHALLENGE.correctFeedback : SAMPLE_CHALLENGE.incorrectFeedback
  const selectedExplanation =
    selectedKey && selectedKey in SAMPLE_CHALLENGE.optionExplanations
      ? SAMPLE_CHALLENGE.optionExplanations[selectedKey as 'A' | 'B' | 'C' | 'D']
      : feedback.explanation

  return (
    <article className="inline-challenge-card" aria-label="會考閱讀試做題">
      <h3 className="inline-challenge-title">{SAMPLE_CHALLENGE.title}</h3>

      {/* Reading passage */}
      <div className="inline-challenge-reading">
        <span className="inline-challenge-reading-tag">{SAMPLE_CHALLENGE.noticeTag}</span>
        <p className="inline-challenge-passage" lang="en">
          {renderPassageWithHighlight(SAMPLE_CHALLENGE.passage, SAMPLE_CHALLENGE.evidencePhrase, checked)}
        </p>
      </div>

      <form className="inline-challenge-form" onSubmit={handleSubmit} autoComplete="off">
        <fieldset className="inline-challenge-fieldset" disabled={checked}>
          <legend className="inline-challenge-question" lang="en">{SAMPLE_CHALLENGE.question}</legend>

          <div className="inline-challenge-options">
            {SAMPLE_CHALLENGE.options.map((option, idx) => {
              const isSelected = selectedKey === option.key
              const isThisCorrect = option.key === SAMPLE_CHALLENGE.correctKey

              let optionClass = 'inline-challenge-option-label'
              if (checked) {
                if (isSelected) {
                  optionClass += isCorrect ? ' selected-correct' : ' selected-incorrect'
                } else if (isThisCorrect) {
                  optionClass += ' reveal-correct'
                }
              }

              return (
                <label key={option.key} className={optionClass}>
                  <input
                    ref={idx === 0 ? firstRadioRef : undefined}
                    type="radio"
                    name="sample-challenge-answer"
                    value={option.key}
                    checked={isSelected}
                    onChange={() => {
                      setSelectedKey(option.key)
                      setEmptyHint(false)
                    }}
                  />
                  <span className="inline-challenge-option-key">{option.key}</span>
                  <span className="inline-challenge-option-text" lang="en">{option.text}</span>
                </label>
              )
            })}
          </div>
        </fieldset>

        {!checked && (
          <div className="inline-challenge-submit-row">
            <button type="submit" className="button">
              核對答案
            </button>
            {emptyHint && (
              <span className="inline-challenge-empty-hint" role="status">
                請先選一個選項，再核對答案。
              </span>
            )}
          </div>
        )}

        {/* Diagnostic feedback & Memory loop */}
        {checked && (
          <div ref={statusRef} className={`inline-challenge-feedback ${isCorrect ? 'correct' : 'incorrect'}`} role="status">
            <div className="inline-challenge-feedback-badge">{feedback.badge}</div>
            <p className="inline-challenge-feedback-text">{selectedExplanation}</p>

            <div className="inline-challenge-memory-box">
              {SAMPLE_CHALLENGE.memoryNote}
            </div>

            <div className="inline-challenge-actions">
              <a href={cta?.isWaitlist ? cta.href : '/#onboarding'} className="button" onClick={event => { trackFreeTrialClick('inline_challenge'); handleInternalLink(event) }}>
                {cta?.label ?? '免費取得第一週教材'}
              </a>
              <button type="submit" className="button button-secondary">
                再試一次 ↺
              </button>
            </div>
          </div>
        )}
      </form>
    </article>
  )
}
