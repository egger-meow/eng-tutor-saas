import { useEffect, useId, useRef, useState } from 'react'
import { useAnswerReadOnly } from './AnswerReadOnlyContext'
import type { VocabularyItem } from '../../../types/student-material'
import type { useSpeechSynthesis } from '../../../hooks/use-speech-synthesis'

type SpeechController = ReturnType<typeof useSpeechSynthesis>

export function VocabPeekWord({
  matchedText,
  item,
  speech,
}: {
  matchedText: string
  item: VocabularyItem
  speech: SpeechController
}) {
  const readOnly = useAnswerReadOnly()
  const [open, setOpen] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const popoverId = useId()
  const wrapRef = useRef<HTMLSpanElement>(null)
  const meaning = item.meaningZh ?? item.definition ?? ''
  const showMeaning = Boolean(meaning && (readOnly || revealed))

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    function onClickOutside(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClickOutside)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClickOutside)
    }
  }, [open])

  return (
    <span ref={wrapRef} className="vocab-peek-wrap">
      <button
        type="button"
        className="reading-target-word reading-target-word-btn"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen((prev) => !prev)}
      >
        {matchedText}
      </button>
      {open && (
        <span id={popoverId} role="dialog" aria-label={`${item.word} 發音與提示`} className="vocab-peek-popover">
          <span className="vocab-peek-header">
            <span>
              <strong>{item.word}</strong>
              {item.partOfSpeech ? <span className="vocab-peek-pos"> [{item.partOfSpeech}]</span> : null}
            </span>
            <button
              type="button"
              className="vocab-peek-close"
              aria-label="關閉提示"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </span>
          {item.pronunciationHint ? (() => {
            const ipa = item.pronunciationHint.trim().replace(/^\/+|\/+$/g, '')
            return ipa ? <span className="vocab-peek-ipa">/{ipa}/</span> : null
          })() : null}
          <span className="vocab-peek-actions">
            <button
              type="button"
              className="vocab-peek-speak-btn"
              onClick={() => speech.speak(item.word)}
            >
              🔊 聽發音
            </button>
          </span>
          {/* Preserve context-guessing items by requiring an explicit second click before revealing meaningZh. */}
          {showMeaning ? (
            <span className="word-lookup-meaning">{meaning}</span>
          ) : (
            <span className="vocab-peek-clue">
              先從前後文猜猜意思，讀完再到 Step 3 核心字彙核對中文！
              {meaning ? (
                <button
                  type="button"
                  className="vocab-peek-reveal-btn"
                  onClick={() => setRevealed(true)}
                >
                  仍想看中文提示
                </button>
              ) : null}
            </span>
          )}
        </span>
      )}
    </span>
  )
}
