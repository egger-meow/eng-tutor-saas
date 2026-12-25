import type { ConceptDiagramBlock } from '../../../types/student-material'

const KIND_LABELS: Record<ConceptDiagramBlock['kind'], string> = {
  timeline: 'TIMELINE',
  compare: 'COMPARE',
  process: 'PROCESS',
  stat: 'DATA SNAPSHOT',
}

export function ConceptDiagramView({ diagram }: { diagram: ConceptDiagramBlock }) {
  const kindLabel = KIND_LABELS[diagram.kind] ?? 'DIAGRAM'

  return (
    <figure className={`reading-diagram-card reading-diagram-${diagram.kind}`} aria-label={diagram.titleZh}>
      <figcaption className="diagram-header">
        <span className="diagram-header-kind">{kindLabel}</span>
        <span className="diagram-header-title">{diagram.titleZh}</span>
      </figcaption>

      {diagram.kind === 'timeline' && (
        <ol className="diagram-timeline">
          {(diagram.items ?? []).slice(0, 6).map((item, idx) => (
            <li key={idx} className="diagram-timeline-item">
              <span className="diagram-step-badge" aria-hidden="true">{idx + 1}</span>
              <div className="diagram-timeline-body">
                <strong className="diagram-timeline-label">{item.label}</strong>
                {item.detail && <p className="diagram-timeline-detail">{item.detail}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}

      {diagram.kind === 'compare' && (
        <div className="diagram-compare-wrap">
          <table className="diagram-compare">
            <thead>
              <tr>
                <th scope="col">面向</th>
                <th scope="col" className="diagram-compare-left">{diagram.leftTitle}</th>
                <th scope="col" className="diagram-compare-right">{diagram.rightTitle}</th>
              </tr>
            </thead>
            <tbody>
              {(diagram.rows ?? []).slice(0, 6).map((row, idx) => (
                <tr key={idx}>
                  <th scope="row" data-column="面向">{row.aspect}</th>
                  <td data-column={diagram.leftTitle}>{row.left}</td>
                  <td data-column={diagram.rightTitle}>{row.right}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {diagram.kind === 'process' && (
        <ol className="diagram-process">
          {(diagram.steps ?? []).slice(0, 6).map((item, idx, arr) => (
            <li key={idx} className="diagram-process-item">
              <div className="diagram-process-card">
                <span className="diagram-step-badge" aria-hidden="true">{idx + 1}</span>
                <strong className="diagram-process-step">{item.step}</strong>
                {item.detail && <p className="diagram-process-detail">{item.detail}</p>}
              </div>
              {idx < arr.length - 1 && (
                <span className="diagram-process-arrow" aria-hidden="true" />
              )}
            </li>
          ))}
        </ol>
      )}

      {diagram.kind === 'stat' && (
        <ul className="diagram-stat">
          {(diagram.stats ?? []).slice(0, 6).map((st, idx) => {
            const pct = typeof st.barPercent === 'number'
              ? Math.max(4, Math.min(100, st.barPercent))
              : 65
            const isAlt = idx % 2 === 1
            return (
              <li key={idx} className="diagram-stat-row">
                <span className="diagram-stat-label">{st.label}</span>
                <div className="diagram-stat-bar-track" aria-hidden="true">
                  <div
                    className={`diagram-stat-bar-fill ${isAlt ? 'is-alt' : ''}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <strong className={`diagram-stat-value ${isAlt ? 'is-alt' : ''}`}>{st.value}</strong>
              </li>
            )
          })}
        </ul>
      )}
    </figure>
  )
}
