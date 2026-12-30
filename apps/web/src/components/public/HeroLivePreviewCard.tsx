import { useState } from 'react'
import { trackSampleClick } from '../../lib/analytics'
import { Listen } from '../materials/renderer/SpeechControls'
import { useSpeechSynthesis } from '../../hooks/use-speech-synthesis'
import './HeroLivePreviewCard.css'

import { STUDENT_PERSONAS } from '../../content/story-personas'
export { STUDENT_PERSONAS }

export function HeroLivePreviewCard() {
  // Show a different learner after the basketball walkthrough.
  const [index, setIndex] = useState(() => Math.max(0, STUDENT_PERSONAS.findIndex(item => item.illustration === 'deep-blue')))
  const [view, setView] = useState<'student' | 'parent'>('student')
  const speech = useSpeechSynthesis()
  const persona = STUDENT_PERSONAS[index]

  function handleViewChange(nextView: 'student' | 'parent') {
    if (view === nextView) return
    if (nextView === 'parent') {
      if (speech.isSpeaking) speech.stop()
    }
    setView(nextView)
  }

  return (
    <div className="hero-live-preview">
      <div className="preview-controls-bar">
        <div className="preview-topics" role="group" aria-label="切換教材主題">
          <span>換個主題</span>
          {STUDENT_PERSONAS.map(({ topic }, i) => (
            <button key={topic} type="button" aria-pressed={index === i} onClick={() => {
              if (index === i) return
              if (speech.isSpeaking) speech.stop()
              setIndex(i)
            }}>{topic}</button>
          ))}
        </div>
        <div className="preview-views" role="tablist" aria-label="切換範例視角">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'student'}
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
            aria-controls="hero-preview-parent"
            id="hero-tab-parent"
            onClick={() => handleViewChange('parent')}
          >
            家長視角
          </button>
        </div>
      </div>
      <div className="preview-binding">
        <article
          className="preview-paper"
          id="hero-preview-student"
          role="tabpanel"
          aria-labelledby="hero-tab-student"
          aria-label="公開合成教材節選"
          aria-hidden={view !== 'student'}
          inert={view !== 'student' ? true : undefined}
          key={`student-${index}`}
        >
          <div className="preview-masthead">
            <span lang="en">PaperBond <i>Weekly</i></span>
            <span>{persona.grade}・{persona.childName}的讀本　/　0{index + 1}</span>
          </div>
          <img className="preview-art" src={`/illustrations/${persona.illustration}.svg`} aria-hidden="true" alt="" width="720" height="300" fetchPriority="high" />
          <div className="preview-heading">
            <h2 lang="en">{persona.title}</h2>
            <Listen speech={speech} text={persona.before + persona.focus + persona.after} label="朗讀" preview />
          </div>
          {(!speech.isSupported || speech.error) && <span role="status">此裝置暫時無法朗讀，請確認英文語音設定。</span>}
          <p className="preview-excerpt" lang="en">{persona.before}<mark>{persona.focus}</mark>{persona.after}</p>
          <details className="preview-hint">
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
          key={`parent-${index}`}
        >
          <div className="preview-masthead">
            <span>家長視角</span>
            <span>合成範例 0{index + 1}</span>
          </div>
          <p className="preview-parent-kicker">{persona.grade}・{persona.childName} · {persona.topic}</p>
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
        <span aria-live="polite">合成範例・{persona.grade}・{persona.topic}・{view === 'student' ? '學生教材' : '家長視角'}</span>
      </div>
    </div>
  )
}
