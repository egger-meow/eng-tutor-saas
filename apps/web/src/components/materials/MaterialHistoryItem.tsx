import { parentLearningCopy } from '../../lib/parent-learning-copy'
import { MaterialFeedbackPanel } from '../feedback/MaterialFeedbackPanel'
import { MaterialProgressProvider, useMaterialProgress } from './MaterialProgress'
import { MaterialActions } from './MaterialActions'
import { isMaterialReleased, readGenerationSummary, type Material } from '../../lib/materials'

type MaterialHistoryItemProps = { material: Material; childName: string; onFeedbackSaved: () => void }

export function MaterialHistoryItem({ material, childName, onFeedbackSaved }: MaterialHistoryItemProps) {
  return <MaterialProgressProvider key={material.id} materialId={material.id}><MaterialHistoryContent material={material} childName={childName} onFeedbackSaved={onFeedbackSaved} /></MaterialProgressProvider>
}

function MaterialHistoryContent({ material, childName, onFeedbackSaved }: MaterialHistoryItemProps) {
  const progress = useMaterialProgress(material.id)
  const summary = readGenerationSummary(material.generation_summary)
  const released = isMaterialReleased(material)
  return (
    <article className="material-history-item">
      <div className="material-heading">
        <div>
          <p className="overline">{material.material_week}</p>
          <h3>{summary.title ?? '英文教材'}</h3>
        </div>
        <span className="revision">第 {material.revision} 版</span>
      </div>
      {summary.learningAdjustmentSummary && <p className="muted">{parentLearningCopy(summary.learningAdjustmentSummary)}</p>}
      <MaterialActions material={material} childName={childName} showPreviewLink={true} />
      {released && !progress.loading && !progress.failed && (progress.submission || material.answer_unlock_requires_submission === false) && <MaterialFeedbackPanel material={material} onSaved={onFeedbackSaved} />}
    </article>
  )
}
