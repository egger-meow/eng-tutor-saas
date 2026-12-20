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
    hintTrigger: 'hesitate 是什麼意思？打開閱讀提示',
    hintBody: '先看前後兩句：剩下兩秒想投籃，看到隊友在籃下「沒有猶豫」就傳球了。',
    parentView: {
      headline: '把上週忘記的單字，放進他真的想讀的球賽段落',
      observation: '上週小宇在單字練習忘了 hesitate，這份合成範例改用最後兩秒的傳球情境，讓他從上下文先猜出「猶豫」的意思。',
      nextFocus: '下週延續動詞搭配練習，觀察他在沒有提示時是否能主動辨識語意。',
    },
  },
  {
    topic: '動漫', grade: '國二', childName: '晴晴', illustration: 'last-train',
    title: 'One More Frame',
    before: 'The train doors close. In the window, we see a girl ',
    focus: 'who is waving', after: ' goodbye. Why does the animator hold this shot for three more seconds?',
    note: '晴晴讀長句時容易漏掉主詞。這次，從動畫分鏡找出 who 指的是誰。',
    hintTrigger: '誰在揮手？打開閱讀提示',
    hintBody: '從 who 往前找，它指的是前面的 a girl。把這兩處連起來，就知道道別的人是誰。',
    parentView: {
      headline: '拆解關係代名詞長句，讓孩子先找到動作的主角',
      observation: '晴晴讀長句時容易漏掉主詞。這份合成範例把 who is waving 接在 a girl 後面，練習用分鏡畫面定位關係子句。',
      nextFocus: '下週會換成不同情境的修飾子句，確認她能自行抓出句子主幹。',
    },
  },
  {
    topic: '海洋', grade: '國三', childName: '翔翔', illustration: 'deep-blue',
    title: 'A Breath of Air',
    before: '', focus: 'Although', after: ' whales spend their lives in water, they must surface to breathe. How do they manage to sleep without missing the next breath?',
    note: '翔翔上次沒看出句意轉折。這次，讀讀 although 前後有哪些反差。',
    hintTrigger: 'Although 帶來什麼轉折？打開閱讀提示',
    hintBody: '前半句「一生都在水裡」，後半句卻「必須浮上來呼吸」，although 把兩個相反的事實連起來。',
    parentView: {
      headline: '用反差事實練轉折詞，不再只背中文翻譯',
      observation: '翔翔上次沒看出句意轉折。這份合成範例用鯨魚在水中生活卻要浮上來換氣的反差，讓他看見 although 的語氣轉向。',
      nextFocus: '下週加入閱讀推論題，練習在長段中辨識轉折訊號後面的真正重點。',
    },
  },
] as const

export function HeroLivePreviewCard() {
  const [index, setIndex] = useState(0)
  const [view, setView] = useState<'student' | 'parent'>('student')
  const [speech, setSpeech] = useState<'idle' | 'playing' | 'failed'>('idle')
  const active = useRef<SpeechSynthesisUtterance | null>(null)
  const persona = STUDENT_PERSONAS[index]

  function stopReading() {
    if (!active.current) return
    active.current = null
    window.speechSynthesis.cancel()
  }

  useEffect(() => stopReading, [])

  function handleViewChange(nextView: 'student' | 'parent') {
    if (view === nextView) return
    if (nextView === 'parent') {
      stopReading()
      setSpeech('idle')
    }
    setView(nextView)
  }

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
      <div className="preview-controls-bar">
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
            <button className="preview-audio" type="button" onClick={readAloud} aria-pressed={speech === 'playing'}>
              <svg width="20" height="20" aria-hidden="true" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                {[4, 10, 16, 8, 4].map((size, i) => <path key={i} d={`M${2 + i * 4} ${10 - size / 2}v${size}`} />)}
              </svg>
              {speech === 'playing' ? '停止' : '朗讀'}
            </button>
          </div>
          {speech === 'failed' && <span role="status">此裝置暫時無法朗讀，請確認英文語音設定。</span>}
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
            <span>家長視角　／　合成範例</span>
            <span lang="en">REVIEW　0{index + 1}</span>
          </div>
          <p className="preview-parent-kicker">{persona.grade}・{persona.childName} · {persona.topic}</p>
          <h2 className="preview-parent-headline">{persona.parentView.headline}</h2>
          <p className="preview-parent-target">
            本週目標片語：<mark lang="en">{persona.focus}</mark>
          </p>
          <p className="preview-parent-body">{persona.parentView.observation}</p>
          <p className="preview-note"><strong>下週觀察</strong>{persona.parentView.nextFocus}</p>
        </article>
      </div>
      <div className="preview-caption">
        <span aria-live="polite">合成範例　/　{persona.grade}・{persona.topic}・{view === 'student' ? '學生教材' : '家長視角'}</span>
        <a href="#samples" onClick={() => trackSampleClick('hero_samples_link')}>試讀與作答 ↓</a>
      </div>
    </div>
  )
}
