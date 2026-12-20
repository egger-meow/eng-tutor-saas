import { useEffect, useRef, useState } from 'react'
import { trackSampleClick } from '../../lib/analytics'
import './HeroLivePreviewCard.css'

export const STUDENT_PERSONAS = [
  {
    topic: '籃球', grade: '國一', childName: '小宇', illustration: 'last-shot',
    title: 'The Last Shot',
    before: 'Two seconds left. Leo wanted to shoot, but he saw Mia near the basket. He didn’t ',
    focus: 'hesitate', after: '. He passed her the ball.',
    note: '上週小宇忘了 hesitate（猶豫）。這次，從他最愛的球賽裡猜猜看。',
  },
  {
    topic: '動漫', grade: '國二', childName: '晴晴', illustration: 'last-train',
    title: 'One More Frame',
    before: 'The train doors close. In the window, we see a girl ',
    focus: 'who is waving', after: ' goodbye. Why does the animator hold this shot for three more seconds?',
    note: '晴晴讀長句時容易漏掉主詞。這次，從動畫分鏡找出 who 指的是誰。',
  },
  {
    topic: '海洋', grade: '國三', childName: '翔翔', illustration: 'deep-blue',
    title: 'A Breath of Air',
    before: '', focus: 'Although', after: ' whales spend their lives in water, they must surface to breathe. How do they manage to sleep without missing the next breath?',
    note: '翔翔上次沒看出句意轉折。這次，讀讀 although 前後有哪些反差。',
  },
] as const

export function HeroLivePreviewCard() {
  const [index, setIndex] = useState(0)
  const [speech, setSpeech] = useState<'idle' | 'playing' | 'failed'>('idle')
  const active = useRef<SpeechSynthesisUtterance | null>(null)
  const persona = STUDENT_PERSONAS[index]

  function stopReading() {
    if (!active.current) return
    active.current = null
    window.speechSynthesis.cancel()
  }

  useEffect(() => stopReading, [])

  function readAloud() {
    if (speech === 'playing') {
      stopReading()
      setSpeech('idle')
      return
    }
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setSpeech('failed')
      return
    }
    const voice = new SpeechSynthesisUtterance(persona.before + persona.focus + persona.after)
    active.current = voice
    voice.lang = 'en-US'
    voice.rate = 0.95
    const finish = (failed: boolean) => {
      if (active.current !== voice) return
      active.current = null
      setSpeech(failed ? 'failed' : 'idle')
    }
    voice.onend = () => finish(false)
    voice.onerror = () => finish(true)
    setSpeech('playing')
    window.speechSynthesis.speak(voice)
  }

  return (
    <div className="hero-live-preview">
      <div className="preview-topics" role="group" aria-label="切換教材主題">
        <span>換個主題</span>
        {STUDENT_PERSONAS.map(({ topic }, i) => (
          <button key={topic} type="button" aria-pressed={index === i} onClick={() => {
            if (index === i) return
            stopReading()
            setSpeech('idle')
            setIndex(i)
          }}>{topic}</button>
        ))}
      </div>
      <div className="preview-binding">
        <article className="preview-paper" key={index} aria-label="公開合成教材節選">
          <div className="preview-masthead">
            <span lang="en">PaperBond <i>Weekly</i></span>
            <span>{persona.grade}・{persona.childName}的讀本　/　0{index + 1}</span>
          </div>
          <img className="preview-art" src={`/illustrations/${persona.illustration}.svg`} aria-hidden="true" alt="" width="720" height="300" fetchPriority="high" />
          <div className="preview-heading">
            <h2 lang="en">{persona.title}</h2>
            <button className="preview-audio" type="button" onClick={readAloud} aria-pressed={speech === 'playing'}>
              <svg width="20" height="20" aria-hidden="true" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                {[4, 10, 16, 8, 4].map((size, i) => <path key={i} d={`M${2 + i * 4} ${10 - size / 2}v${size}`} />)}
              </svg>
              {speech === 'playing' ? '停止' : '朗讀'}
            </button>
          </div>
          {speech === 'failed' && <span role="status">此裝置暫時無法朗讀，請確認英文語音設定。</span>}
          <p className="preview-excerpt" lang="en">{persona.before}<mark>{persona.focus}</mark>{persona.after}</p>
          <p className="preview-note"><strong>設計筆記</strong>{persona.note}</p>
        </article>
      </div>
      <div className="preview-caption">
        <span aria-live="polite">合成範例　/　{persona.grade}・{persona.topic}</span>
        <a href="#samples" onClick={() => trackSampleClick('hero_samples_link')}>試讀與作答 ↓</a>
      </div>
    </div>
  )
}
