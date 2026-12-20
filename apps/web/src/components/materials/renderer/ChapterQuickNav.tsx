import { useEffect, useState, type RefObject } from 'react'
import { PassagePeek } from './PassagePeek'
import { questionAnswerKeys } from '../../../lib/material-session-plan'
import type { DraftAnswers, StudentLesson } from '../../../types/student-material'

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
    ['vocabulary', '單字', Boolean(lesson.vocabulary?.length)],
    ['reading', '閱讀', Boolean(lesson.reading)],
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
      <select aria-label="跳到教材章節" value="" onChange={event => onJump(event.target.value)}>
        <option value="" disabled>章節</option>
        {chapters.filter(([, , available]) => available).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      {lesson.reading && <PassagePeek reading={lesson.reading} vocabulary={lesson.vocabulary} />}
      {(submitted || answers) && (
        <button type="button" onClick={goToNext}>
          {!submitted && questions.length > 0 && <span>填完 {questions.length - pending.length}/{questions.length} 題</span>}
          {submitted ? '看結果' : next ? '找未填題' : '到完成區'}
        </button>
      )}
    </nav>
}
