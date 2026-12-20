import { AppShell } from '../components/layout/AppShell'
import { PublicFooter } from '../components/layout/PublicFooter'
import { PublicHeader } from '../components/layout/PublicHeader'
import { PageTransition } from '../components/motion/PageTransition'
import { FadeInUp } from '../components/motion/FadeInUp'
import { StaggerContainer, StaggerItem } from '../components/motion/StaggerContainer'

const steps = [
  ['先完整讀一次', '先理解大意，不要一看到生字就停下來。'],
  ['圈出不懂的字', '用上下文猜意思，再查證並寫進自己的單字本。'],
  ['獨立完成題目', '先留下自己的思考，錯誤才有學習價值。'],
  ['分類錯誤原因', '分清楚是單字、文法、閱讀策略，還是粗心。'],
  ['最後才使用 AI', '請 AI 解釋句子或出相似練習，不要直接代寫答案。'],
]

export function GuidePage() {
  return (
    <AppShell header={<PublicHeader />}>
      <PageTransition>
        <article className="guide-page">
          <FadeInUp>
            <p className="overline">紙上學習方法</p>
            <h1>科技可以解釋，但不能替孩子思考。</h1>
            <p className="lede">每週教材遵循同一個簡單順序，讓孩子逐漸建立可以帶走的閱讀方法。</p>
          </FadeInUp>

          <StaggerContainer tag="ol" staggerDelay={0.08}>
            {steps.map(([title, detail]) => (
              <StaggerItem key={title} tag="li">
                <h2>{title}</h2>
                <p>{detail}</p>
              </StaggerItem>
            ))}
          </StaggerContainer>

          <FadeInUp delay={0.15}>
            <aside>
              <strong>拍照詢問前，先遮住姓名、學校、班級與其他個資。</strong>
            </aside>
          </FadeInUp>

          <section id="study-desk" className="guide-study-desk" aria-labelledby="study-desk-guide-heading" style={{ marginTop: '2.5rem', paddingTop: '2rem', borderTop: '1px solid rgba(23, 63, 53, 0.14)' }}>
            <p className="overline">怎麼給孩子寫？</p>
            <h2 id="study-desk-guide-heading">不用幫孩子註冊帳號，只要選一種順手的方式</h2>
            <p className="lede">教材與題目只有一份，網頁作答或印出紙本隨時可切換，不需要重複設定。</p>
            <ol style={{ marginTop: '1rem', display: 'grid', gap: '0.85rem' }}>
              <li>
                <strong>方式一：直接在家長手機或電腦上寫（預設）</strong>
                <p>家長登入後打開「本週教材」，就能直接交給孩子閱讀與作答；若習慣用紙筆，也能隨時下載學生 PDF 列印，寫完再於網頁底部點「孩子是用列印紙本寫的」記錄完成。</p>
              </li>
              <li>
                <strong>方式二：孩子有自己的手機或平板？開啟「孩子專屬書桌」</strong>
                <p>在總覽點「傳給孩子自己寫」（或到「孩子資料 → 孩子專屬書桌」），系統會產生一條免登入的專屬連結。孩子打開就能寫、自動存檔，但看不到家長解答本、回饋或帳務。</p>
              </li>
              <li>
                <strong>交卷後爸媽立刻收到通知</strong>
                <p>孩子在專屬書桌交卷後，系統會透過 LINE 推播完成報告，家長登入後台也能看到即時作答進度與「建議一起看」的題目提醒。</p>
              </li>
            </ol>
          </section>
        </article>
      </PageTransition>
      <PublicFooter />
    </AppShell>
  )
}
