import { validateConsumerRelease } from './consumer-release-policy.js'
import { buildStageAwareAuthoringBundleCandidate } from './bundle-presentation-candidate.js'
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { REL_3_2_2_CONTRACT, REL_3_2_1_CONTRACT, REL_3_2_CONTRACT, REL_3_1_CONTRACT, REL_3_0_CONTRACT, REL_2_0_CONTRACT, REL_1_13_CONTRACT, REL_1_12_CONTRACT, PRE_ART_CONTRACT, LEGACY_AUTHORING_CONTRACT, PREVIOUS_AUTHORING_CONTRACT, desiredAuthoringContract, claimAuthoringContract, readClaimAuthoringBundle } from './authoring-claim-contract.js'
import { makeValidV24Package } from './authoring-helpers.test.js'
import { harness } from './test-support/release-fixture.js'
import { completeCurriculumJob } from './pipeline.js'
import { validatePreSubmitPackage } from './authoring-helpers.js'
import { authoringPrompt, validateAuthoredPackage } from './local-codex-authoring.js'
import { buildPacketPlanningPrompt } from './packet-planning.js'

const root = resolve(import.meta.dirname, '../../..')
async function contextFor(historical: 'current' | 'rel-3.2.2' | 'rel-3.2.1' | 'rel-3.2' | 'rel-3.1' | 'rel-3.0' | 'rel-2.0' | 'rel-1.13' | 'rel-1.12' | 'pre-art' | 'previous' | 'legacy' = 'current') {
  const contract = historical === 'rel-3.2.2' ? REL_3_2_2_CONTRACT : historical === 'rel-3.2.1' ? REL_3_2_1_CONTRACT : historical === 'rel-3.2' ? REL_3_2_CONTRACT : historical === 'rel-3.1' ? REL_3_1_CONTRACT : historical === 'rel-3.0' ? REL_3_0_CONTRACT : historical === 'rel-2.0' ? REL_2_0_CONTRACT : historical === 'rel-1.13' ? REL_1_13_CONTRACT : historical === 'rel-1.12' ? REL_1_12_CONTRACT : historical === 'pre-art' ? PRE_ART_CONTRACT : historical === 'previous' ? PREVIOUS_AUTHORING_CONTRACT : historical === 'legacy' ? LEGACY_AUTHORING_CONTRACT : {
    ...desiredAuthoringContract,
    bundleSha256: createHash('sha256').update(await readFile(resolve(root, 'packages/generator/bundles/production-authoring-bundle.md'))).digest('hex'),
  }
  return { job: { id: '01234567-89ab-cdef-0123-456789abcdef', childId: 'fedcba98-7654-3210-fedc-ba9876543210' },
    inputFingerprint: 'fp-1234567890abcdef', targetReleaseId: contract.releaseId, activeAuthoringContract: { ...contract } }
}
function packageFor(context: Awaited<ReturnType<typeof contextFor>>) {
  const pkg: any = makeValidV24Package(context.job.id, context.job.childId, context.inputFingerprint)
  const contract = context.activeAuthoringContract
  Object.assign(pkg.metadata, contract)
  delete pkg.metadata.bundleVersion
  delete pkg.metadata.bundleSha256
  if (String(contract.schemaVersion) === '2.5.0') {
    const opening = pkg.studentLesson.opening
    pkg.studentLesson.opening = { goalsZh: opening.goalsZh, howToUseZh: opening.howToUseZh, warmUp: '你會如何確認實驗結果？' }
    pkg.studentLesson.instruction = pkg.studentLesson.instruction.map((section: any) => ({
      id: section.id, titleZh: section.titleZh,
      explanationZh: section.blocks.find((block: any) => block.type === 'prose').textZh,
      patterns: ['Does + subject + base verb?'],
      workedExamples: section.blocks.filter((block: any) => block.type === 'worked-example').map(({ type, ...block }: any) => block),
      commonMistakes: section.blocks.filter((block: any) => block.type === 'error-analysis').map(({ type, ...block }: any) => block),
    }))
  }
  return pkg
}
describe('immutable authoring claim contracts across release changes', () => {
  it.each(['current', 'rel-3.2.2', 'rel-3.2.1', 'rel-3.2', 'rel-3.1', 'rel-3.0', 'rel-2.0', 'rel-1.13', 'rel-1.12', 'pre-art', 'previous', 'legacy'] as const)('validates and authors the exact bound %s contract', async historical => {
    const context = await contextFor(historical)
    const snapshot = structuredClone(context)
    const pkg = packageFor(context)
    const result = validatePreSubmitPackage(pkg, context)
    expect(result.valid, JSON.stringify(result)).toBe(true)
    expect(validateAuthoredPackage(pkg, context).metadata.schemaVersion).toBe(context.activeAuthoringContract.schemaVersion)
    const bundle = await readClaimAuthoringBundle(root, context)
    expect(bundle).toContain(`promptVersion: "${context.activeAuthoringContract.promptVersion}"`)
    expect(authoringPrompt(bundle, context, 'public grounding')).toContain(`promptVersion to ${context.activeAuthoringContract.promptVersion}`)
    expect(buildPacketPlanningPrompt(context, 'public grounding')).toContain(`Schema ${context.activeAuthoringContract.schemaVersion} / Prompt ${context.activeAuthoringContract.promptVersion}`)
    expect(validateConsumerRelease(context, pkg.metadata)).toBe(context.targetReleaseId)
    expect(context).toEqual(snapshot)
  })
  it.each(['current', 'rel-3.2.2', 'rel-3.2.1', 'rel-3.2'] as const)('routes each shared rule once without changing %s claim history', async version => {
    const claim = await contextFor(version)
    const context = { ...claim, profile: { baseline_level: 'needs-support' }, sourceMaterial: { id: 'previous' } }
    const bundle = await readClaimAuthoringBundle(root, context)
    const inputs = [
      buildPacketPlanningPrompt(context, 'grounding', undefined, undefined, bundle),
      buildPacketPlanningPrompt(context, 'grounding', '{}', 'missing plan', bundle),
      ...(['author', 'critic', 'repair'] as const).map(stage => buildStageAwareAuthoringBundleCandidate(bundle, stage).content),
    ]
    for (const input of inputs) {
      expect(input.split('**Supported review**').length - 1).toBe(version === 'rel-3.2' ? 0 : 1)
      expect(input.split('**Practice progression**').length - 1).toBe(['current', 'rel-3.2.2'].includes(version) ? 1 : 0)
      expect(input.split('**Bilingual headings**').length - 1).toBe(version === 'current' ? 1 : 0)
      if (version === 'current') expect(input).toContain('Keep Q1 stem, options and response short')
      if (version === 'current') expect(input).toContain('ONE short sentence')
    }
  })
  it('enforces both languages only for new claims and checks every subheading', async () => {
    for (const version of ['current', 'rel-3.2.2'] as const) {
      const context = await contextFor(version)
      const pkg = packageFor(context)
      pkg.studentLesson.reading.title = 'Testing the Robot'
      pkg.studentLesson.reading.blocks.push({ type: 'subheading', text: 'The second run' })
      const issues = validatePreSubmitPackage(pkg, context).issues.filter(i => i.includes('BILINGUAL_HEADING_REQUIRED'))
      expect(issues).toHaveLength(version === 'current' ? 2 : 0)
      pkg.studentLesson.reading.title += '｜機器人測試'
      pkg.studentLesson.reading.blocks.at(-1).text += '｜第二次測試'
      expect(validatePreSubmitPackage(pkg, context).issues).toEqual([])
    }
  })
  it('makes the same decision before submission and rendering, including bounded exceptions', async () => {
    const claim = await contextFor('current')
    const pkg = packageFor(claim)
    pkg.studentLesson.opening.goalsZh = ['讀懂實驗改進的因果']
    pkg.qualityEvidence.criticalChecks = pkg.qualityEvidence.criticalChecks.filter((c: { id: string }) => c.id !== 'reader-pull')
    const actual = validateAuthoredPackage(pkg, claim).learningPlan.estimatedMinutes
    const check = async (ratio: number, blocker?: string) => {
      const state = harness(pkg, claim.activeAuthoringContract)
      const context = {
        ...state.context, inputFingerprint: claim.inputFingerprint,
        profile: { weekly_minutes: Math.round(actual / ratio) },
      }
      pkg.learningPlan.estimatedMinutes = context.profile.weekly_minutes
      const result = validatePreSubmitPackage(pkg, context)
      expect(result.valid, result.issues.join(' ')).toBe(!blocker)
      if (blocker) {
        expect(result.issues.join(' ')).toContain(blocker)
        expect(() => validateAuthoredPackage(pkg, context)).toThrow(blocker)
      } else {
        expect(validateAuthoredPackage(pkg, context).learningPlan.estimatedMinutes).toBe(actual)
      }
      const completion = completeCurriculumJob({
        client: state.client, workerId: 'parity-test', context, curriculumPackage: pkg,
        render: state.render, inspect: state.inspect, allowSoftQualityOverride: true,
      })
      if (blocker) {
        await expect(completion).rejects.toThrow(blocker)
        expect(state.render).not.toHaveBeenCalled()
      } else {
        await expect(completion).resolves.toBe('material-test')
        expect(state.render.mock.calls[0]![0]).toEqual(result.curriculumPackage)
      }
    }
    await check(0.8)
    await check(0.7, 'BUDGET_UNDERFILLED')
    await check(1.2, 'BUDGET_OVERFILLED')
    pkg.qualityEvidence.criticalChecks.push({
      id: 'workload-budget-exception', passed: true, evidence: 'Keep this learner’s first independent session short after fatigue.',
    })
    await check(0.7)
    await check(0.6, 'cannot bypass')
    await check(1.3, 'cannot bypass')
    // Enough practice time and a workload exception cannot compensate for missing reading content.
    pkg.studentLesson.reading.blocks = pkg.studentLesson.reading.blocks.slice(0, 1)
    pkg.studentLesson.reading.wordCount = 200
    await check(1, 'studentLesson.reading.wordCount')
  })

  it.each(['releaseId', 'schemaVersion', 'promptVersion', 'engineVersion', 'workerVersion', 'rendererVersion'])('rejects mismatched package %s in both actual adapters', async key => {
    const context = await contextFor('current')
    const pkg = packageFor(context)
    pkg.metadata[key] = '0.0.0'
    expect(validatePreSubmitPackage(pkg, context).valid).toBe(false)
    expect(() => validateAuthoredPackage(pkg, context)).toThrow()
  })
  it('rejects release mismatch, unsupported contracts and tampered bundles', async () => {
    const context = await contextFor('previous')
    expect(() => claimAuthoringContract({ ...context, targetReleaseId: 'rel_1.11.0' })).toThrow()
    expect(() => claimAuthoringContract({ ...context, activeAuthoringContract: { ...context.activeAuthoringContract, schemaVersion: '99.0.0' } })).toThrow()
    context.activeAuthoringContract.bundleSha256 = '0'.repeat(64)
    await expect(readClaimAuthoringBundle(root, context)).rejects.toThrow('AUTHORING_BUNDLE_HASH_MISMATCH')
  })

  it('attaches PRE-CRITIC ADVISORY DIAGNOSTICS when candidate contains student-facing leaks', async () => {
    const { buildIndependentCriticPresentation } = await import('./authoring-pipeline.js')
    const context = await contextFor('current')
    const pkg = packageFor(context)
    pkg.studentLesson.instruction[0].blocks[0].textZh = '請參考上面的 fact-box 與 q3-u3。'
    const bundle = await readClaimAuthoringBundle(root, context)
    const presentation = buildIndependentCriticPresentation(bundle, context, 'public grounding', JSON.stringify(pkg))
    expect(presentation.userPrompt).toContain('PRE-CRITIC ADVISORY DIAGNOSTICS')
    expect(presentation.userPrompt).toContain('[student-facing-leakage]')
    expect(presentation.userPrompt).toContain('q3-u3')
    expect(presentation.userPrompt).toContain('fact-box')
  })
})
