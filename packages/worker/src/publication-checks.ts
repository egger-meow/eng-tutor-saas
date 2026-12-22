import { auditForPublication, type CurriculumPackage, type CurriculumValidationResult } from '@paper-english/generator'
import type { CurriculumFailureEvidence } from './pipeline.js'

type PublicationContext = {
  child?: unknown
  profile?: unknown
  vocabularyCapsule?: unknown
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function progressionSet(capsule: Record<string, unknown> | undefined, keys: string[]): Set<string> {
  return new Set(keys.flatMap((key) => stringArray(capsule?.[key])))
}

/** Context-aware publish gate: keep only machine-provable week-over-week integrity here. */
export function forwardProgressionIssues(pkg: CurriculumPackage, context: PublicationContext): CurriculumFailureEvidence['findings'] {
  const findings: CurriculumFailureEvidence['findings'] = []
  const vocabCapsule = context.vocabularyCapsule as Record<string, unknown> | undefined
  const knownVocabulary = progressionSet(vocabCapsule, ['dueForReview', 'weakRecent', 'uncertain', 'recentlyMastered'])
  const introduced = new Set(pkg.trackingDelta.introducedVocabularyIds)
  const reviewed = new Set(pkg.trackingDelta.reviewedVocabularyIds)

  for (const item of pkg.studentLesson.vocabulary) {
    const wasExposed = knownVocabulary.has(item.id)
    if (wasExposed && (item.status === 'new' || item.status === 'extension')) {
      findings.push({ source: 'validation', dimension: 'forward-progression', path: `studentLesson.vocabulary.${item.id}`, message: `Previously exposed vocabulary "${item.word}" cannot be labeled new or consume the new-word quota.` })
    }
    if ((item.status === 'new' || item.status === 'extension') && !introduced.has(item.id)) {
      findings.push({ source: 'validation', dimension: 'forward-progression', path: 'trackingDelta.introducedVocabularyIds', message: `New vocabulary card "${item.word}" is missing from introducedVocabularyIds.` })
    }
    if ((item.status === 'review' || item.status === 'repeated-miss') && !reviewed.has(item.id)) {
      findings.push({ source: 'validation', dimension: 'forward-progression', path: 'trackingDelta.reviewedVocabularyIds', message: `Review vocabulary card "${item.word}" is missing from reviewedVocabularyIds.` })
    }
    // Review timing is semantic Author/Critic work; exposure/status consistency is objective.
    if ((item.status === 'review' || item.status === 'repeated-miss') && knownVocabulary.size > 0 && !wasExposed) {
      findings.push({ source: 'validation', dimension: 'forward-progression', path: `studentLesson.vocabulary.${item.id}`, message: `Review vocabulary "${item.word}" must have been previously exposed before it can be labeled review.` })
    }
  }
  for (const id of introduced) {
    if (knownVocabulary.has(id)) {
      findings.push({ source: 'validation', dimension: 'forward-progression', path: 'trackingDelta.introducedVocabularyIds', message: `Previously exposed vocabulary ID "${id}" cannot consume the new-word quota.` })
    }
  }

  // Whether previously exposed grammar deserves to become primary again depends on feedback,
  // failure evidence, prerequisites, and learner fit. Those are semantic judgments owned by
  // Author/Critic, not deterministic Finisher rejection rules.
  return findings
}

/** Run the same claim-dependent checks against the normalized package on both sides of submission. */
export function publicationFindings(
  parsed: Extract<CurriculumValidationResult, { success: true }>,
  context: PublicationContext,
): CurriculumFailureEvidence['findings'] {
  const pkg = parsed.curriculumPackage
  const child = context.child as { grade?: unknown; gradeStage?: unknown } | undefined
  const identityFindings: CurriculumFailureEvidence['findings'] = []
  const expectedGrade = child?.grade
  const expectedGradeStage = child?.gradeStage
  if (typeof expectedGrade === 'number' && pkg.metadata.grade !== expectedGrade) {
    identityFindings.push({
      source: 'validation',
      dimension: 'claim-identity',
      path: 'metadata.grade',
      message: 'METADATA_GRADE_MISMATCH: expected immutable claim grade ' + expectedGrade + ', got ' + pkg.metadata.grade,
    })
  }
  if (typeof expectedGradeStage === 'string' && expectedGradeStage && pkg.metadata.gradeStage !== expectedGradeStage) {
    identityFindings.push({
      source: 'validation',
      dimension: 'claim-identity',
      path: 'metadata.gradeStage',
      message: 'METADATA_GRADE_STAGE_MISMATCH: expected immutable claim gradeStage ' + expectedGradeStage + ', got ' + pkg.metadata.gradeStage,
    })
  }
  if (identityFindings.length) return identityFindings
  const progression = forwardProgressionIssues(pkg, context)
  if (progression.length) return progression

  const minutes = (context.profile as { weekly_minutes?: unknown } | undefined)?.weekly_minutes
  const audit = auditForPublication(parsed, typeof minutes === 'number' ? minutes : undefined)
  return audit.findings
    .filter(finding => finding.severity === 'critical')
    .map(({ dimension, message }) => ({ source: 'audit', dimension, message }))
}
