import {useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import '../../../../apps/web/src/index.css'
import '../../../../apps/web/src/App.css'
import '../../../../apps/web/src/styles/ui-primitives.css'
import {StudentLessonRenderer} from '../../../../apps/web/src/components/materials/renderer/StudentLessonRenderer'
import {ChapterQuickNav} from '../../../../apps/web/src/components/materials/renderer/ChapterQuickNav'
import {title,lesson} from 'lesson'
import {Mode} from './items'

const key='paperbond-preview-boba-v1'
function restore(){
  try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} }
}
function jump(id){document.getElementById(id)?.scrollIntoView({block:'start'})}
function Page(){
  const top=useRef(null), end=useRef(null)
  const [mode,setMode]=useState('ink')
  const [data,save]=useState(restore)
  const [ok,status]=useState(true)
  const latest=useRef(data)
  const answers=data[mode]||{}, checks=data.checks||[]
  function update(change){
    const next={...latest.current,...change}
    latest.current=next
    save(next)
    try {localStorage.setItem(key,JSON.stringify(next))} catch {status(false)}
  }
  function answer(id,value){update({[mode]:{...latest.current[mode],[id]:value}})}
  function toggle(){
    const anchor=[...document.querySelectorAll('.question-card')].find(el=>el.getBoundingClientRect().bottom>0)
    const y=anchor?.getBoundingClientRect().top
    setMode(mode==='ink'?'paper':'ink')
    if(anchor && y<innerHeight) requestAnimationFrame(()=>window.scrollBy({behavior:'instant',top:document.getElementById(anchor.id).getBoundingClientRect().top-y}))
  }
  const count=qs=>qs.filter(q=>answers[q.id]?.trim()).length
  return <div className="study-desk-reader-wrap"><main className="paper-reader-container">
    <header className="paper-material-heading coast-cover"><p className="overline">國七　/　Week 1　·　講義試讀</p><h1>{title}</h1></header>
    <header className="paper-reader-toolbar" ref={top}>
      <span className="paper-reader-title-badge">{mode==='ink'?'互動版':'原版'} · {ok?'僅存本機':'暫存於本頁'}</span>
      <div className="ink-links">
        <button onClick={()=>jump('chapter-practice')}>課堂實戰 ↓</button>
        <button onClick={()=>jump('chapter-homework')}>隔天複習 ↓</button>
        <button onClick={toggle}>{mode==='ink'?'看原版':'看互動版'}</button>
      </div>
    </header>
    <Mode.Provider value={{mode,toggle}}>
      <StudentLessonRenderer lesson={lesson} answers={answers} selfCheck={checks} readOnly={false}
        onAnswerChange={answer} onToggleSelfCheck={id=>update({checks:checks.includes(id)?checks.filter(x=>x!==id):[...checks,id]})}/>
    </Mode.Provider>
    <ChapterQuickNav lesson={lesson} toolbarRef={top} completionRef={end} answers={answers} submitted={false}
      onJump={id=>jump('chapter-'+id)} onQuestion={id=>jump('q-card-'+id)}/>
    <section className="paper-sheet" tabIndex={-1} ref={end}>
      <h2>課堂實戰 {count(lesson.practice.flatMap(s=>s.questions))}/4　隔天複習 {count(lesson.homework.questions)}/3</h2>
      <p>試讀版不送出、不評分。兩版作答分開保留，查詞限本課單字。</p>
      <div className="ink-links"><button onClick={()=>jump('chapter-practice')}>回到課堂實戰 ↑</button>
      <button onClick={()=>confirm('清除兩版試答紀錄？')&&update({ink:{},paper:{},checks:[]})}>清除試答</button></div>
    </section>
  </main></div>
}
createRoot(document.getElementById('root')).render(<Page/>)
