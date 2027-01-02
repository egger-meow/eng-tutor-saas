import { reviewedMeaning } from '../../../../../../supabase/functions/_shared/word-lookup'
import { useEffect, useRef, useState } from 'react'
import { useAnswerReadOnly } from './AnswerReadOnlyContext'
import type { ActiveWordLookup } from '../../../hooks/use-word-lookup'
import type { PronunciationState, WordLookupEntry } from '../../../lib/word-lookup'

export interface WordLookupPopoverProps {
  above?: boolean
  active: ActiveWordLookup | null
  onSpeak: (word: string, audioUrl?: string | null) => void
  onClose: () => void
  pronunciation?: PronunciationState
  onRetry?: (query: string) => void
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
  pronunciation,
  onRetry,
}: {
  active: ActiveWordLookup
  readOnly: boolean
  revealedCore: boolean
  onRevealCore: () => void
  onSpeak: (word: string, audioUrl?: string | null) => void
  onClose: () => void
  pronunciation?: PronunciationState
  onRetry?: (query: string) => void
}) {
  const core = active.kind === 'core' ? active.item : null
  const entry: WordLookupEntry | undefined = active.kind === 'dictionary' ? active.entry : undefined
  const word = core?.word ?? active.query
  const localGloss = !core ? reviewedMeaning(word) : undefined
  const partOfSpeech = core?.partOfSpeech ?? entry?.partOfSpeech
  const ipa = normalizeIpa(core?.pronunciationHint ?? entry?.ipa)
  const meaning = core?.meaningZh ?? core?.definition ?? ''
  const showLemma = entry?.lemma && entry.lemma.toLowerCase() !== word.toLowerCase()
  const pronunciationLabel = '聽發音'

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
            aria-label={pronunciation === 'error' ? '重試發音' : pronunciationLabel}
            aria-busy={pronunciation === 'loading'}
            title={pronunciationLabel}
            onClick={() => onSpeak(word, entry?.headword.toLowerCase() === word.toLowerCase() ? entry?.audioUrl : null)}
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
      {pronunciation && pronunciation !== 'idle' && <span role="status" className="lookup-audio-state">
        {pronunciation === 'loading' ? '發音載入中…' : pronunciation === 'playing' ? '播放中' : '無法播放，請再按一次發音或切換瀏覽器。'}
      </span>}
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
      {localGloss && <span className="word-lookup-meaning">{localGloss}</span>}
      {!localGloss && active.kind === 'dictionary' && active.status === 'loading' && (
        <span className="word-lookup-status" role="status">查詢繁中釋義中…</span>
      )}
      {active.kind === 'dictionary' && active.status === 'ready' && entry && (
        <>
          {localGloss ? null : entry.meaningZh ? (
            <span className="word-lookup-meaning">{entry.meaningZh}</span>
          ) : entry.definitionEn ? (
            <span className="word-lookup-definition">{entry.definitionEn}</span>
          ) : (
            <span className="word-lookup-status">暫無中文釋義，仍可點擊聽發音。</span>
          )}
          {(localGloss || entry.meaningZh) && entry.definitionEn ? (
            <span className="word-lookup-definition">{entry.definitionEn}</span>
          ) : null}
        </>
      )}
      {!localGloss && active.kind === 'dictionary' && active.status === 'not-found' && (
        <span className="word-lookup-status">查無此字詞的字典釋義（可能是專有名詞），仍可點擊聽發音。</span>
      )}
      {!localGloss && active.kind === 'dictionary' && active.status === 'error' && (
        <span className="word-lookup-status" role="alert">
          {onRetry && <button type="button" className="vocab-peek-reveal-btn" onClick={() => onRetry(active.query)}>重新查詢</button>}
          {active.errorMessage ?? '暫時無法查詢中文釋義，仍可點擊聽發音。'}
        </span>
      )}
    </>
  )
}

export function WordLookupPopover({
  above,
  active,
  onSpeak,
  onClose,
  pronunciation,
  onRetry,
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
    function onPointerDown(event: PointerEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [active, onClose])

  if (!active) return null

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={`${active.query} 翻譯與發音`}
      className="vocab-peek-popover"
      data-above={above}
    >
      <WordLookupCardContent
        active={active}
        readOnly={readOnly}
        revealedCore={Boolean(currentCoreKey && revealedCoreKey === currentCoreKey)}
        onRevealCore={() => setRevealedCoreKey(currentCoreKey)}
        pronunciation={pronunciation}
        onRetry={onRetry}
        onSpeak={onSpeak}
        onClose={onClose}
      />
    </div>
  )
}
