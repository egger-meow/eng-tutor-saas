export type ConceptDiagramInput =
  | { type: 'diagram'; kind: 'timeline'; titleZh: string; items: Array<{ label: string; detail: string }> }
  | { type: 'diagram'; kind: 'compare'; titleZh: string; leftTitle: string; rightTitle: string; rows: Array<{ aspect: string; left: string; right: string }> }
  | { type: 'diagram'; kind: 'process'; titleZh: string; steps: Array<{ step: string; detail?: string }> }
  | { type: 'diagram'; kind: 'stat'; titleZh: string; stats: Array<{ label: string; value: string; barPercent?: number }> }

export function renderConceptDiagramSvg(diagram: ConceptDiagramInput | unknown): string | null
export function conceptDiagramUrl(diagram: ConceptDiagramInput | unknown): string | null
