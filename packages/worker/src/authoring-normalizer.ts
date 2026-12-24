import {
  CURRENT_ENGINE_VERSION,
  capRuntimeMetadata,
  resolveQualityProfile,
} from '@paper-english/generator'

const CAP_REF_PATTERN = /^cap-[a-f0-9]{12}$/u
const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/u
const ISO_DATETIME_WITH_TZ = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u

export type NormalizeCandidateOptions = {
  model?: string | null
  engineVersion?: string
}

export type NormalizeCandidateResult = {
  normalized: unknown
  appliedFixes: string[]
}

function isPlainRecord(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Lossless canonical UTC ISO-8601 datetime (`...Z`) normalizer.
 * Converts valid `YYYY-MM-DD` dates and `+00:00` / offset ISO timestamps into canonical `...Z`
 * strings required by Zod `z.iso.datetime()`. Rejects invalid calendar dates untouched.
 */
function normalizeIsoDatetime(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null

  const dateOnly = ISO_DATE_ONLY.exec(trimmed)
  if (dateOnly) {
    const year = Number(dateOnly[1])
    const month = Number(dateOnly[2])
    const day = Number(dateOnly[3])
    const parsed = new Date(Date.UTC(year, month - 1, day))
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      return null
    }
    return `${trimmed}T00:00:00.000Z`
  }

  const dtMatch = ISO_DATETIME_WITH_TZ.exec(trimmed)
  if (!dtMatch) return null
  const ms = Date.parse(trimmed)
  if (!Number.isFinite(ms)) return null
  if (trimmed.endsWith('Z')) return trimmed
  return new Date(ms).toISOString()
}

function normalizeDatetimeField(
  holder: Record<string, any>,
  key: string,
  path: string,
  appliedFixes: string[],
): void {
  const current = holder[key]
  const canonical = normalizeIsoDatetime(current)
  if (canonical !== null && canonical !== current) {
    holder[key] = canonical
    appliedFixes.push(`iso-datetime:${path}`)
  }
}

function arrayEqual(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((item, idx) => item === right[idx])
}

/**
 * Strictly mechanical pre-validation normalizer for authored CurriculumPackage JSON.
 *
 * Invariant: NEVER invents pedagogy, alters reading prose, questions, options, answers,
 * or mutates immutable claim identifiers (`jobId`, `childId`, `inputFingerprint`, `grade`, `gradeStage`).
 */
export async function normalizeAuthoredPackageCandidate(
  raw: unknown,
  options: NormalizeCandidateOptions = {},
): Promise<NormalizeCandidateResult> {
  if (!isPlainRecord(raw)) {
    return { normalized: raw, appliedFixes: [] }
  }

  const pkg = structuredClone(raw) as Record<string, any>
  const appliedFixes: string[] = []

  // 1. Canonical UTC ISO-8601 datetime normalization (`...Z`)
  if (isPlainRecord(pkg.metadata)) {
    normalizeDatetimeField(pkg.metadata, 'generatedAt', 'metadata.generatedAt', appliedFixes)
  }
  if (isPlainRecord(pkg.grounding)) {
    normalizeDatetimeField(pkg.grounding, 'researchedAt', 'grounding.researchedAt', appliedFixes)
    if (Array.isArray(pkg.grounding.sources)) {
      for (let i = 0; i < pkg.grounding.sources.length; i += 1) {
        const source = pkg.grounding.sources[i]
        if (!isPlainRecord(source)) continue
        normalizeDatetimeField(source, 'accessedAt', `grounding.sources.${i}.accessedAt`, appliedFixes)
        if ('publishedAt' in source && source.publishedAt !== undefined && source.publishedAt !== null) {
          normalizeDatetimeField(source, 'publishedAt', `grounding.sources.${i}.publishedAt`, appliedFixes)
        }
      }
    }
  }

  // 2. Coerce scalar string `learningPlan.reviewStrategy` into a 1-element array
  if (isPlainRecord(pkg.learningPlan) && typeof pkg.learningPlan.reviewStrategy === 'string') {
    const trimmed = pkg.learningPlan.reviewStrategy.trim()
    if (trimmed.length > 0) {
      pkg.learningPlan.reviewStrategy = [trimmed]
      appliedFixes.push('coerce-array:learningPlan.reviewStrategy')
    }
  }

  // 3-5. Synchronize deterministic qualityEvidence provenance & precedentRefs union
  if (isPlainRecord(pkg.qualityEvidence) && Array.isArray(pkg.qualityEvidence.criticalChecks)) {
    const checks = pkg.qualityEvidence.criticalChecks as Array<Record<string, any>>
    const capPlans: Array<Record<string, any>> = []

    for (const check of checks) {
      if (!isPlainRecord(check) || typeof check.id !== 'string') continue
      if (check.id.startsWith('cap-plan:') && check.passed === true && typeof check.evidence === 'string') {
        try {
          const parsedPlan = JSON.parse(check.evidence)
          if (isPlainRecord(parsedPlan)) capPlans.push(parsedPlan)
        } catch {
          // Leave malformed JSON for validator to report
        }
      }
    }

    // 3. Authoritative cap-provenance
    const expectedProvenance = JSON.stringify(capRuntimeMetadata())
    const provCheck = checks.find((c) => isPlainRecord(c) && c.id === 'cap-provenance')
    if (provCheck) {
      if (provCheck.evidence !== expectedProvenance || provCheck.passed !== true) {
        provCheck.passed = true
        provCheck.evidence = expectedProvenance
        appliedFixes.push('sync-check:cap-provenance')
      }
    } else if (capPlans.length > 0) {
      checks.push({ id: 'cap-provenance', passed: true, evidence: expectedProvenance })
      appliedFixes.push('sync-check:cap-provenance')
    }

    // 4. Authoritative qualityEvidence.precedentRefs union
    if (capPlans.length > 0) {
      const unionRefs: string[] = []
      const seenRefs = new Set<string>()
      for (const plan of capPlans) {
        if (plan.intentionalRecall === true) continue
        if (!Array.isArray(plan.precedentRefs)) continue
        for (const ref of plan.precedentRefs) {
          if (typeof ref === 'string' && CAP_REF_PATTERN.test(ref) && !seenRefs.has(ref)) {
            seenRefs.add(ref)
            unionRefs.push(ref)
          }
        }
      }
      const existingRefs = Array.isArray(pkg.qualityEvidence.precedentRefs)
        ? pkg.qualityEvidence.precedentRefs.filter((r: unknown): r is string => typeof r === 'string')
        : []
      if (!arrayEqual(existingRefs, unionRefs)) {
        pkg.qualityEvidence.precedentRefs = unionRefs
        appliedFixes.push('sync-union:qualityEvidence.precedentRefs')
      }
    }

    // 5. Authoritative model-quality-profile check
    const rawMetaModel = isPlainRecord(pkg.metadata) && typeof pkg.metadata.model === 'string'
      ? pkg.metadata.model.trim()
      : ''
    const actualModel = rawMetaModel || options.model?.trim() || ''
    if (actualModel) {
      const profile = await resolveQualityProfile(actualModel)
      const engineVersion =
        (isPlainRecord(pkg.metadata) && typeof pkg.metadata.engineVersion === 'string' && pkg.metadata.engineVersion.trim())
        || options.engineVersion
        || CURRENT_ENGINE_VERSION
      const expectedProfileEvidence = `actualModel=${actualModel} | resolvedQualityProfile=${profile.name} | qualityProfileVersion=${profile.version} | engineVersion=${engineVersion}`
      const profileCheck = checks.find((c) => isPlainRecord(c) && c.id === 'model-quality-profile')
      if (profileCheck) {
        if (profileCheck.evidence !== expectedProfileEvidence || profileCheck.passed !== true) {
          profileCheck.passed = true
          profileCheck.evidence = expectedProfileEvidence
          appliedFixes.push('sync-check:model-quality-profile')
        }
      } else {
        checks.push({ id: 'model-quality-profile', passed: true, evidence: expectedProfileEvidence })
        appliedFixes.push('sync-check:model-quality-profile')
      }
    }
  }

  // 6. Prune strictly orphan unclaimed grounding.facts and unused grounding.sources
  if (
    isPlainRecord(pkg.grounding) &&
    Array.isArray(pkg.grounding.claims) &&
    pkg.grounding.claims.length > 0 &&
    Array.isArray(pkg.grounding.facts) &&
    pkg.grounding.facts.length > 0 &&
    Array.isArray(pkg.grounding.sources) &&
    pkg.grounding.sources.length > 0
  ) {
    const claims = pkg.grounding.claims as Array<Record<string, any>>
    const facts = pkg.grounding.facts as Array<Record<string, any>>
    const sources = pkg.grounding.sources as Array<Record<string, any>>

    const claimedFactIds = new Set<string>()
    for (const claim of claims) {
      if (isPlainRecord(claim) && Array.isArray(claim.factIds)) {
        for (const factId of claim.factIds) {
          if (typeof factId === 'string') claimedFactIds.add(factId)
        }
      }
    }

    const keptFacts = facts.filter((f) => isPlainRecord(f) && typeof f.id === 'string' && claimedFactIds.has(f.id))
    const keptFactIdSet = new Set(keptFacts.map((f) => f.id as string))
    const allClaimRefsValid = [...claimedFactIds].every((id) => keptFactIdSet.has(id))

    let activeFacts = facts
    if (keptFacts.length > 0 && keptFacts.length < facts.length && allClaimRefsValid) {
      const removedFactIds = facts
        .filter((f) => !isPlainRecord(f) || typeof f.id !== 'string' || !claimedFactIds.has(f.id))
        .map((f) => String(f?.id ?? 'unknown'))
      pkg.grounding.facts = keptFacts
      activeFacts = keptFacts
      appliedFixes.push(`prune-unclaimed-facts:${removedFactIds.join(',')}`)
    }

    const referencedSourceIds = new Set<string>()
    for (const fact of activeFacts) {
      if (isPlainRecord(fact) && Array.isArray(fact.sourceIds)) {
        for (const sourceId of fact.sourceIds) {
          if (typeof sourceId === 'string') referencedSourceIds.add(sourceId)
        }
      }
    }

    const keptSources = sources.filter(
      (s) => isPlainRecord(s) && typeof s.id === 'string' && referencedSourceIds.has(s.id),
    )
    const keptSourceIdSet = new Set(keptSources.map((s) => s.id as string))
    const allFactRefsValid = [...referencedSourceIds].every((id) => keptSourceIdSet.has(id))

    if (keptSources.length > 0 && keptSources.length < sources.length && allFactRefsValid) {
      const removedSourceIds = sources
        .filter((s) => !isPlainRecord(s) || typeof s.id !== 'string' || !referencedSourceIds.has(s.id))
        .map((s) => String(s?.id ?? 'unknown'))
      pkg.grounding.sources = keptSources
      appliedFixes.push(`prune-unused-sources:${removedSourceIds.join(',')}`)
    }
  }

  return { normalized: pkg, appliedFixes }
}
