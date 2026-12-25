import { useEffect, useRef, useState, type RefObject } from 'react'
import { PassagePeek } from './PassagePeek'
import { questionAnswerKeys } from '../../../lib/material-session-plan'
import type { DraftAnswers, StudentLesson } from '../../../types/student-material'

export const CHAPTER_NAV_LABEL = '☰ 目錄'

/** Keeps the long lesson reachable without pinning the full editing toolbar. */
export function ChapterQuickNav({ lesson, toolbarRef, completionRef, onJump, onQuestion, answers, submitted }: {
  answers?: DraftAnswers
  submitted: boolean
  onQuestion: (id: string) => void
  lesson: StudentLesson
  toolbarRef: RefObject<HTMLElement | null>
  completionRef: RefObject<HTMLElement | null>
  onJump: (chapterId: string) => void
}) {
  const menu = useRef<HTMLDialogElement>(null)
  const [current, setCurrent] = useState('')
  const [visible, setVisible] = useState(false)
  const [atCompletion, setAtCompletion] = useState(false)
  useEffect(() => {
    if (!toolbarRef.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(!entry.isIntersecting && entry.boundingClientRect.bottom < 80)
    }, { rootMargin: '-80px 0px 0px 0px' })
    observer.observe(toolbarRef.current)
    return () => observer.disconnect()
  }, [toolbarRef])
  useEffect(() => {
    if (!completionRef.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      setAtCompletion(entry.boundingClientRect.top < window.innerHeight)
    })
    observer.observe(completionRef.current)
    return () => observer.disconnect()
  }, [completionRef])
  const chapters: Array<[string, string, boolean]> = [
    ['opening', '導讀', Boolean(lesson.opening)],
    ['reading', '閱讀', Boolean(lesson.reading)],
    ['vocabulary', '單字', Boolean(lesson.vocabulary?.length)],
    ['instruction', '文法焦點', Boolean(lesson.instruction?.length)],
    ['practice', '課堂練習', Boolean(lesson.practice?.length)],
    ['selfcheck', '自我檢核', Boolean(lesson.selfCheckZh?.length)],
    ['homework', '課後作業', Boolean(lesson.homework?.questions?.length)],
  ]
  if (!visible || atCompletion) return null
  // A partial response counts for submission, but still has fields to revisit here.
  const questions = [
    ...(lesson.practice?.flatMap(stage => stage.questions ?? []) ?? []),
    ...(lesson.homework?.questions ?? []),
  ].filter(question => question.id || question.questionId)
  const pending = questions.filter(question => questionAnswerKeys(question).some(key => !answers?.[key]?.trim()))
  const next = pending[0]?.id || pending[0]?.questionId
  function goToNext() {
    if (!submitted && next) return onQuestion(next)
    completionRef.current?.focus({ preventScroll: true })
    completionRef.current?.scrollIntoView({ block: 'start' })
  }

  return <nav className="paper-quick-nav" aria-label="隨時切換章節">
      <button type="button" aria-label="跳到教材章節" aria-haspopup="dialog" onClick={event => {
        const sections = event.currentTarget.closest('.paper-reader-container')?.querySelectorAll<HTMLElement>('[id^="chapter-"]')
        const section = Array.from(sections ?? []).filter(el => el.getBoundingClientRect().top <= innerHeight * .35).at(-1)
        setCurrent(section?.id.slice(8) ?? '')
        event.currentTarget.focus({ preventScroll: true })
        menu.current?.showModal()
      }}>{CHAPTER_NAV_LABEL}</button>
      <dialog ref={menu} className="reader-sheet chapter-sheet" aria-label="教材目錄"
        onClick={event => { if (event.target === menu.current) menu.current.close() }}>
        <div>
          <header><strong>教材目錄</strong><button type="button" onClick={() => menu.current?.close()}>關閉</button></header>
          {chapters.filter(([, , available]) => available).map(([id, label], index) =>
            <button type="button" key={id} aria-current={current === id ? 'location' : undefined}
              onClick={() => { menu.current?.close(); onJump(id) }}>
              <small>0{index + 1}</small>{label}<span>{current === id ? '目前位置' : '→'}</span>
            </button>)}
        </div>
      </dialog>
      {lesson.reading && <PassagePeek reading={lesson.reading} vocabulary={lesson.vocabulary} />}
      {(submitted || answers) && (
        <button type="button" onClick={goToNext}>
          {!submitted && questions.length > 0 && <span>填完 {questions.length - pending.length}/{questions.length} 題</span>}
          {submitted ? '看結果' : next ? '找未填題' : '到完成區'}
        </button>
      )}
    </nav>
}
