import { useEffect, useRef, useState } from 'react'
import { useAnswerReadOnly } from './AnswerReadOnlyContext'
import type { ActiveWordLookup } from '../../../hooks/use-word-lookup'
import type { WordLookupEntry } from '../../../lib/word-lookup'

export interface WordLookupPopoverProps {
  active: ActiveWordLookup | null
  onSpeak: (word: string, audioUrl?: string | null) => void
  onClose: () => void
}

function normalizeIpa(raw?: string | null): string | null {
  if (!raw) return null
  const ipa = raw.trim().replace(/^\/+|\/+$/g, '')
  return ipa || null
}

export function WordLookupCardContent({
  active,
  readOnly,
  revealedCore,
  onRevealCore,
  onSpeak,
  onClose,
}: {
  active: ActiveWordLookup
  readOnly: boolean
  revealedCore: boolean
  onRevealCore: () => void
  onSpeak: (word: string, audioUrl?: string | null) => void
  onClose: () => void
}) {
  const core = active.kind === 'core' ? active.item : null
  const entry: WordLookupEntry | undefined = active.kind === 'dictionary' ? active.entry : undefined
  const word = core?.word ?? active.query
  const partOfSpeech = core?.partOfSpeech ?? entry?.partOfSpeech
  const ipa = normalizeIpa(core?.pronunciationHint ?? entry?.ipa)
  const meaning = core?.meaningZh ?? core?.definition ?? ''
  const showLemma = entry?.lemma && entry.lemma.toLowerCase() !== word.toLowerCase()
  const pronunciationLabel = entry?.audioUrl ? '聽發音（真人）' : '聽發音'

  return (
    <>
      <span className="vocab-peek-header">
        <span>
          <strong>{word}</strong>
          {partOfSpeech ? <span className="vocab-peek-pos"> [{partOfSpeech}]</span> : null}
          {ipa ? <span className="vocab-peek-ipa">/{ipa}/</span> : null}
        </span>
        <span className="vocab-peek-actions">
          <button
            type="button"
            aria-label={pronunciationLabel}
            title={pronunciationLabel}
            onClick={() => onSpeak(entry?.headword ?? word, entry?.audioUrl)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 6q6 6 0 12" />
            </svg>
          </button>
          <button type="button" aria-label="關閉查字卡" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </span>
      </span>
      {showLemma && entry?.lemma ? (
        <span className="word-lookup-lemma">原型：{entry.lemma}</span>
      ) : null}
      {core && (
        meaning && (readOnly || revealedCore) ? (
          <span className="word-lookup-meaning">{meaning}</span>
        ) : (
          <span className="vocab-peek-clue">
            本週核心字彙：先從前後文猜猜意思，讀完再到 Step 3 核對。
            {meaning && (
              <button type="button" className="vocab-peek-reveal-btn" onClick={onRevealCore}>
                仍想看中文提示
              </button>
            )}
          </span>
        )
      )}
      {active.kind === 'dictionary' && active.status === 'loading' && (
        <span className="word-lookup-status" role="status">查詢繁中釋義中…</span>
      )}
      {active.kind === 'dictionary' && active.status === 'ready' && entry && (
        <>
          {entry.meaningZh ? (
            <span className="word-lookup-meaning">{entry.meaningZh}</span>
          ) : entry.definitionEn ? (
            <span className="word-lookup-definition">{entry.definitionEn}</span>
          ) : (
            <span className="word-lookup-status">暫無中文釋義，仍可點擊聽發音。</span>
          )}
          {entry.meaningZh && entry.definitionEn ? (
            <span className="word-lookup-definition">{entry.definitionEn}</span>
          ) : null}
        </>
      )}
      {active.kind === 'dictionary' && active.status === 'not-found' && (
        <span className="word-lookup-status">查無此字詞的字典釋義（可能是專有名詞），仍可點擊聽發音。</span>
      )}
      {active.kind === 'dictionary' && active.status === 'error' && (
        <span className="word-lookup-status" role="alert">
          {active.errorMessage ?? '暫時無法查詢中文釋義，仍可點擊聽發音。'}
        </span>
      )}
    </>
  )
}

export function WordLookupPopover({
  active,
  onSpeak,
  onClose,
}: WordLookupPopoverProps) {
  const readOnly = useAnswerReadOnly()
  const [revealedCoreKey, setRevealedCoreKey] = useState<string | null>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const currentCoreKey = active?.kind === 'core' ? active.item.word.toLowerCase() : null

  useEffect(() => {
    if (!active) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    function onMouseDown(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onMouseDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onMouseDown)
    }
  }, [active, onClose])

  if (!active) return null

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={`${active.query} 翻譯與發音`}
      className="vocab-peek-popover"
    >
      <WordLookupCardContent
        active={active}
        readOnly={readOnly}
        revealedCore={Boolean(currentCoreKey && revealedCoreKey === currentCoreKey)}
        onRevealCore={() => setRevealedCoreKey(currentCoreKey)}
        onSpeak={onSpeak}
        onClose={onClose}
      />
    </div>
  )
}
