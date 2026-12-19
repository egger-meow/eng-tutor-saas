import type { LearningLibrarySummary } from '../../lib/learning-library'

const CYCLE_SIZE = 4

export function MonthlyGrowthSnapshotCard({ summary }: { summary: LearningLibrarySummary }) {
  const totalPackets = summary.totalWeeks
  const totalMastered =
    summary.vocabulary.evidenceMastered +
    summary.grammar.evidenceMastered +
    summary.communication.evidenceMastered
  const totalExposed =
    summary.vocabulary.exposed +
    summary.grammar.exposed +
    summary.communication.exposed
  const totalReviewing =
    (summary.vocabulary.reviewing ?? 0) +
    (summary.grammar.reviewing ?? 0) +
    (summary.communication.reviewing ?? 0)

  const completedCycles = Math.floor(totalPackets / CYCLE_SIZE)
  const cycleProgress = totalPackets % CYCLE_SIZE
  const cycleDisplayCount = totalPackets > 0 && cycleProgress === 0 ? CYCLE_SIZE : cycleProgress

  if (totalPackets <= 0 && totalMastered <= 0 && totalExposed <= 0) {
    return null
  }

  return (
    <section className="monthly-growth-card" aria-label="每 4 份學習成長快照">
      <div className="monthly-growth-header">
        <div>
          <p className="overline">成長里程碑 · 每 {CYCLE_SIZE} 份小結</p>
          <h3>
            {completedCycles > 0 && cycleProgress === 0
              ? `太棒了！已完成第 ${completedCycles} 個學習週期（${totalPackets} 份）`
              : `本週期進度 ${cycleDisplayCount} / ${CYCLE_SIZE} 份`}
          </h3>
        </div>
        {summary.readingTrajectory?.label && (
          <span className="monthly-growth-tag">閱讀：{summary.readingTrajectory.label}</span>
        )}
      </div>

      <div
        className="monthly-growth-bar"
        role="progressbar"
        aria-valuenow={cycleDisplayCount}
        aria-valuemin={0}
        aria-valuemax={CYCLE_SIZE}
        aria-label={`本週期已完成 ${cycleDisplayCount} 份，目標 ${CYCLE_SIZE} 份`}
      >
        <div
          className="monthly-growth-bar-fill"
          style={{ width: `${Math.min(100, (cycleDisplayCount / CYCLE_SIZE) * 100)}%` }}
        />
      </div>

      <div className="monthly-growth-metrics">
        <div className="monthly-growth-metric">
          <strong className="metric-val">{totalPackets}</strong>
          <span className="metric-label">累積教材份數</span>
        </div>
        <div className="monthly-growth-metric">
          <strong className="metric-val is-mastered">{totalMastered}</strong>
          <span className="metric-label">有證據的掌握</span>
        </div>
        <div className="monthly-growth-metric">
          <strong className="metric-val">{totalExposed}</strong>
          <span className="metric-label">已接觸重點</span>
        </div>
        <div className="monthly-growth-metric">
          <strong className="metric-val is-review">{totalReviewing}</strong>
          <span className="metric-label">待複習補強</span>
        </div>
      </div>
    </section>
  )
}
