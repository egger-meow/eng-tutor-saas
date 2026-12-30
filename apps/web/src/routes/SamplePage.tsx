import { storyArt } from '../illustrations/stories'
import { useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ChapterQuickNav } from '../components/materials/renderer/ChapterQuickNav'
import { AppShell } from '../components/layout/AppShell'
import { ParentNavigation } from '../components/layout/ParentNavigation'
import { PublicFooter } from '../components/layout/PublicFooter'
import { PublicHeader } from '../components/layout/PublicHeader'
import { getSupabaseClient } from '../lib/supabase'
import { StudentLessonRenderer } from '../components/materials/renderer/StudentLessonRenderer'
import { SubmissionSummaryStats } from '../components/materials/renderer/SubmissionSummaryStats'
import { summarizeSubmission } from '../lib/submission-summary'
import { storyLesson } from '../content/story-lessons'
import { STUDENT_PERSONAS } from '../content/story-personas'
import { demoLesson as garden, getDemoResults } from '../content/public-demo'
import { DEMO_STORAGE_KEY, emptyDemoState, readDemoState, saveDemoState, type DemoState } from '../lib/public-demo-state'
import { handleInternalLink } from '../app/use-route'
import '../styles/public-demo.css'

export function SamplePage({ session }: { session?: Session | null } = {}) {
  const story = storyLesson(typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('story'))
  const demoLesson = story?.lesson ?? garden
  const key = DEMO_STORAGE_KEY + (story ? ':' + story.persona.illustration : '')
  const toolbar = useRef<HTMLDivElement>(null)
  const completion = useRef<HTMLElement>(null)
  function jumpTo(id: string) {
    const target = document.getElementById(id)
    if (!target) return
    target.tabIndex = -1
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: id.startsWith('q-card-') ? 'center' : 'start' })
  }
  const [state, setState] = useState(() => readDemoState(key, story?.questions))
  const [saved, setSaved] = useState(true)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const latest = useRef(state)
  function update(next: DemoState) { latest.current = next; setState(next); setSaved(saveDemoState(next, key)) }
  function submit() {
    update({ ...state, submitted: true })
    setConfirmSubmit(false)
    requestAnimationFrame(() => {
      completion.current?.focus({ preventScroll: true })
      completion.current?.scrollIntoView({ block: 'start' })
    })
  }
  function reset() {
    if (!window.confirm('清除這份公開範例的作答與結果，重新開始嗎？')) return
    update(emptyDemoState()); setConfirmSubmit(false)
  }
  const header = session
    ? <ParentNavigation email={session.user.email} onSignOut={() => void getSupabaseClient().auth.signOut()} />
    : <PublicHeader />

  return <AppShell header={header}>
    <div className="sample-page public-demo">
      <header className="sample-intro">
        {story ? <div className="story-cover">
          <img src={storyArt[story.persona.illustration]} width="720" height="300" alt="" />
          <div><p className="overline">公開合成範例　/　{story.persona.grade} · {story.persona.topic}</p>
          <h1 lang="en">{story.persona.title}</h1><p>{story.focus}<br />2 題選擇，1 題寫作</p></div>
        </div> : <div className="paper-material-heading coast-cover">
          <p className="overline">公開合成範例　/　不用登入，先試一份</p>
          <h1>讀一篇、試著答，再看結果。</h1>
        </div>}
        <nav className="story-index" aria-label="切換試讀故事">
          {STUDENT_PERSONAS.map(p => <a key={p.illustration} aria-current={story?.persona === p ? 'page' : undefined} href={`/sample?story=${p.illustration}`}>{p.topic}</a>)}
          <a href="/sample" aria-current={!story ? 'page' : undefined}>花園</a>
        </nav>
        <div className="sample-start">
          <button className="button" type="button" onClick={() => jumpTo('chapter-reading')}>先讀文章</button>
          <button className="button button-secondary" type="button" onClick={() => jumpTo('chapter-practice')}>試做練習</button>
        </div>
        {story ? <p className="sample-disclaimer">合成故事，非個人化教材。作答只存於此瀏覽器，不會送到伺服器或消耗配額。提交後可對照答案。</p> : <>
        <p className="lede">線上閱讀與作答，也能下載學生教材列印。正式教材會依孩子的程度、學校進度、興趣與已提交表現調整。</p>
        <p className="sample-disclaimer">公開合成範例：故事與學習設定都是示範，不含真實孩子資料，也不是為你的孩子生成的個人化教材。範例答案屬公開內容；正式教材由伺服器管控，整份提交後才開放答案。</p>
        <p>體驗作答只留在這個瀏覽器，不會送到伺服器，不耗教材配額，也不會啟動生成。裝置朗讀使用瀏覽器可用語音；這裡的寫作是文字輸入。</p></>}
      </header>
      <div className="paper-reader-container">
        <div ref={toolbar} className="paper-reader-toolbar demo-toolbar" role="region" aria-label="範例工具列">
          <p role="status">{!saved ? '瀏覽器無法保存；目前作答只留在此頁，重新整理會遺失本次變更。' : state.submitted ? '已提交範例 · 作答已鎖定 · 只存本機' : '範例草稿自動保存在此瀏覽器'}</p>
          <div className="form-actions">
            {!story && <a className="button secondary" href="/samples/demo-student.pdf" target="_blank" rel="noreferrer">檢視學生教材 PDF</a>}
            <button className="button secondary" type="button" onClick={reset}>清除並重新體驗</button>
          </div>
        </div>
        <ChapterQuickNav
          lesson={demoLesson}
          toolbarRef={toolbar}
          completionRef={completion}
          onJump={chapter => jumpTo(`chapter-${chapter}`)}
          onQuestion={question => jumpTo(`q-card-${question}`)}
          answers={state.answers}
          submitted={state.submitted}
        />
        <StudentLessonRenderer lesson={demoLesson} answers={state.answers} selfCheck={state.selfCheck} readOnly={state.submitted}
          onAnswerChange={(key, value) => { if (!state.submitted) update({ ...state, answers: { ...latest.current.answers, [key]: value } }) }}
          onToggleSelfCheck={(key) => { if (!state.submitted) update({ ...state, selfCheck: state.selfCheck.includes(key) ? state.selfCheck.filter((item) => item !== key) : [...state.selfCheck, key] }) }} />
        <section ref={completion} tabIndex={-1} className="paper-sheet paper-completion" aria-labelledby="demo-completion-title">
          <h2 id="demo-completion-title">{state.submitted ? '範例提交結果' : '完成這份範例'}</h2>
          {!state.submitted ? <>
            <p>可以部分完成。未作答不算答錯；提交後才能在這裡看參考答案。範例提交後作答會鎖定，重新體驗可清除重做。</p>
            {!confirmSubmit ? <button className="button" type="button" onClick={() => setConfirmSubmit(true)}>提交整份範例</button>
              : <div role="group" aria-label="確認範例提交"><p>確定提交目前的作答嗎？</p><div className="form-actions">
                <button className="button" type="button" onClick={submit}>確認提交範例</button>
                <button className="button secondary" type="button" onClick={() => setConfirmSubmit(false)}>繼續作答</button>
              </div></div>}
          </> : (() => {
            const demoResults = getDemoResults(state.answers, story?.questions, story?.references)
            const summary = summarizeSubmission(
              demoLesson,
              demoResults.map((result) => ({ question_id: result.questionId, status: result.status })),
            )
            return <>
              <SubmissionSummaryStats summary={summary} />
              {story && <aside className="story-review"><h3>家長回顧 · 本次試做</h3>
                <p>{demoResults.some(r => r.status === 'incorrect') ? demoResults.find(r => r.status === 'incorrect')?.explanation
                  : demoResults.every(r => r.status === 'unanswered') ? '這次沒有作答，還無法判斷理解情況。'
                  : demoResults.some(r => r.status === 'unanswered') ? '可以陪孩子再看未完成的題目，找出文中的線索。'
                  : '兩題選擇都答對了。請孩子指出文中線索，再一起對照寫作範例。'}</p>
                <p>一起讀故事　{story.persona.hintBody}</p>
              </aside>}
              <p>未作答不算答錯；開放題尚未評分，可用參考答案自行回顧。正式流程另有選填家長回饋，以及獨立的「申請下一份」動作，每服務月最多 4 份；此體驗不會申請教材。</p>
              <ul className="demo-results">{demoResults.map((result) => <li key={result.questionId}>
                <a href={`#q-card-${result.questionId}`}>{result.prompt}</a>
                <p>{{ correct: '答對', incorrect: '答錯', unanswered: '未作答', open_review: '開放題尚未評分' }[result.status]}</p>
                {result.response && <p>你的作答：{result.response}</p>}
                <p>參考答案：{result.answer}</p><p>{result.explanation}</p>
              </li>)}</ul>
            </>
          })()}
        </section>
      </div>
      <section className="public-section">
        <h2>{session ? '回到孩子的個人化教材' : '換成真正適合你孩子的教材'}</h2>
        <p>{session
          ? '你已登入家長帳號，可直接回到書桌查看本週教材進度，或為另一位孩子建立學習檔案。'
          : '由家長帳號管理孩子。第一次使用先填學習資料，名額與方案以首頁即時狀態為準；已有帳號可直接登入，繼續本週教材。'}</p>
        <div className="form-actions">
          {session ? (
            <>
              <a className="button" href="/dashboard" onClick={handleInternalLink}>回到本週教材</a>
              <a className="button secondary" href="/children/new" onClick={handleInternalLink}>新增孩子</a>
            </>
          ) : (
            <>
              <a className="button" href="/#onboarding" onClick={handleInternalLink}>填寫孩子資料</a>
              <a className="button secondary" href="/#login" onClick={handleInternalLink}>已有帳號，登入看教材</a>
            </>
          )}
        </div>
      </section>
    </div>
    <PublicFooter />
  </AppShell>
}
