import {createContext,useContext,useState,useRef} from 'react'
import {QuestionRenderer as Original} from '../../../../apps/web/src/components/materials/renderer/QuestionRenderer'
import {lesson} from 'lesson'

export const Mode=createContext(null)
const evidence=lesson.reading.blocks[3].text.match(/[^.!?]+[.!?]/g)
const texts={
  Q2:'Why do shops soak boiled pearls in brown sugar syrup? （點選最能說明原因的一句。）',
  Q3:'店員抄錯了幾個動詞。逐句選出 is 或 are，幫他校對飲料單。',
  H1:'珍珠怎麼從乾硬變得 Q 彈？依照煮珍珠的順序排列。',
  H2:'飲料店的三張標籤掉了。把配料放回對應的句子。',
}
const drinks=['many pearls in this tea.','some milk in my cup.','two ice cubes in the box.','chewy pearls in my milk tea.']
const slots=['There is ___ in my cup.','There are ___ in the ice tray.','There are ___ made from cassava in the tea.']
const banks={
  Q4:['in my drink','mango cubes','There','is','strawberries','are','in my fruit tea'],
  H1:['The pearls swell up.','Heat opens the starch chains.','Water rushes inside.'],
  H2:['chewy pearls','brown sugar syrup','two ice cubes'],
  H3:['gets','The starch','in ice','soft','hard','again']
}
function Board({id,parts,change}){
  const [picked,pick]=useState(null)
  const drag=useRef(null)
  const match=id==='H2', order=id==='H1'
  const words=banks[id]
  function place(word,i){
    const next=[...parts], old=next.indexOf(word)
    if(match){
      if(old>=0) next[old]=next[i]||''
      next[i]=word
    }else{
      if(old>=0) next.splice(old,1)
      if(order) i=Math.min(i,next.length)
      next.splice(i,0,word)
    }
    change(next)
    pick(null)
  }
  function remove(word){
    change(match?parts.map(w=>w===word?'':w):parts.filter(w=>w!==word))
    pick(null)
  }
  function stop(e){
    drag.current?.ghost?.remove()
    drag.current=null
    e.currentTarget.closest('.ink').querySelector('.over')?.classList.remove('over')
  }
  function chip(word,used){
    return <button key={word} className="chip" aria-pressed={picked===word}
      onClick={e=>{
        if(e.detail && e.currentTarget.dataset.moved==='1')return
        if(used)remove(word)
        else if(match)pick(picked===word?null:word)
        else place(word,parts.length)
      }}
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return
        e.currentTarget.dataset.moved='0'
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current={x:e.clientX,y:e.clientY}
      }}
      onPointerMove={e=>{
        const d=drag.current
        if(!d||!e.currentTarget.hasPointerCapture(e.pointerId))return
        if(!d.ghost){
          if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<7)return
          e.currentTarget.dataset.moved='1'
          d.ghost=document.createElement('span')
          d.ghost.className='ink-ghost'
          d.ghost.textContent=word
          document.body.append(d.ghost)
        }
        d.ghost.style.left=e.clientX+'px'
        d.ghost.style.top=e.clientY+'px'
        const root=e.currentTarget.closest('.ink')
        root.querySelector('.over')?.classList.remove('over')
        const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]')
        d.target=target&&root.contains(target)?target:null
        d.target?.classList.add('over')
      }}
      onPointerCancel={stop}
      onPointerUp={e=>{
        const target=drag.current?.target
        stop(e)
        if(target)place(word,Number(target.dataset.slot))
      }}>{word}</button>
  }
  return <>
    <small>{match?'點配料，再點空格。也可直接拖入。':'依序點選，或拖到指定位置。'}點已放入的詞塊可收回。</small>
    <div className="bank">{words.filter(w=>!parts.includes(w)).map(w=>chip(w,false))}</div>
    {match||order ? slots.map((line,i)=>{
      const [before,after]=line.split('___')
      return <div key={i} className="line" data-slot={i}>
        {match?before:<em>0{i+1}</em>}
        {parts[i] ? chip(parts[i],true) :
          order?<span>⋯</span>:<button className="blank" aria-label={'第 '+(i+1)+' 格'} onClick={()=>picked&&place(picked,i)}>{picked?'放這裡':'⋯'}</button>}
        {match&&after}
      </div>
    }):<div className="sentence" data-slot={parts.length}>
      {parts.map((word,i)=><span key={word} data-slot={i}>{chip(word,true)}</span>)}
      {parts.length?'.':'在這裡拼出一句話'}
    </div>}
  </>
}
export function QuestionRenderer(props){
  const {mode,toggle}=useContext(Mode)
  const {question:q,index,draftAnswers:a,onAnswerChange:set}=props
  const id=q.id
  if(id==='Q1')return <Original {...props}/>
  const parts=a[id+'-draft']?JSON.parse(a[id+'-draft']):[]
  const guided=id==='Q4'||id==='H3'
  const typed=a[id+'-type']==='yes'
  function change(next){
    const items=Array.from(next,w=>w||'')
    const ready=items.every(Boolean)&&items.length>=(id==='Q3'||guided?4:3)
    set(id+'-draft',JSON.stringify(items))
    set(id,ready?items.join(guided?' ':' | ')+(guided?'.':''):'')
  }
  return <div className="ink-wrap">
    {mode==='paper'?<Original {...props}/>:
    <div className="question-card ink" id={'q-card-'+id}>
      <div className="question-heading"><span className="question-number">Q{index+1}.</span>
        <p className="question-prompt">{texts[id]||q.prompt}</p></div>
      {id==='Q2'?<blockquote>{evidence.map(line=><button key={line} aria-pressed={a[id]===line} onClick={()=>set(id,a[id]===line?'':line)}>{line.trim()}</button>)}</blockquote>:
      id==='Q3'?drinks.map((text,i)=><div key={text} className="line">There
        {['is','are'].map(word=><button key={word} aria-pressed={parts[i]===word} onClick={()=>{
          const next=[...parts]; next[i]=word; change(next)
        }}>{word}</button>)} {text}</div>):
      typed?<textarea className="ruled-textarea" aria-label="自己寫" value={a[id]||''} onChange={e=>set(id,e.target.value)}/>:
      <Board id={id} parts={parts} change={change}/>}
      {guided&&<div className="ink-links"><button onClick={()=>{
        if(typed){set(id+'-free',a[id]);change(parts)}
        else set(id,a[id+'-free']??(parts.length?parts.join(' ')+'.':''))
        set(id+'-type',typed?'no':'yes')
      }}>{typed?'用詞塊拼句':'自己寫一句'}</button></div>}
    </div>}
    <div className="ink-links compare"><button onClick={toggle}>{mode==='ink'?'對照原題':'回互動版'}</button></div>
  </div>
}
