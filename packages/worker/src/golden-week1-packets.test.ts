import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  CURRENT_ENGINE_VERSION,
  CURRENT_PDF_RENDERER_VERSION,
  CURRENT_PROMPT_VERSION,
  CURRENT_RELEASE_ID,
  CURRENT_SCHEMA_VERSION,
  CURRENT_WORKER_VERSION,
  auditCurriculumPackageForFinisher,
  findForbiddenPersonalizationJargon,
  validateCurriculumPackageForFinisher,
  type CurriculumPackage,
} from '@paper-english/generator'
import {
  loadLocalGoldenPackets,
  type GoldenInterestCluster,
  type GoldenLevelTier,
} from './golden-week1-library.js'

const GOLDEN_LIBRARY_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../../content/golden-week1')

const TIER_TARGET_MINUTES: Readonly<Record<GoldenLevelTier, number>> = {
  support: 45,
  standard: 60,
  challenge: 65,
}

const INTERNAL_LEAK_PATTERNS = [
  /\bfact-box\b/iu,
  /\bcap-plan:/iu,
  /\bq1_/iu,
]

function collectStudentAndParentProse(pkg: CurriculumPackage): string[] {
  const texts: string[] = []
  const push = (value: unknown) => {
    if (typeof value === 'string' && value.length > 0) texts.push(value)
  }
  const lesson = pkg.studentLesson

  push(pkg.metadata.title)
  push(lesson.opening.howToUseZh)
  for (const goal of lesson.opening.goalsZh ?? []) push(goal)
  if ('activity' in lesson.opening) {
    const act = lesson.opening.activity
    if ('titleZh' in act) push(act.titleZh)
    if ('prompt' in act) push(act.prompt)
    if ('noticeZh' in act) push(act.noticeZh)
    if ('purposeZh' in act) push(act.purposeZh)
  } else if ('warmUp' in lesson.opening) {
    push(lesson.opening.warmUp)
  }

  push(lesson.reading.title)
  for (const block of lesson.reading.blocks) {
    if ('text' in block) push(block.text)
    if ('captionZh' in block) push(block.captionZh)
  }

  for (const vocab of lesson.vocabulary) {
    push(vocab.word)
    push(vocab.meaningZh)
    if ('exampleSentence' in vocab) push(vocab.exampleSentence)
    if ('exampleTranslationZh' in vocab) push(vocab.exampleTranslationZh)
  }

  for (const inst of lesson.instruction) {
    push(inst.titleZh)
    if ('summaryZh' in inst) push(inst.summaryZh)
    if ('blocks' in inst && Array.isArray(inst.blocks)) {
      for (const b of inst.blocks) {
        if ('textZh' in b) push(b.textZh)
        if ('text' in b) push(b.text)
      }
    }
  }

  for (const stage of lesson.practice) {
    push(stage.titleZh)
    push(stage.instructionsZh)
    push(stage.hintZh)
    for (const q of stage.questions) {
      push(q.prompt)
      for (const opt of q.options ?? []) push(opt)
    }
  }

  for (const sc of lesson.selfCheckZh) push(sc)
  push(lesson.homework.purposeZh)
  for (const q of lesson.homework.questions) {
    push(q.prompt)
    for (const opt of q.options ?? []) push(opt)
  }

  const parentSummary = pkg.parentSummary
  push(parentSummary.focusZh)
  push(parentSummary.completionCheckZh)
  for (const item of parentSummary.observeZh) push(item)
  for (const item of parentSummary.personalizationZh ?? []) push(item)

  return texts
}

function collectParentFacingPersonalizationProse(pkg: CurriculumPackage): string[] {
  const texts: string[] = []
  const push = (value: unknown) => {
    if (typeof value === 'string' && value.length > 0) texts.push(value)
  }

  push(pkg.learnerSnapshot.feedbackSummary)
  push(pkg.learningPlan.personalizationStrategy)

  const parentSummary = pkg.parentSummary
  push(parentSummary.focusZh)
  push(parentSummary.completionCheckZh)
  for (const item of parentSummary.observeZh) push(item)
  for (const item of parentSummary.personalizationZh ?? []) push(item)

  return texts
}

describe('golden-week1 core packet library', () => {
  it('covers all 18 core slots with unique active slugs', async () => {
    const packets = await loadLocalGoldenPackets(GOLDEN_LIBRARY_DIR)
    expect(packets.length).toBeGreaterThanOrEqual(18)

    const slugs = new Set(packets.map((p) => p.slug))
    expect(slugs.size).toBe(packets.length)

    const grades: ReadonlyArray<7 | 8 | 9> = [7, 8, 9]
    const tiers: ReadonlyArray<GoldenLevelTier> = ['support', 'standard', 'challenge']
    const clusters: ReadonlyArray<GoldenInterestCluster> = ['acg_tech', 'sports_life']

    for (const grade of grades) {
      for (const levelTier of tiers) {
        for (const interestCluster of clusters) {
          const matches = packets.filter(
            (p) =>
              p.isActive
              && p.grade === grade
              && p.levelTier === levelTier
              && p.interestCluster === interestCluster,
          )
          expect(
            matches.length,
            `missing active golden packet for G${grade} ${levelTier} ${interestCluster}`,
          ).toBeGreaterThanOrEqual(1)
        }
      }
    }
  })

  it('passes Finisher schema validation, release manifest parity, objective audit, and prose hygiene for every packet', async () => {
    const packets = await loadLocalGoldenPackets(GOLDEN_LIBRARY_DIR)
    expect(packets.length).toBeGreaterThanOrEqual(18)

    for (const packet of packets) {
      const parsed = validateCurriculumPackageForFinisher(packet.canonicalSource)
      expect(
        parsed.success,
        `${packet.slug} failed Finisher validation: ${parsed.success ? '' : parsed.issues.map((i) => `${i.path}: ${i.message}`).join('; ')}`,
      ).toBe(true)
      if (!parsed.success) continue

      const pkg = parsed.curriculumPackage
      const meta = pkg.metadata
      expect(meta.schemaVersion, `${packet.slug} schemaVersion`).toBe(CURRENT_SCHEMA_VERSION)
      expect(meta.releaseId, `${packet.slug} releaseId`).toBe(CURRENT_RELEASE_ID)
      expect(meta.rendererVersion, `${packet.slug} rendererVersion`).toBe(CURRENT_PDF_RENDERER_VERSION)
      expect(meta.engineVersion, `${packet.slug} engineVersion`).toBe(CURRENT_ENGINE_VERSION)
      expect(meta.promptVersion, `${packet.slug} promptVersion`).toBe(CURRENT_PROMPT_VERSION)
      expect(meta.workerVersion, `${packet.slug} workerVersion`).toBe(CURRENT_WORKER_VERSION)
      expect(meta.grade, `${packet.slug} metadata.grade`).toBe(packet.grade)
      expect(meta.gradeStage, `${packet.slug} metadata.gradeStage`).toBe(`grade_${packet.grade}`)

      const audit = auditCurriculumPackageForFinisher(pkg, {
        targetMinutes: packet.targetMinutes ?? TIER_TARGET_MINUTES[packet.levelTier],
      })
      const criticals = audit.findings.filter((f) => f.severity === 'critical')
      expect(
        audit.passed && criticals.length === 0,
        `${packet.slug} failed Finisher audit: ${criticals.map((f) => `[${f.dimension}] ${f.message}`).join('; ')}`,
      ).toBe(true)

      const proseItems = collectStudentAndParentProse(pkg)
      for (const prose of proseItems) {
        for (const leakRe of INTERNAL_LEAK_PATTERNS) {
          expect(
            leakRe.test(prose),
            `${packet.slug} leaked internal identifier matching ${leakRe} in: ${prose}`,
          ).toBe(false)
        }
      }

      for (const prose of collectParentFacingPersonalizationProse(pkg)) {
        const jargon = findForbiddenPersonalizationJargon(prose)
        expect(jargon, `${packet.slug} leaked forbidden jargon "${jargon}" in: ${prose}`).toBeNull()
      }
    }
  }, 30_000)
})

it('keeps the article unchanged while increasing graded practice for each weekly preset', async () => {
  const packets = await loadLocalGoldenPackets(GOLDEN_LIBRARY_DIR)
  const bySlug = new Map(packets.map(packet => [packet.slug, packet]))
  const bases = packets.filter(packet => !packet.targetMinutes && bySlug.has(packet.slug + '-m60'))
  expect(bases.length).toBeGreaterThanOrEqual(36)
  for (const base of bases) {
    const source = base.canonicalSource as unknown as CurriculumPackage
    let count = source.answers.length
    let previous = 0
    for (const target of [60, 90, 120]) {
      const edition = bySlug.get(base.slug + '-m' + target)!
      expect(edition.targetMinutes).toBe(target)
      const pkg = edition.canonicalSource as unknown as CurriculumPackage
      expect(pkg.studentLesson.reading).toEqual(source.studentLesson.reading)
      expect(pkg.metadata.jobId).not.toBe(source.metadata.jobId)
      expect(pkg.learningPlan.estimatedMinutes).toBeGreaterThan(previous)
      expect(pkg.learningPlan.estimatedMinutes).toBeGreaterThanOrEqual(Math.round(target * 0.75))
      expect(pkg.learningPlan.estimatedMinutes).toBeLessThanOrEqual(Math.round(target * 1.15))
      previous = pkg.learningPlan.estimatedMinutes
      const ids = pkg.studentLesson.practice.flatMap(m => m.questions.map(q => q.id))
      ids.push(...pkg.studentLesson.homework.questions.map(q => q.id))
      expect(new Set(ids).size).toBe(ids.length)
      expect(pkg.answers.map(a => a.questionId).sort()).toEqual(ids.sort())
      expect(ids.length).toBeGreaterThan(count)
      count = ids.length
    }
  }
})
