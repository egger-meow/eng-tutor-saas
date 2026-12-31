import { useEffect, useRef, useState, type ReactNode } from 'react'
import { trackSampleClick } from '../../lib/analytics'
import { Listen } from '../materials/renderer/SpeechControls'
import { useSpeechSynthesis } from '../../hooks/use-speech-synthesis'
import './HeroLivePreviewCard.css'

import { STUDENT_PERSONAS } from '../../content/story-personas'
import shot from '../../illustrations/last-shot.svg?raw'
import train from '../../illustrations/last-train.svg?raw'
import ocean from '../../illustrations/deep-blue.svg?raw'
export { STUDENT_PERSONAS }

// Keep the bundled artwork mounted so a tap only toggles scene visibility.
const scenes = { 'last-shot': shot, 'last-train': train, 'deep-blue': ocean }
const artwork = STUDENT_PERSONAS.map(({ illustration }) => (
  <div key={illustration} dangerouslySetInnerHTML={{ __html: scenes[illustration] }} />
))

export function HeroLivePreviewCard({ children }: { children?: ReactNode }) {
  const [index, setIndex] = useState(0)
  const art = useRef<HTMLDivElement>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const [view, setView] = useState<'student' | 'parent'>('student')
  const speech = useSpeechSynthesis()
  const persona = STUDENT_PERSONAS[index]

  useEffect(() => {
    const node = art.current
    if (!node) return
    if (!('IntersectionObserver' in window)) {
      node.toggleAttribute('data-playing', true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      node.toggleAttribute('data-playing', entry.isIntersecting)
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      node.removeAttribute('data-playing')
    }
  }, [])

  function selectTopic(next: number) {
    if (next === index) {
      if (view === 'parent') return
      for (const animation of art.current?.getAnimations({ subtree: true }) ?? []) {
        animation.currentTime = 0
        animation.play()
      }
      return
    }
    if (speech.isSpeaking) speech.stop()
    setIndex(next)
  }

  function handleViewChange(nextView: 'student' | 'parent') {
    if (view === nextView) return
    if (nextView === 'parent') {
      if (speech.isSpeaking) speech.stop()
    }
    setView(nextView)
  }

  return (
    <>
      <div className="edition-intro">
        <p className="overline">從上下文找線索 · 公開合成範例</p>
        <h2 id="edition-title">一個學習重點，<br />三種呈現方式。</h2>
        <div className="preview-topics" role="group" aria-label="切換教材主題">
          {STUDENT_PERSONAS.map(({ topic }, i) => (
            <button key={topic} type="button" aria-pressed={index === i} onClick={() => selectTopic(i)}>
              {topic}
            </button>
          ))}
        </div>
      </div>
      <div className="hero-live-preview">
        <div className="preview-controls-bar">
          <div className="preview-views" role="tablist" aria-label="切換範例視角"
            onKeyDown={e => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
              e.preventDefault()
              const next = e.key === 'Home' ? 'student' : e.key === 'End' ? 'parent' : view === 'student' ? 'parent' : 'student'
              handleViewChange(next)
              document.getElementById('hero-tab-' + next)?.focus()
            }}>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'student'}
              tabIndex={view === 'student' ? 0 : -1}
              aria-controls="hero-preview-student"
              id="hero-tab-student"
              onClick={() => handleViewChange('student')}
            >
              學生教材
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'parent'}
              tabIndex={view === 'parent' ? 0 : -1}
              aria-controls="hero-preview-parent"
              id="hero-tab-parent"
              onClick={() => handleViewChange('parent')}
            >
              家長視角
            </button>
          </div>
          <span className="preview-skill">{persona.skill}</span>
        </div>
        <div className="preview-binding"
          onTouchStart={e => {
            const touch = e.touches[0]
            touchStart.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null
          }}
          onTouchCancel={() => { touchStart.current = null }}
          onTouchEnd={e => {
            const start = touchStart.current
            touchStart.current = null
            if (!start || e.changedTouches.length !== 1) return
            const dx = e.changedTouches[0].clientX - start.x
            const dy = e.changedTouches[0].clientY - start.y
            if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.5)) {
              selectTopic((index + (dx < 0 ? 1 : -1) + STUDENT_PERSONAS.length) % STUDENT_PERSONAS.length)
            }
          }}>
          <article
            className="preview-paper"
            id="hero-preview-student"
            role="tabpanel"
            aria-labelledby="hero-tab-student"
            aria-label="公開合成教材節選"
            aria-hidden={view !== 'student'}
            inert={view !== 'student' ? true : undefined}
          >
            <div className="preview-masthead">
              <span lang="en">PaperBond <i>Weekly</i></span>
              <span>{persona.childName}的讀本　/　0{index + 1}</span>
            </div>
            <div className="preview-art" ref={art} aria-hidden="true">
              {artwork.map((scene, i) => (
                <div key={STUDENT_PERSONAS[i].illustration} hidden={i !== index || view !== 'student'}>{scene}</div>
              ))}
            </div>
            <div className="preview-heading">
              <h2 lang="en">{persona.title}</h2>
              <Listen speech={speech} text={persona.before + persona.focus + persona.after} label="朗讀" preview />
            </div>
            {(!speech.isSupported || speech.error) && <span role="status">此裝置暫時無法朗讀，請確認英文語音設定。</span>}
            <p className="preview-excerpt" lang="en">{persona.before}<mark>{persona.focus}</mark>{persona.after}</p>
            <details className="preview-hint" key={persona.topic}>
              <summary>{persona.hintTrigger}</summary>
              <p>{persona.hintBody}</p>
            </details>
            <p className="preview-note"><strong>設計筆記</strong>{persona.note}</p>
          </article>

          <article
            className="preview-paper preview-paper-parent"
            id="hero-preview-parent"
            role="tabpanel"
            aria-labelledby="hero-tab-parent"
            aria-label="家長視角合成說明"
            aria-hidden={view !== 'parent'}
            inert={view !== 'parent' ? true : undefined}
          >
            <div className="preview-masthead">
              <span>家長視角</span>
              <span>合成範例 0{index + 1}</span>
            </div>
            <p className="preview-parent-kicker">{persona.childName} · {persona.topic}</p>
            <h2 className="preview-parent-headline">{persona.parentView.headline}</h2>
            <p className="preview-parent-target">
              本週練習重點：<mark lang="en">{persona.focus}</mark>
            </p>
            <p className="preview-parent-body">{persona.parentView.observation}</p>
            <p className="preview-note"><strong>下週觀察</strong>{persona.parentView.nextFocus}</p>
          </article>
        </div>
        <div className="preview-caption">
          <a href={`/sample?story=${persona.illustration}`} onClick={() => trackSampleClick('hero_samples_link')}>試做這份教材 →</a>
          <span aria-live="polite">合成範例・{persona.topic}・{view === 'student' ? '學生教材' : '家長視角'}</span>
        </div>
      </div>
      {children}
    </>
  )
}
