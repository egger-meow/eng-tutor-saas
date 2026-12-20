import { useRef, useState } from 'react'
import type { ReadingSection, VocabularyItem } from '../../../types/student-material'
import { ReadingPassage } from './ReadingRenderer'

/** A read-only copy of the passage, without answer fields, chapter IDs or another TTS session. */
export function PassagePeek({ reading, vocabulary }: { reading: ReadingSection; vocabulary?: VocabularyItem[] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [opened, setOpened] = useState(false)
  const [large, setLarge] = useState(false)

  return <>
    <button type="button" aria-haspopup="dialog" onClick={event => {
      // WebKit may leave focus on the page when tapping a button. Give the
      // native dialog an explicit return target before it captures focus.
      event.currentTarget.focus({ preventScroll: true })
      setOpened(true)
      dialog.current?.showModal()
    }}>看原文</button>
    <dialog className="passage-peek" ref={dialog} onClose={() => setOpened(false)} aria-label="對照閱讀原文" data-large={large}>
      <header>
        <button type="button" aria-pressed={large} onClick={() => setLarge(value => !value)}>
          {large ? '還原字級' : '放大文字'}
        </button>
        <button type="button" onClick={() => dialog.current?.close()}>回到原位</button>
      </header>
      <div className="passage-scroll" tabIndex={0}>
        <h2>{reading.title ?? '閱讀精選'}</h2>
        {opened && <ReadingPassage reading={reading} vocabulary={vocabulary} />}
      </div>
    </dialog>
  </>
}
