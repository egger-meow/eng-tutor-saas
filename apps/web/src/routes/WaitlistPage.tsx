import { useContext } from 'react'
import { ParentSession } from '../components/layout/ParentSession'
import { EmailAuthPanel } from '../components/auth/EmailAuthPanel'
import { AppShell } from '../components/layout/AppShell'
import { PublicHeader } from '../components/layout/PublicHeader'
import { getEnrollmentCta, useEnrollmentState } from '../lib/enrollment'
import { handleInternalLink } from '../app/use-route'

export function WaitlistPage() {
  const signedIn = useContext(ParentSession)
  const { state, error } = useEnrollmentState()
  const waiting = getEnrollmentCta(state, error).isWaitlist
  const heading = error ? '暫時無法確認名額' : !state ? '正在確認名額…'
    : state.status === 'closed' ? '目前暫停招生' : waiting ? '目前名額已滿' : '目前開放申請'
  return (
    <AppShell header={<PublicHeader hideTrial enrollment={state} enrollmentError={error} />}>
      <section className="auth-entry">
        <p className="eyebrow">新學員名額</p>
        <h1 aria-live="polite">{heading}</h1>
        {error && <button type="button" className="button" onClick={() => window.location.reload()}>重新確認名額</button>}
        {state && <>
          <p className="lede">{waiting
            ? '建立孩子的學習檔案即可登記候補，不會收費。有名額時會以 Email 通知你。'
            : '填寫孩子資料後即可申請第一份免費教材，不需綁卡。'}</p>
          {signedIn || !waiting
            ? <a className="button" href={signedIn ? '/children/new' : '/#onboarding'} onClick={handleInternalLink}>填寫孩子資料</a>
            : <EmailAuthPanel title="登入或建立家長帳號" description="登入後，選擇「新增孩子」並填完資料，才會完成候補登記。" />}
        </>}
      </section>
    </AppShell>
  )
}
