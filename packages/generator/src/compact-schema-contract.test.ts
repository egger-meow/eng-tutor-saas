import { describe, expect, it } from 'vitest'
import { CurriculumPackageSchema } from './curriculum-package-schema.js'
import { renderCompactSchemaContract } from './compact-schema-contract.js'

describe('renderCompactSchemaContract', () => {
  it('stays under 6500 chars and covers every active Schema 2.8.0 top-level key without legacy bloat', () => {
    const compact = renderCompactSchemaContract()
    expect(compact.length).toBeLessThan(6500)
    for (const key of Object.keys(CurriculumPackageSchema.shape)) {
      expect(compact, `missing top-level key ${key}`).toContain(`${key}`)
    }
    for (const token of [
      'OpeningActivity',
      'InstructionBlock',
      'ResponseLayout',
      'SerialEpisode',
      'ChildToParentQuiz',
      'grounding:Grounding',
      "schemaVersion:'2.8.0'",
    ]) {
      expect(compact).toContain(token)
    }
    expect(compact).not.toContain('CurriculumPackageV20Schema')
    expect(compact).not.toContain('upgradeV23ToV24')
  })
})
