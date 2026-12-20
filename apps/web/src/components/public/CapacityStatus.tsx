import { navigate } from '../../app/use-route'
import { useEnrollmentState, type EnrollmentState } from '../../lib/enrollment'

export function CapacityStatus({ enrollment: propEnrollment }: { enrollment?: EnrollmentState | null } = {}) {
  const { state: hookState, error } = useEnrollmentState(propEnrollment)
  const state = propEnrollment !== undefined ? propEnrollment : hookState
  if (error) return null
  if (!state) return null
  if (state.status === 'open' && state.remaining > 0) {
    return null
  }
  return (
    <div className="capacity-status status-waitlist">
      <strong>{state.status === 'closed' ? '目前暫停招生' : '目前名額已滿'}</strong>
      <span>目前暫時額滿。可以先建立帳號並填寫孩子的學習資料，不會收費。有名額開放時，我們會寄 Email 通知你，再決定是否訂閱。</span>
      <a className="button button-secondary" href="/waitlist" onClick={(event) => { event.preventDefault(); navigate('/waitlist') }}>登記候補</a>
    </div>
  )
}
