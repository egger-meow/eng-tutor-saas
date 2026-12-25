import { useEffect, useRef, useState } from 'react'
import { useAnswerReadOnly } from './AnswerReadOnlyContext'
import type { ActiveWordLookup } from '../../../hooks/use-word-lookup'
import type { WordLookupEntry } from '../../../lib/word-lookup'

export interface WordLookupPopoverProps {
  active: ActiveWordLookup | null
  selectionCandidate: string | null
  onLookupSelection: (phrase: string) => void
  onSpeak: (word: string, audioUrl?: string | null) => void
  onDismissSelection: () => void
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
  if (active.kind === 'core') {
    const item = active.item
    const ipa = normalizeIpa(item.pronunciationHint)
    const meaning = item.meaningZh ?? item.definition ?? ''
    const showMeaning = Boolean(meaning && (readOnly || revealedCore))

    return (
      <>
        <span className="vocab-peek-header">
          <span>
            <strong>{item.word}</strong>
            {item.partOfSpeech ? <span className="vocab-peek-pos"> [{item.partOfSpeech}]</span> : null}
          </span>
          <button type="button" className="vocab-peek-close" aria-label="關閉查字卡" onClick={onClose}>
            ×
          </button>
        </span>
        {ipa ? <span className="vocab-peek-ipa">/{ipa}/</span> : null}
        <span className="vocab-peek-actions">
          <button type="button" className="vocab-peek-speak-btn" onClick={() => onSpeak(item.word)}>
            🔊 聽發音
          </button>
        </span>
        {showMeaning ? (
          <span className="word-lookup-meaning">{meaning}</span>
        ) : (
          <span className="vocab-peek-clue">
            本週核心字彙：先從前後文猜猜意思，讀完再到 Step 3 核對。
            {meaning ? (
              <button type="button" className="vocab-peek-reveal-btn" onClick={onRevealCore}>
                仍想看中文提示
              </button>
            ) : null}
          </span>
        )}
      </>
    )
  }

  const entry: WordLookupEntry | undefined = active.entry
  const ipa = normalizeIpa(entry?.ipa)
  const showLemma = Boolean(entry?.lemma && entry.lemma.toLowerCase() !== active.query.toLowerCase())

  return (
    <>
      <span className="vocab-peek-header">
        <span>
          <strong>{active.query}</strong>
          {entry?.partOfSpeech ? <span className="vocab-peek-pos"> [{entry.partOfSpeech}]</span> : null}
        </span>
        <button type="button" className="vocab-peek-close" aria-label="關閉查字卡" onClick={onClose}>
          ×
        </button>
      </span>
      {showLemma && entry?.lemma ? (
        <span className="word-lookup-lemma">原型：{entry.lemma}</span>
      ) : null}
      {ipa ? <span className="vocab-peek-ipa">/{ipa}/</span> : null}
      <span className="vocab-peek-actions">
        <button
          type="button"
          className="vocab-peek-speak-btn"
          onClick={() => onSpeak(entry?.headword ?? active.query, entry?.audioUrl)}
        >
          🔊 聽發音{entry?.audioUrl ? '（真人）' : ''}
        </button>
      </span>
      {active.status === 'loading' && (
        <span className="word-lookup-status" role="status">正在查詢中文釋義與音標…</span>
      )}
      {active.status === 'ready' && entry && (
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
      {active.status === 'not-found' && (
        <span className="word-lookup-status">查無此字詞的字典釋義（可能是專有名詞），仍可點擊聽發音。</span>
      )}
      {active.status === 'error' && (
        <span className="word-lookup-status" role="alert">
          {active.errorMessage ?? '暫時無法查詢中文釋義，仍可點擊聽發音。'}
        </span>
      )}
    </>
  )
}

export function WordLookupPopover({
  active,
  selectionCandidate,
  onLookupSelection,
  onSpeak,
  onDismissSelection,
  onClose,
}: WordLookupPopoverProps) {
  const readOnly = useAnswerReadOnly()
  const [revealedCoreKey, setRevealedCoreKey] = useState<string | null>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const currentCoreKey = active?.kind === 'core' ? active.item.word.toLowerCase() : null

  useEffect(() => {
    if (!active) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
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

  if (!active && !selectionCandidate) return null

  return (
    <>
      {selectionCandidate && !active && (
        <div className="word-lookup-selection-bar" role="region" aria-label="查詢選取字詞">
          <button
            type="button"
            className="word-lookup-selection-action"
            onClick={() => onLookupSelection(selectionCandidate)}
          >
            🔍 查「{selectionCandidate}」
          </button>
          <button
            type="button"
            className="vocab-peek-speak-btn"
            aria-label={`朗讀 ${selectionCandidate}`}
            onClick={() => onSpeak(selectionCandidate)}
          >
            🔊 朗讀
          </button>
          <button
            type="button"
            className="vocab-peek-close"
            aria-label="關閉選取列"
            onClick={onDismissSelection}
          >
            ×
          </button>
        </div>
      )}

      {active && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={`${active.query} 翻譯與發音`}
          className="vocab-peek-popover word-lookup-popover"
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
      )}
    </>
  )
}
