import { handleInternalLink } from '../app/use-route'
import type { Session } from '@supabase/supabase-js'
import { ProductFeedbackForm } from '../components/product-feedback/ProductFeedbackForm'
import { AppShell } from '../components/layout/AppShell'
import { ParentNavigation } from '../components/layout/ParentNavigation'
import { PageTransition } from '../components/motion/PageTransition'
import { lineOaConfig } from '../lib/config'
import { getSupabaseClient } from '../lib/supabase'

const steps = [
  ['把書桌連結傳給孩子', '從學習總覽分享。孩子不用註冊，做到一半可以停，等畫面顯示已儲存再離開。'],
  ['孩子交卷，系統自動批改', '主課交卷後不能改答案。選擇題看對錯，開放題對照範例。隔天複習另外交卷。'],
  ['看這次卡在哪裡', '打開「結果與下一步」，看錯題和下次的練習方向。孩子的作答已自動記錄，家長不用再填一次。'],
]

export function ParentGuideFeedbackPage({ session }: { session: Session }) {
  return <AppShell header={<ParentNavigation email={session.user.email} onSignOut={() => void getSupabaseClient().auth.signOut()} />}>
    <PageTransition><section className="parent-guide-page">
      <header className="guide-intro">
        <p className="overline">家長使用指南</p>
        <h1>傳一次連結，孩子就能開始。</h1>
        <a href="/dashboard" className="button" onClick={handleInternalLink}>回學習總覽 →</a>
      </header>
      <div className="guide-layout">
        <ol className="guide-path">
          {steps.map(([title, detail]) => <li key={title}><h2>{title}</h2><p>{detail}</p></li>)}
        </ol>
        <div className="guide-questions">
          <details><summary>想印出來寫？</summary><p>下載學生教材 PDF。寫完後到教材底部選「記錄紙本完成」，確認後即可下載家長解答。紙本答案不會自動匯入。</p></details>
          <details><summary>怎麼拿到下一份？</summary><p>首份免費。主課交卷後，首次付款成功會自動申請第 2 份。之後每次交卷再申請，每服務月最多 4 份。</p></details>
          <details><summary>孩子看不懂解析？</summary><p>先問「你在哪一句找到線索？」需要時再請 AI 換個例子。只提供題目，別附上姓名、學校或書桌連結。</p></details>
          <details><summary>家長跟孩子都要綁 LINE 嗎？</summary><p>不用。家長接收通知，孩子用連結就能學習。孩子有自己的 LINE 才需要另外綁定。</p></details>
        </div>
      </div>
      <details className="guide-contact">
        <summary>回報問題或提供建議</summary>
        <section className="product-feedback-section" aria-labelledby="product-feedback-heading">
          <h2 id="product-feedback-heading">使用回饋</h2>
          <p>也可以私訊 <a href={lineOaConfig.addFriendUrl} target="_blank" rel="noopener noreferrer">
            紙屬英文官方 LINE（{lineOaConfig.officialAccountId}）</a>。</p>
          <ProductFeedbackForm />
        </section>
      </details>
    </section></PageTransition>
  </AppShell>
}
