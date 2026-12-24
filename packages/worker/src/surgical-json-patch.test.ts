import { describe, expect, it } from 'vitest'
import { makeValidV24Package } from './authoring-helpers.test.js'
import { applySurgicalJsonPatch } from './surgical-json-patch.js'

describe('applySurgicalJsonPatch', () => {
  it('applies add (including /- append), replace, remove, and RFC 6902 ~1/~0 escaping without mutating base', () => {
    const base = makeValidV24Package('job-1', 'child-1', 'fp-1') as any
    base.extra = { 'a/b~c': 'old' }
    const snapshot = JSON.stringify(base)

    const result = applySurgicalJsonPatch(base, {
      mode: 'patch',
      operations: [
        {
          op: 'add',
          path: '/qualityEvidence/criticalChecks/-',
          value: { id: 'cap-plan:q7_grammar', passed: true, evidence: '{}' },
        },
        {
          op: 'replace',
          path: '/studentLesson/practice/0/questions/0/prompt',
          value: 'Updated prompt text',
        },
        {
          op: 'replace',
          path: '/extra/a~1b~0c',
          value: 'new',
        },
        {
          op: 'remove',
          path: '/extra',
        },
      ],
    })

    expect(JSON.stringify(base)).toBe(snapshot)
    expect(result.mode).toBe('patch')
    expect(result.appliedOps).toBe(4)
    const patched = result.pkg as any
    expect(patched.qualityEvidence.criticalChecks.at(-1)).toEqual({
      id: 'cap-plan:q7_grammar',
      passed: true,
      evidence: '{}',
    })
    expect(patched.studentLesson.practice[0].questions[0].prompt).toBe('Updated prompt text')
    expect(patched.extra).toBeUndefined()
  })

  it('refuses patches touching immutable claim identity paths', () => {
    const base = makeValidV24Package('job-1', 'child-1', 'fp-1') as any
    for (const badPath of [
      '/metadata/jobId',
      '/metadata/childId',
      '/metadata/inputFingerprint',
      '/metadata/grade',
      '/metadata/gradeStage',
    ]) {
      expect(() =>
        applySurgicalJsonPatch(base, {
          mode: 'patch',
          operations: [{ op: 'replace', path: badPath, value: 'tampered' }],
        }),
      ).toThrow('SURGICAL_PATCH_IMMUTABLE_PATH')
    }
  })

  it('passes through a full CurriculumPackage fallback seamlessly and rejects invalid envelopes', () => {
    const base = makeValidV24Package('job-1', 'child-1', 'fp-1') as any
    const full = applySurgicalJsonPatch(base, base)
    expect(full.mode).toBe('full')
    expect(full.appliedOps).toBe(0)
    expect(full.pkg).toEqual(base)

    expect(() => applySurgicalJsonPatch(base, { bogus: true })).toThrow('SURGICAL_PATCH_INVALID_RESPONSE')
  })
})
