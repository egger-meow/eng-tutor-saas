import { handleInternalLink } from '../../app/use-route'
import { trackFreeTrialClick, trackSampleClick } from '../../lib/analytics'
import type { EnrollmentCta } from '../../lib/enrollment'
import './FamilyWalkthrough.css'

export function FamilyWalkthrough({ cta }: { cta: EnrollmentCta }) {
  return (
    <div id="walkthrough" className="family-tour">
      <p className="overline">使用流程</p>
      <h2 id="onboarding-section-title">{cta.isWaitlist ? '新生候補，舊生照常登入。' : '先從認識孩子開始。'}</h2>
      {!cta.isWaitlist && (
        <p>填好資料並登入後，等教材準備好，把書桌連結傳給孩子。孩子點開就能作答，不用另外註冊。</p>
      )}
      <div className="tour-actions">
        {cta.isWaitlist && <a className="button" href={cta.href} onClick={event => { trackFreeTrialClick('walkthrough'); handleInternalLink(event) }}>{cta.label} →</a>}
        <a className="tour-checkup" href="/checkup" onClick={event => { trackSampleClick('tour_checkup_cta'); handleInternalLink(event) }}>不確定程度？先做 3 分鐘弱點體檢</a>
      </div>
      {!cta.isWaitlist && <p className="onboarding-trial-note">免綁卡、不自動扣款。第一份教材不用在七天內做完。</p>}
    </div>
  )
}
