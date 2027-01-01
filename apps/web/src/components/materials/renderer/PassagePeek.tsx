import { readingHeadingZh } from '../../../lib/reading-headings'
import { useRef, useState } from 'react'
import type { ReadingSection, VocabularyItem } from '../../../types/student-material'
import { useSpeechSynthesis } from '../../../hooks/use-speech-synthesis'
import { useWordLookup } from '../../../hooks/use-word-lookup'
import { ReadingPassage } from './ReadingRenderer'
import { WordLookupPopover } from './WordLookupPopover'

/** A read-only copy of the passage, without answer fields, chapter IDs or another full-passage TTS session. */
export function PassagePeek({ reading, vocabulary }: { reading: ReadingSection; vocabulary?: VocabularyItem[] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [opened, setOpened] = useState(false)
  const [large, setLarge] = useState(false)
  const speech = useSpeechSynthesis()
  const wordLookup = useWordLookup({
    containerRef: scrollRef,
    vocabulary,
    speech,
  })

  return <>
    <button type="button" aria-haspopup="dialog" onClick={event => {
      // WebKit may leave focus on the page when tapping a button. Give the
      // native dialog an explicit return target before it captures focus.
      event.currentTarget.focus({ preventScroll: true })
      setOpened(true)
      dialog.current?.showModal()
    }}>看原文</button>
    <dialog className="passage-peek" ref={dialog} onClose={() => { setOpened(false); wordLookup.close() }} aria-label="對照閱讀原文" data-large={large}>
      <header>
        <button type="button" aria-pressed={large} onClick={() => setLarge(value => !value)}>
          {large ? '還原字級' : '放大文字'}
        </button>
        <button
          type="button"
          aria-pressed={wordLookup.tapEnabled}
          onClick={wordLookup.toggleTapEnabled}
        >
          點字查義：{wordLookup.tapEnabled ? '開' : '關'}
        </button>
        <button type="button" onClick={() => dialog.current?.close()}>回到原位</button>
      </header>
      <div
        ref={scrollRef}
        className={wordLookup.tapEnabled ? 'passage-scroll reading-lookup-surface is-enabled' : 'passage-scroll reading-lookup-surface'}
        tabIndex={0}
        onClick={wordLookup.onPassageClick}
      >
        <h2>{reading.title ?? '閱讀精選'}</h2>
        {readingHeadingZh(reading.title) && <p className="reading-heading-zh">{readingHeadingZh(reading.title)}</p>}
        {opened && <ReadingPassage reading={reading} vocabulary={vocabulary} onLookup={wordLookup.triggerLookup} />}
      </div>
      {/* Render inside <dialog> so popovers stay in the native modal top layer. */}
      {opened && (
        <WordLookupPopover
          active={wordLookup.active} above={wordLookup.above}
          onSpeak={wordLookup.speakQuery}
          pronunciation={wordLookup.pronunciation}
          onRetry={wordLookup.triggerLookup}
          onClose={wordLookup.close}
        />
      )}
    </dialog>
  </>
}
