import {createContext,useContext,useRef,useState} from 'react'
import {QuestionRenderer as Original} from '../../../../apps/web/src/components/materials/renderer/QuestionRenderer'
import {questionAnswerKeys} from '../../../../apps/web/src/lib/material-session-plan'

export const Mode=createContext(null)

// Do not infer a word bank from a solution, a topic or the learner's level.
function letterSequence(q) {
  const layout=q.responseLayout
  if(q.options?.length || layout?.type!=='sequence')return
  const items=layout.items
  if(!items?.length || !items.every(i=>i.responseUnitId && !i.relationToNext &&
      /^Letter A\s*[-–—]\s*[B-Z]$/i.test(i.placeholder?.trim()||'')))return
  const matches=[...q.prompt.matchAll(/(?:^|\s)([A-Z])\.\s+/g)]
  if(matches.length!==items.length || new Set(items.map(i=>i.responseUnitId)).size!==items.length)return
  const letters=matches.map(m=>m[1])
  if(!items.every((item,i)=>letters[i]===String.fromCharCode(65+i) &&
      item.placeholder.trim().toUpperCase().endsWith(letters.at(-1))))return
  const intro=q.prompt.slice(0,matches[0].index)
  if(!/\b(order|sequence)\b/i.test(intro) || /repeat|more than once|reuse/i.test(intro))return
  const cards=matches.map((m,i)=>({letter:m[1],text:q.prompt.slice(m.index+m[0].length,matches[i+1]?.index).trim()}))
  if(cards.every(c=>c.text))return {intro,cards,items}
}

function Sequence({board,values,write}) {
  const [picked,select]=useState('')
  const [previous,remember]=useState(null)
  const pointer=useRef(null)
  const root=useRef(null)
  function commit(next){
    remember(values)
    write(next)
    select('')
  }
  function place(letter,i){
    if(!letter)return
    const next=values.slice(), from=next.indexOf(letter)
    if(from===i){select('');return}
    if(from>=0)next[from]=next[i]
    next[i]=letter
    commit(next)
  }
  function clear(i){commit(values.map((v,n)=>n===i?'':v))}
  function finish(){
    const d=pointer.current
    d?.target?.classList.remove('over')
    d?.ghost?.remove()
    pointer.current=null
  }
  function handle(letter){
    return {
      onPointerDown(e){
        if(!e.isPrimary||e.button!==0)return
        e.currentTarget.dataset.dragged=''
        e.currentTarget.setPointerCapture(e.pointerId)
        pointer.current={x:e.clientX,y:e.clientY}
      },
      onPointerMove(e){
        const d=pointer.current
        if(!d||!e.currentTarget.hasPointerCapture(e.pointerId))return
        if(!d.ghost){
          if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<7)return
          e.currentTarget.dataset.dragged='yes'
          d.ghost=document.createElement('b')
          d.ghost.className='letter-ghost'
          d.ghost.textContent=letter
          root.current.append(d.ghost)
        }
        d.ghost.style.left=e.clientX+'px'
        d.ghost.style.top=e.clientY+'px'
        d.target?.classList.remove('over')
        const slot=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]')
        d.target=root.current.contains(slot)?slot:null
        d.target?.classList.add('over')
      },
      onPointerCancel:finish,onLostPointerCapture:finish,
      onPointerUp(){
        const slot=pointer.current?.target
        finish()
        if(slot)place(letter,Number(slot.dataset.slot))
      },
      onClick(e){
        e.stopPropagation()
        if(!e.detail||!e.currentTarget.dataset.dragged)select(picked===letter?'':letter)
      }
    }
  }
  return <div className="events" ref={root} onKeyDown={e=>{if(e.key==='Escape')select('')}}>
    <div className="legend">{board.cards.map(({letter,text})=>
      <button key={letter} aria-pressed={picked===letter} className={values.includes(letter)?'placed':''}
        onClick={()=>select(picked===letter?'':letter)}>
        <b {...handle(letter)}>{letter}</b><span>{text}</span>
      </button>)}</div>
    <div className="bank">
      {board.cards.map(({letter,text})=><button key={letter} aria-label={letter+' '+text}
        aria-pressed={picked===letter} className={values.includes(letter)?'placed':''}
        {...handle(letter)}>{letter}</button>)}
      <button className="undo" disabled={!previous} onClick={()=>{write(previous);remember(null);select('')}}>↶ 復原</button>
    </div>
    <small aria-live="polite">{picked?'已選 '+picked+'，點日期放入。已用的字母可交換位置。':'拖字母到日期，或先點事件、再點日期。'}</small>
    {board.items.map((item,i)=>{
      const v=values[i]
      return <div key={item.responseUnitId} className="time" data-filled={!!v} data-slot={i}>
        <button className="destination" onClick={()=>picked?place(picked,i):v&&select(v)}>
          <span className="sequence-step-num">{item.stepNumber??i+1}</span>
          <span><strong>{item.label}</strong>{item.content&&<span>{item.content}</span>}</span>
        </button>
        {v?<><button className="move" {...handle(v)} aria-pressed={picked===v} aria-label={'移動 '+v}>{v}</button>
          <button className="remove" aria-label={'清除 '+item.label} onClick={()=>clear(i)}>×</button></>:
          <button className="empty" aria-label={'放入 '+item.label} onClick={()=>place(picked,i)}>{picked||'＋'}</button>}
      </div>
    })}
  </div>
}

export function QuestionRenderer(props){
  const {mode,toggle,patch}=useContext(Mode)
  const {question:q,draftAnswers:a,index}=props
  const keys=questionAnswerKeys(q)
  const values=keys.map(k=>a[k]||'')
  const board=letterSequence(q)
  const editable=board && values.every(v=>!v||board.cards.some(c=>c.letter===v)) &&
    new Set(values.filter(Boolean)).size===values.filter(Boolean).length
  const ref=useRef(null)
  const [manual,setManual]=useState(false)
  const enhanced=mode==='ink'
  const showCards=enhanced && editable && !manual
  const filled=values.filter(v=>v.trim()).length
  function next(){
    const fields=ref.current.querySelectorAll('textarea')
    fields[values.findIndex(v=>!v.trim())]?.focus()
  }
  return <div data-layout={q.options?.length?'choice':q.responseLayout?.type||'writing'} className={enhanced?'enhanced':'plain'} ref={ref}>
    {showCards?<div className="question-card" id={'q-card-'+q.id}>
      <div className="question-heading"><span className="question-number">Q{index+1}.</span>
        <p className="question-prompt">{board.intro}</p></div>
      <Sequence board={board} values={values} write={next=>patch(Object.fromEntries(keys.map((k,i)=>[k,next[i]])))}/>
    </div>:<Original {...props}/>}
    <div className="ink-links compare">
      {enhanced&&keys.length>1&&<span className="tally" aria-live="polite">
        <i aria-hidden="true">{values.map((v,i)=><b key={i} data-filled={!!v.trim()}/>)}</i>
        已填 {filled} / {keys.length} 格</span>}
      {enhanced&&!showCards&&keys.length>1&&filled<keys.length&&<button onClick={next}>找未填格</button>}
      {enhanced&&editable&&<button onClick={()=>setManual(!manual)}>{manual?'用事件卡':'改用輸入'}</button>}
      {enhanced&&q.options?.length&&filled>0?<button onClick={()=>patch({[q.id]:''})}>取消選取</button>:null}
      <button onClick={()=>toggle(q.id)}>{enhanced?'對照原版':'回互動版'}</button>
    </div>
  </div>
}
