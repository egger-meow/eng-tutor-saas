import { AppShell } from '../components/layout/AppShell'
import { PublicFooter } from '../components/layout/PublicFooter'
import { PublicHeader } from '../components/layout/PublicHeader'
import { PageTransition } from '../components/motion/PageTransition'
import { StudyDeskFlow } from '../components/public/StudyDeskFlow'

const steps = [
  ['先完整讀一次', '先理解大意，不要一看到生字就停下來。'],
  ['記下不懂的字', '先從前後句猜意思，再查證。把常遇到的生字和原句記進單字本。'],
  ['獨立完成題目', '自己選答案，回到文章找支持你的句子。提交後再對答案。'],
  ['分類錯誤原因', '分清楚是單字、文法、閱讀策略，還是粗心。'],
  ['還不懂時，可以請 AI 解釋', '試著問「我選 B，為什麼 C 更合適？」用自己的話說一次，再做一道類似題。拍照只拍題目，先遮住姓名、學校和其他個資。'],
]

export function GuidePage() {
  return (
    <AppShell header={<PublicHeader />}>
      <PageTransition>
        <StudyDeskFlow guide />
        <article className="guide-page">
          <h2>寫完一篇，怎麼找出卡住的地方？</h2>
          <ol>
            {steps.map(([title, detail]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{detail}</p>
              </li>
            ))}
          </ol>
          <aside>
            <strong>家長可以在交卷後補充觀察</strong>
            <p>一起看錯題，再到家長回饋寫一句，例如「故事看得懂，但常把兩個選項搞混」。</p>
          </aside>
        </article>
      </PageTransition>
      <PublicFooter />
    </AppShell>
  )
}
