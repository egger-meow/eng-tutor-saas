import {useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import '../../../../apps/web/src/index.css'
import '../../../../apps/web/src/App.css'
import '../../../../apps/web/src/styles/ui-primitives.css'
import {StudentLessonRenderer} from '../../../../apps/web/src/components/materials/renderer/StudentLessonRenderer'
import {ChapterQuickNav} from '../../../../apps/web/src/components/materials/renderer/ChapterQuickNav'
import {title,lesson} from 'lesson'
import {examples} from './examples'
import {questionAnswerKeys} from '../../../../apps/web/src/lib/material-session-plan'
import {Mode,QuestionRenderer} from './items'

const templates=location.pathname.endsWith('templates.html')
const key=templates?'paperbond-layouts-v1':'paperbond-preview-boba-v2'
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
  const answers=data.answers||{}, checks=data.checks||[]
  function update(change){
    const next={...latest.current,...change}
    latest.current=next
    save(next)
    try {localStorage.setItem(key,JSON.stringify(next))} catch {status(false)}
  }
  function patch(values){update({answers:{...latest.current.answers,...values}})}
  function answer(id,value){patch({[id]:value})}
  function toggle(id){
    const anchor=document.getElementById('q-card-'+id)
    const y=anchor?.getBoundingClientRect().top
    setMode(mode==='ink'?'paper':'ink')
    if(anchor && y<innerHeight) requestAnimationFrame(()=>window.scrollBy({behavior:'instant',top:document.getElementById(anchor.id).getBoundingClientRect().top-y}))
  }
  const count=qs=>qs.filter(q=>questionAnswerKeys(q).every(k=>answers[k]?.trim())).length
  if(templates)return <main className="paper-reader-container sampler">
    <header className="coast-cover specimen">
      <p className="overline">紙屬英文　/　PAPERBOND</p>
      <h1>課堂實戰</h1>
      <span>互動講義試讀　·　{ok?'僅存本機':'暫存於本頁'}</span>
    </header>
    <section className="paper-sheet">
      <nav className="index-strip" aria-label="跳至題型">
        <button onClick={()=>jump('q-card-events')}>事件排序</button>
        <button onClick={()=>jump('q-card-compare')}>比較表</button>
        <button onClick={()=>jump('q-card-notes')}>筆記整理</button>
        <a href="boba.html">珍奶講義 ↗</a>
      </nav>
      <Mode.Provider value={{mode,toggle,patch}}>
        {examples.map((q,index)=><QuestionRenderer key={q.id} question={q} index={index}
          draftAnswers={answers} onAnswerChange={answer}/>)}
      </Mode.Provider>
      <p>第 1、3 題取自截圖，其餘為版型示例。試讀不評分。</p><p>完成 {count(examples)} / {examples.length} 題</p>
      <div className="ink-links"><button onClick={()=>jump('q-card-events')}>回到排序題 ↑</button>
        <button onClick={()=>confirm('清除本頁試答？')&&update({answers:{}})}>清除試答</button></div>
    </section>
  </main>
  return <div className="study-desk-reader-wrap"><main className="paper-reader-container">
    <header className="paper-material-heading coast-cover"><p className="overline">國七　/　Week 1　·　講義試讀</p><h1>{title}</h1></header>
    <header className="paper-reader-toolbar" ref={top}>
      <span className="paper-reader-title-badge">{mode==='ink'?'互動版':'原版'} · {ok?'僅存本機':'暫存於本頁'}</span>
      <div className="ink-links">
        <a href="templates.html">排序與表格</a><button onClick={()=>jump('chapter-practice')}>課堂實戰 ↓</button>
        <button onClick={()=>jump('chapter-homework')}>隔天複習 ↓</button>
        <button onClick={()=>toggle('')}>{mode==='ink'?'看原版':'看互動版'}</button>
      </div>
    </header>
    <Mode.Provider value={{mode,toggle,patch}}>
      <StudentLessonRenderer lesson={lesson} answers={answers} selfCheck={checks} readOnly={false}
        onAnswerChange={answer} onToggleSelfCheck={id=>update({checks:checks.includes(id)?checks.filter(x=>x!==id):[...checks,id]})}/>
    </Mode.Provider>
    <ChapterQuickNav lesson={lesson} toolbarRef={top} completionRef={end} answers={answers} submitted={false}
      onJump={id=>jump('chapter-'+id)} onQuestion={id=>jump('q-card-'+id)}/>
    <section className="paper-sheet" tabIndex={-1} ref={end}>
      <h2>課堂實戰 {count(lesson.practice.flatMap(s=>s.questions))}/4　隔天複習 {count(lesson.homework.questions)}/3</h2>
      <p>試讀版不送出、不評分。切換版型會保留作答，查詞限本課單字。</p>
      <div className="ink-links"><button onClick={()=>jump('chapter-practice')}>回到課堂實戰 ↑</button>
      <button onClick={()=>confirm('清除試答紀錄？')&&update({answers:{},checks:[]})}>清除試答</button></div>
    </section>
  </main></div>
}
createRoot(document.getElementById('root')).render(<Page/>)
