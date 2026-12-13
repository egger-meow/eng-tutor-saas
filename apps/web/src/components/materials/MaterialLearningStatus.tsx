import { handleInternalLink } from '../../app/use-route'
import { useMaterialProgress } from './MaterialProgress'

export function MaterialLearningStatus({ materialId }: { materialId: string }) {
  const { loading, failed, started, submission, retry } = useMaterialProgress(materialId)
  const label = loading ? '正在確認學習進度…' : failed ? '進度暫時無法確認，仍可開啟教材'
    : submission ? submission.next_request_status === 'failed' || submission.next_request_status === 'canceled'
      ? '已提交 · 下一份未完成，請聯絡我們協助恢復'
      : submission.next_requested ? '已提交 · 已申請下一份' : '已提交'
    : started ? '草稿已保存' : '今天先讀 10 分鐘'
  const action = loading || failed ? '開啟教材'
    : submission ? submission.next_requested ? '複習教材' : '看結果與下一步'
    : started ? '繼續作答' : '開始作答'
  return <>
    <p className="muted" role="status">{label} {failed && <button type="button" className="button-link text-link" onClick={retry}>重試進度</button>}</p>
    <div className="material-actions">
      <a className="button button-primary" href={`/materials/${materialId}${submission && !submission.next_requested ? '#results' : ''}`} onClick={handleInternalLink}>{action}</a>
    </div>
  </>
}
