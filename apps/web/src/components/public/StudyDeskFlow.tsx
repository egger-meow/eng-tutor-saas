import { lineOaConfig } from '../../lib/config'
import { useEffect, useRef } from 'react'

const steps = [
  ['家長取得 6 碼綁定碼', '學習總覽或家長 LINE', '在學習總覽點「孩子 LINE 綁定與書桌設定」，或用已綁定的家長 LINE 傳「綁定孩子LINE」。把綁定碼私下傳給孩子。'],
  ['孩子加官方帳號輸入綁定碼', '點「我是小孩，要綁定帳號」', '孩子用自己的 LINE 加官方帳號好友，選擇綁定後輸入 6 碼數字（15 分鐘內有效）。'],
  ['孩子在 LINE 收到新教材', '免登入直接寫 · 交卷通知爸媽', '孩子保持好友狀態，可收新教材和符合條件的複習提醒。家長需另外綁定並加入好友，才能收到交卷報告。'],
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
      <p>家長綁定後，傳「本週教材」就能查進度。孩子也想收教材？照這三步設定。</p>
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
        <p><strong>孩子沒有 LINE？</strong>在學習總覽選「分享書桌連結給孩子」，或點「在這台裝置開始寫」再交給孩子。</p>
        <p><strong>想用紙筆？</strong>展開「下載 PDF」，選「下載學生教材」列印。</p>
      </div>
      <div className="study-flow-links">
        <a className="text-link" href={lineOaConfig.addFriendUrl} target="_blank" rel="noreferrer">加入官方 LINE {lineOaConfig.officialAccountId} ↗</a>
        <a className="text-link" href="/sample">免登入，試做一份線上教材 →</a>
      </div>
    </section>
  )
}
