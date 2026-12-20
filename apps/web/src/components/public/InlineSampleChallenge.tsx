import { useState } from 'react'
import type { EnrollmentCta } from '../../lib/enrollment'
import { handleInternalLink } from '../../app/use-route'
import { trackFreeTrialClick, trackSampleClick } from '../../lib/analytics'
import './InlineSampleChallenge.css'

export const SAMPLE_CHALLENGE = {
  title: '圖書館的週末活動',
  noticeTag: 'Public Notice · 國中會考閱讀素養題型',
  passage:
    'City Library will host a "Coding & Storytelling" workshop this Saturday. Due to limited seats, only registered students who arrive 10 minutes early can enter the computer lab. Latecomers will not be admitted under any circumstances.',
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
  memoryNote:
    '在紙屬英文的正式教材裡，孩子若漏看入場限制，下次就可能換成讀車票，練習找出時間與條件限制。這次試做不會寫入學習紀錄。',
}

export function InlineSampleChallenge({ cta }: { cta?: EnrollmentCta } = {}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const handleSelect = (key: string) => {
    if (selectedKey !== null) return
    setSelectedKey(key)
    trackSampleClick('inline_challenge')
  }

  const handleReset = () => {
    setSelectedKey(null)
  }

  const isAnswered = selectedKey !== null
  const isCorrect = selectedKey === SAMPLE_CHALLENGE.correctKey
  const feedback = isCorrect ? SAMPLE_CHALLENGE.correctFeedback : SAMPLE_CHALLENGE.incorrectFeedback

  return (
    <article className="inline-challenge-card" aria-label="會考閱讀試做題">
      <h3 className="inline-challenge-title">{SAMPLE_CHALLENGE.title}</h3>

      {/* Reading passage */}
      <div className="inline-challenge-reading">
        <span className="inline-challenge-reading-tag">{SAMPLE_CHALLENGE.noticeTag}</span>
        <p className="inline-challenge-passage" lang="en">{SAMPLE_CHALLENGE.passage}</p>
      </div>

      <p className="inline-challenge-question" lang="en">{SAMPLE_CHALLENGE.question}</p>

      {/* 4 Options */}
      <div className="inline-challenge-options" role="group" aria-label="題目選項">
        {SAMPLE_CHALLENGE.options.map((option) => {
          const isSelected = selectedKey === option.key
          const isThisCorrect = option.key === SAMPLE_CHALLENGE.correctKey

          let btnClass = 'inline-challenge-option-btn'
          if (isAnswered) {
            if (isSelected) {
              btnClass += isCorrect ? ' selected-correct' : ' selected-incorrect'
            } else if (isThisCorrect) {
              btnClass += ' reveal-correct'
            }
          }

          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={isSelected}
              disabled={isAnswered}
              className={btnClass}
              onClick={() => handleSelect(option.key)}
            >
              <span className="inline-challenge-option-key">{option.key}</span>
              <span lang="en">{option.text}</span>
            </button>
          )
        })}
      </div>

      {/* Immediate feedback & Memory loop */}
      {isAnswered && (
        <div className={`inline-challenge-feedback ${isCorrect ? 'correct' : 'incorrect'}`} role="status">
          <div className="inline-challenge-feedback-badge">{feedback.badge}</div>
          <p className="inline-challenge-feedback-text">{feedback.explanation}</p>

          <div className="inline-challenge-memory-box">
            {SAMPLE_CHALLENGE.memoryNote}
          </div>

          <div className="inline-challenge-actions">
            <a href={cta?.isWaitlist ? cta.href : '/#onboarding'} className="button" onClick={event => { trackFreeTrialClick('inline_challenge'); handleInternalLink(event) }}>
              {cta?.label ?? '免費取得第一週教材'}
            </a>
            <button type="button" className="button button-secondary" onClick={handleReset}>
              再挑戰一次 ↺
            </button>
          </div>
        </div>
      )}
    </article>
  )
}
