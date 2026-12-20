import { useEffect, useRef } from 'react'

const steps = [
  ['家長開啟專屬書桌', '傳給孩子自己寫', '教材準備好後，到家長總覽的「本週學習」取得書桌連結。'],
  ['把連結傳給孩子', '用 LINE 傳給孩子', '也可以複製連結，私訊給孩子本人。請勿貼到群組。'],
  ['孩子打開連結作答', '提交整份教材', '作答時自動存檔。孩子交卷後，家長就能在總覽看結果。'],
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
      <p className="overline">線上作答　／　1 分鐘圖解</p>
      <Heading id="study-flow-title">孩子怎麼自己寫？</Heading>
      <p>家長傳一個連結，孩子用手機、平板或電腦就能寫，不用註冊或登入。</p>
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
