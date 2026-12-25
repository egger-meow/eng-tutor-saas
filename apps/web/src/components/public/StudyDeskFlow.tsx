import { useEffect, useRef } from 'react'

const steps = [
  ['家長取得 6 碼綁定碼', '一鍵產生或 LINE 索取', '在家長總覽點「綁定孩子 LINE」，或在官方帳號傳「綁定孩子LINE」，一鍵複製教學訊息傳給孩子。'],
  ['孩子加官方帳號輸入綁定碼', '點「我是小孩，要綁定帳號」', '孩子用自己的手機加入 @931kxayl 好友，點「我是小孩，要綁定帳號」並輸入 6 碼數字（限時有效）。'],
  ['每週教材自動送到孩子 LINE', '免登入直接寫 · 交卷通知爸媽', '之後新教材做好就會直接送到孩子的 LINE，作答自動存檔；交卷後爸媽立刻收到報告，解答本只在家長端。'],
] as const

export function StudyDeskFlow({ guide = false }: { guide?: boolean }) {
  const id = guide ? 'study-desk' : 'usage-modes'
  const Heading = guide ? 'h1' : 'h2'
  const section = useRef<HTMLElement>(null)

  useEffect(() => {
    const flow = section.current
    if (!flow || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => {
      flow.toggleAttribute('data-in-view', entry.isIntersecting)
    })
    observer.observe(flow)
    return () => observer.disconnect()
  }, [])

  // A direct link can arrive before the app finishes loading the session.
  useEffect(() => {
    if (window.location.hash !== '#' + id) return
    const frame = requestAnimationFrame(() => section.current?.scrollIntoView({ block: 'start', behavior: 'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [id])

  return (
    <section id={id} ref={section} className="study-flow" aria-labelledby="study-flow-title">
      <p className="overline">孩子 LINE 綁定　／　3 步驟圖解</p>
      <Heading id="study-flow-title">孩子怎麼用自己的 LINE 收教材？</Heading>
      <p>綁定一次後，每週新教材直接送到孩子的 LINE，免記帳號密碼就能直接寫。</p>
      <ol className="study-flow-steps">
        {steps.map(([title, label, detail], index) => (
          <li key={title}>
            <h3><span aria-hidden="true">{index + 1}</span>{title}</h3>
            <strong>{label}</strong>
            <p>{detail}</p>
          </li>
        ))}
      </ol>
      <div className="study-flow-options">
        <p><strong>共用家長的裝置？</strong>在總覽點「開始作答」，直接交給孩子寫。</p>
        <p><strong>想用紙筆？</strong>展開「下載 PDF」，選「下載學生教材」列印。</p>
      </div>
      <a className="text-link" href="/sample">免登入，試做一份線上教材 →</a>
    </section>
  )
}
