import { handleInternalLink } from '../../app/use-route'
import { trackFreeTrialClick, trackSampleClick } from '../../lib/analytics'
import type { EnrollmentCta } from '../../lib/enrollment'
import './FamilyWalkthrough.css'

const steps = [
  ['填資料', '填寫一位孩子的學習狀況、興趣和時間。'],
  ['登入', '選擇 LINE、Google 或 Email 登入。'],
  ['分享', '教材準備好後，分享書桌連結給孩子作答。'],
  ['交卷', '一起看解析和 AI 建議，也能補充觀察。'],
  ['再練', '訂閱後申請下一份，針對卡住的地方換題再練。'],
] as const

export function FamilyWalkthrough({ cta }: { cta: EnrollmentCta }) {
  return (
    <div id="walkthrough" className="family-tour">
      <p className="overline">使用流程</p>
      <h2 id="onboarding-section-title">{cta.isWaitlist ? '新生候補，舊生照常登入。' : '先從認識孩子開始。'}</h2>
      {!cta.isWaitlist && (
        <ol>
          {steps.map(([title, detail], i) => (
            <li key={title}><span aria-hidden="true">{i + 1}</span><strong>{title}</strong>{detail}</li>
          ))}
        </ol>
      )}
      <div className="tour-actions">
        <a className="button" href={cta.isWaitlist ? cta.href : '/#onboarding'} onClick={event => { trackFreeTrialClick('walkthrough'); handleInternalLink(event) }}>{cta.label} →</a>
        <a className="tour-checkup" href="/checkup" onClick={event => { trackSampleClick('tour_checkup_cta'); handleInternalLink(event) }}>不確定程度？先做 3 分鐘弱點體檢</a>
      </div>
      {!cta.isWaitlist && <p className="onboarding-trial-note">第一週免費體驗，喜歡再訂閱，免綁卡、不自動扣款。第一份教材不用在七天內做完。</p>}
    </div>
  )
}
