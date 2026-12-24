import { describe, expect, it } from 'vitest'
import { capRuntimeMetadata, CURRENT_ENGINE_VERSION } from '@paper-english/generator'
import { makeValidV24Package } from './authoring-helpers.test.js'
import { normalizeAuthoredPackageCandidate } from './authoring-normalizer.js'

describe('normalizeAuthoredPackageCandidate', () => {
  it('is a no-op on an already-clean canonical package', async () => {
    const pkg = makeValidV24Package('job-1', 'child-1', 'fp-1')
    pkg.metadata.model = 'gpt-5'
    pkg.qualityEvidence.criticalChecks.push({
      id: 'model-quality-profile',
      passed: true,
      evidence: `actualModel=gpt-5 | resolvedQualityProfile=gpt-editorial | qualityProfileVersion=2.1.0 | engineVersion=${CURRENT_ENGINE_VERSION}`,
    })

    const { normalized, appliedFixes } = await normalizeAuthoredPackageCandidate(pkg)
    expect(appliedFixes).toEqual([])
    expect(normalized).toEqual(pkg)
  })

  it('normalizes +00:00 and date-only ISO timestamps, string reviewStrategy, and hallucinated model-quality-profile', async () => {
    const pkg = makeValidV24Package('job-1', 'child-1', 'fp-1') as any
    pkg.metadata.model = 'gemini-helium'
    pkg.metadata.generatedAt = '2026-12-24'
    pkg.grounding.researchedAt = '2026-12-24T18:23:03.554820+00:00'
    pkg.grounding.sources[0].accessedAt = '2026-12-24T18:23:03.554820+00:00'
    pkg.grounding.sources[0].publishedAt = '2019-06-21'
    pkg.learningPlan.reviewStrategy = '本週為第 1 週起始基準，所有核心字彙與句型皆標記為新學。'
    pkg.qualityEvidence.criticalChecks.push({
      id: 'model-quality-profile',
      passed: true,
      evidence: 'actualModel=gemini-helium | resolvedQualityProfile=default | qualityProfileVersion=1.0.0 | engineVersion=2.2.0',
    })

    const snapshot = JSON.stringify(pkg)
    const { normalized, appliedFixes } = await normalizeAuthoredPackageCandidate(pkg)
    const out = normalized as any

    // Does not mutate input
    expect(JSON.stringify(pkg)).toBe(snapshot)

    expect(out.metadata.generatedAt).toBe('2026-12-24T00:00:00.000Z')
    expect(out.grounding.researchedAt).toBe('2026-12-24T18:23:03.554Z')
    expect(out.grounding.sources[0].accessedAt).toBe('2026-12-24T18:23:03.554Z')
    expect(out.grounding.sources[0].publishedAt).toBe('2019-06-21T00:00:00.000Z')
    expect(out.learningPlan.reviewStrategy).toEqual([
      '本週為第 1 週起始基準，所有核心字彙與句型皆標記為新學。',
    ])
    expect(
      out.qualityEvidence.criticalChecks.find((c: any) => c.id === 'model-quality-profile')?.evidence,
    ).toBe(`actualModel=gemini-helium | resolvedQualityProfile=gemini-3.7-flash | qualityProfileVersion=2.1.0 | engineVersion=${CURRENT_ENGINE_VERSION}`)

    expect(appliedFixes).toEqual(
      expect.arrayContaining([
        'iso-datetime:metadata.generatedAt',
        'iso-datetime:grounding.researchedAt',
        'iso-datetime:grounding.sources.0.accessedAt',
        'iso-datetime:grounding.sources.0.publishedAt',
        'coerce-array:learningPlan.reviewStrategy',
        'sync-check:model-quality-profile',
      ]),
    )
  })

  it('syncs cap-provenance and qualityEvidence.precedentRefs union from cap-plan checks', async () => {
    const pkg = makeValidV24Package('job-1', 'child-1', 'fp-1') as any
    pkg.qualityEvidence.precedentRefs = []
    const provCheck = pkg.qualityEvidence.criticalChecks.find((c: any) => c.id === 'cap-provenance')
    provCheck.evidence = '{"stale":true}'

    const { normalized, appliedFixes } = await normalizeAuthoredPackageCandidate(pkg)
    const out = normalized as any

    expect(
      out.qualityEvidence.criticalChecks.find((c: any) => c.id === 'cap-provenance')?.evidence,
    ).toBe(JSON.stringify(capRuntimeMetadata()))
    expect(out.qualityEvidence.precedentRefs).toEqual(['cap-ea8d068eb1d8'])
    expect(appliedFixes).toContain('sync-check:cap-provenance')
    expect(appliedFixes).toContain('sync-union:qualityEvidence.precedentRefs')
  })

  it('prunes strictly orphan unclaimed grounding.facts and unused grounding.sources without hiding broken claims', async () => {
    const pkg = makeValidV24Package('job-1', 'child-1', 'fp-1') as any
    pkg.grounding.sources.push({
      id: 'src-collective-2023',
      url: 'https://example.com/collective',
      title: 'Collective AI',
      publisher: 'Anthropic',
      publishedAt: '2023-10-17T00:00:00.000Z',
      accessedAt: '2026-12-24T18:20:00.000Z',
    })
    pkg.grounding.facts.push({
      id: 'fact-collective-2023',
      text: 'In October 2023 Anthropic experimented with Collective Constitutional AI.',
      sourceIds: ['src-collective-2023'],
      classification: 'fact',
    })

    const { normalized, appliedFixes } = await normalizeAuthoredPackageCandidate(pkg)
    const out = normalized as any
    expect(out.grounding.facts.map((f: any) => f.id)).not.toContain('fact-collective-2023')
    expect(out.grounding.sources.map((s: any) => s.id)).not.toContain('src-collective-2023')
    expect(appliedFixes).toContain('prune-unclaimed-facts:fact-collective-2023')
    expect(appliedFixes).toContain('prune-unused-sources:src-collective-2023')

    // Broken claim reference must NOT be hidden by pruning
    const brokenPkg = makeValidV24Package('job-1', 'child-1', 'fp-1') as any
    brokenPkg.grounding.claims[0].factIds.push('fact-missing')
    brokenPkg.grounding.facts.push({
      id: 'fact-unused',
      text: 'Extra unused fact.',
      sourceIds: [brokenPkg.grounding.sources[0].id],
      classification: 'fact',
    })
    const brokenResult = await normalizeAuthoredPackageCandidate(brokenPkg)
    expect((brokenResult.normalized as any).grounding.facts.map((f: any) => f.id)).toContain('fact-unused')
  })

  it('leaves invalid calendar dates and non-ISO strings untouched for validator rejection', async () => {
    const pkg = makeValidV24Package('job-1', 'child-1', 'fp-1') as any
    pkg.grounding.researchedAt = 'not-a-date'
    pkg.grounding.sources[0].publishedAt = '2026-02-30'

    const { normalized } = await normalizeAuthoredPackageCandidate(pkg)
    const out = normalized as any
    expect(out.grounding.researchedAt).toBe('not-a-date')
    expect(out.grounding.sources[0].publishedAt).toBe('2026-02-30')
  })
})
