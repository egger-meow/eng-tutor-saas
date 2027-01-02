import { rememberHeading } from '../../lib/material-heading'
import { handleInternalLink } from '../../app/use-route'
import { useMaterialProgress } from './MaterialProgress'

export function MaterialLearningStatus({ materialId, dashboard, children, title }: { title?: string | null; materialId: string; dashboard?: boolean; children?: React.ReactNode }) {
  const { loading, failed, started, submission, retry } = useMaterialProgress(materialId)
  const flaggedCount = submission?.flagged_question_ids?.length ?? 0
  const isDeskSubmit = submission?.submitted_via === 'study_desk'

  const label = loading ? '正在確認學習進度…' : failed ? '進度暫時無法確認，仍可開啟教材'
    : submission ? submission.next_request_status === 'failed' || submission.next_request_status === 'canceled'
      ? '已交卷 ✓ · 下一份未完成，請聯絡我們協助恢復'
      : submission.next_requested ? '已交卷 ✓ · 已申請下一份' : '已交卷 ✓'
    : started ? '作答中（草稿已保存）' : '今天先讀 10 分鐘'
  const action = loading || failed ? '開啟教材'
    : dashboard && submission?.next_requested && ['claimed', 'pending'].includes(submission.next_request_status ?? '') ? '查看製作進度'
    : dashboard && submission && !submission.next_requested && submission.can_request_next === true ? '準備下一份教材'
    : dashboard && submission && !submission.next_requested && submission.can_request_next === false ? '查看成果與下一份學習建議'
    : dashboard && !submission && started ? '查看學習進度'
    : dashboard && !submission ? null
    : submission ? submission.next_requested ? '複習教材' : '看結果與下一步'
    : started ? '查看學習進度' : null

  return (
    <>
      <p className="muted" role="status" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
        <span>{label}</span>
        {isDeskSubmit && <span className="desk-submit-badge">書桌交卷</span>}
        {flaggedCount > 0 && <span className="desk-flagged-badge">有 {flaggedCount} 題建議一起看</span>}
        {failed && <button type="button" className="button-link text-link" onClick={retry}>重試進度</button>}
      </p>
      {children}
      <div className="material-actions">
        {action && (
        <a className={dashboard && !loading && !failed && !started ? 'button button-secondary' : 'button button-primary'} href={`/materials/${materialId}${submission && (dashboard || !submission.next_requested) ? '#results' : ''}`} onClick={event => { rememberHeading(materialId, title); handleInternalLink(event) }}>{action}</a>)}
        {!submission && <a className="button button-secondary" href={`/materials/${materialId}?view=preview`} onClick={event => { rememberHeading(materialId, title); handleInternalLink(event) }}>家長預覽教材</a>}
      </div>
    </>
  )
}
