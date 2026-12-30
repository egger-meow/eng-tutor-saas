import { useEffect, useRef, useState } from 'react'
import { handleInternalLink } from '../../app/use-route'
import { storyLesson } from '../../content/story-lessons'
import { useSpeechSynthesis } from '../../hooks/use-speech-synthesis'
import { trackFreeTrialClick, trackSampleClick } from '../../lib/analytics'
import type { EnrollmentCta } from '../../lib/enrollment'
import { Listen } from '../materials/renderer/SpeechControls'
import { QuestionRenderer } from '../materials/renderer/QuestionRenderer'
import './FamilyWalkthrough.css'

const steps = [
  ['填孩子的資料', '填資料', '家長填好學習資料，再用 LINE、Google 或 Email 登入。'],
  ['分享第一份讀本', '拿教材', '小宇喜歡籃球，配到這篇適合他程度的故事。家長在學習總覽點「分享書桌連結給孩子」，小宇免登入就能讀。'],
  ['孩子讀文章、做練習', '做練習', '小宇原本選了 dropped。試著改選，再往下看解析。'],
  ['交卷後一起看解析', '看解析', '孩子在線上交卷後，家長就能一起看解析，也可以補充最近的學習狀況。'],
  ['換個情境再練', '再複習', '第二份起需有效訂閱。申請下一份時，會參考孩子的作答、學校進度和回饋。'],
] as const

const { persona, lesson, references } = storyLesson('last-shot')!
const grammar = lesson.practice![0].questions[1]
const reference = references.find(item => item.questionId === grammar.id)!
const excerpt = persona.before + persona.focus + persona.after

export function FamilyWalkthrough({ cta }: { cta: EnrollmentCta }) {
  const [active, setActive] = useState(0)
  const [answer, setAnswer] = useState('A')
  const scenes = useRef<HTMLOListElement>(null)
  const speech = useSpeechSynthesis()
  const correct = reference.answer.startsWith(answer + '.')
  const word = answer && grammar.options!['ABC'.indexOf(answer)]

  useEffect(() => {
    if (!scenes.current || !('IntersectionObserver' in window)) return
    const list = scenes.current
    const items = Array.from(list.children)
    // Observe a narrow band so the index also follows reverse scrolling.
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) setActive(items.indexOf(entry.target))
      }
    }, { rootMargin: '-49% 0px -49% 0px' })
    items.forEach(item => observer.observe(item))
    const visibility = new IntersectionObserver(([entry]) => list.toggleAttribute('data-in-view', entry.isIntersecting))
    visibility.observe(list)
    return () => { observer.disconnect(); visibility.disconnect() }
  }, [])

  const screens = [
    <div key="profile" className="tour-profile">
      <div className="tour-profile-name">
        <svg viewBox="0 0 120 100" width="120" height="100" aria-hidden="true">
          <ellipse cx="58" cy="88" rx="50" ry="5" fill="#103631" />
          <g transform="rotate(-28 60 48)" stroke="#4d392c" strokeWidth="3">
            <circle cx="60" cy="48" r="40" fill="#ff994f" />
            <path fill="#d7592d" stroke="none" d="M23 58Q73 88 96 32A38 38 0 0 1 23 58" />
            <path fill="none" d="M20 48h80M60 8v80M34 18Q66 48 34 78M86 18Q54 48 86 78" />
          </g>
          <path d="M6 21l10 7M21 8l5 10M100 15l9-9" stroke="#ffdc94" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <strong>小宇的學習資料</strong>
      </div>
      <dl>
        <dt>目前就學階段</dt><dd>{persona.grade}</dd>
        <dt>整體英文程度</dt><dd>大致符合年級</dd>
        <dt>最近的興趣</dt><dd>籃球與運動</dd>
      </dl>
      <a className="tour-checkup" href="/checkup" onClick={event => { trackSampleClick('tour_checkup_cta'); handleInternalLink(event) }}>不確定程度？先做 3 分鐘弱點體檢 →</a>
    </div>,
    <div key="reading">
      <img className="tour-art" src="/illustrations/last-shot.svg" alt="球賽最後兩秒，隊友就在籃下" width="720" height="300" loading="lazy" />
      <div className="tour-reading">
        <div><strong lang="en">{persona.title}</strong><Listen speech={speech} text={excerpt} label="朗讀球賽故事" preview /></div>
        <p lang="en">{persona.before}<mark>{persona.focus}</mark>{persona.after}</p>
        {speech.error && <span role="status">此裝置暫時無法朗讀。</span>}
      </div>
    </div>,
    <div key="exercise" className="tour-exercise">
      <p lang="en">He <mark>didn’t hesitate</mark>. He passed her the ball.</p>
      <QuestionRenderer question={grammar} index={1} draftAnswers={{ [grammar.id]: answer }}
        onAnswerChange={(_, value) => setAnswer(value)} />
    </div>,
    <div key="review" className="tour-review">
      <div aria-live="polite">
        <strong>{!answer ? '未作答，不算答錯' : correct ? '答對了' : '這題再看一次'}</strong>
        <p lang="en">Mia didn’t {word && !correct && <><del>{word}</del> </>}<mark>drop</mark> the ball.</p>
      </div>
      <p>{reference.explanation.replace('’', "'")}</p>
      <aside>陪孩子找線索<span>回到球賽那一段，找找看 didn't 後面接的是 hesitate 還是 hesitated？</span></aside>
    </div>,
    <div key="next">
      <img className="tour-art" src="/illustrations/last-train.svg" alt="下一篇故事換到火車月台" width="720" height="300" loading="lazy" />
      <div className="tour-transfer">
        <span>{!answer ? '換一句試試' : correct ? '答對了，試著自己寫' : "再練一次 didn't ＋ 原形動詞"}</span>
        <p lang="en">Mia didn’t <mark>drop</mark> the ball.</p>
        <p lang="en">The girl didn’t ___ the train. (catch)</p>
        <details><summary>看看這次怎麼填</summary>填 catch。didn't 已經表示過去，所以不用 caught。</details>
      </div>
    </div>,
  ]

  return <section className="family-tour" id="walkthrough" aria-labelledby="tour-title">
    <svg className="edition-flight" aria-hidden="true" viewBox="0 0 320 100" fill="none">
      <path className="flight-trace" d="M14 19 C74 20 218 101 214 49 C209 6 122 90 281 62" pathLength="1" />
      <g className="flight-plane">
        <path fill="#d06b37" d="M-20 -14 26 0 -9 3Z" />
        <path fill="#87442d" d="M-9 3 26 0 -8 13Z" />
        <path fill="#ffb45c" d="M-4 4 26 0 -8 13Z" />
        <path fill="#f08942" d="M-4 4 26 0 9 17Z" />
      </g>
    </svg>
    <div className="tour-index">
      <p className="overline">使用流程 · 合成範例</p>
      <h2 id="tour-title">跟著小宇，<br />走完一週的練習。</h2>
      <nav aria-label="使用流程">
        {steps.map(([label, short], index) => <button key={label} type="button"
          aria-current={active === index ? 'step' : undefined}
          onClick={() => {
            const target = scenes.current?.children[index]
            if (!(target instanceof HTMLElement)) return
            target.focus({ preventScroll: true })
            target.scrollIntoView({ block: 'center' })
          }}>
          <span>0{index + 1}</span><b>{label}</b><small>{short}</small>
        </button>)}
      </nav>
    </div>
    <ol ref={scenes} className="tour-scenes">
      {steps.map(([label, , caption], index) => <li key={label} tabIndex={-1} aria-labelledby={'tour-step-' + index}>
        <figure>
          <figcaption id={'tour-step-' + index}><span>0{index + 1}</span>{label}</figcaption>
          {screens[index]}
          <p className="tour-caption">{caption}</p>
        </figure>
        {index === steps.length - 1 && <div className="tour-actions">
          <a className="button" href={cta.isWaitlist ? cta.href : '/#onboarding'} onClick={event => { trackFreeTrialClick('walkthrough'); handleInternalLink(event) }}>{cta.label} →</a>
          <a href="/sample?story=last-shot" onClick={() => trackSampleClick('tour_story')}>試做完整球賽故事</a>
        </div>}
      </li>)}
    </ol>
  </section>
}
