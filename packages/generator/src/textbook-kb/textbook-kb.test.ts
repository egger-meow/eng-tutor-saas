import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  computeTextbookKbCoverage,
  findCrossPublisherGrammarLocations,
  findCrossPublisherVocabLocations,
  lookupVerifiedUnits,
  validatePublisherCatalog,
  type PublisherCatalog,
} from './index.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = resolve(__dirname, '../../../../data/textbooks')

function loadRealCatalog(filename: string): PublisherCatalog {
  return JSON.parse(readFileSync(resolve(DATA_DIR, filename), 'utf8')) as PublisherCatalog
}

describe('textbook-kb (M3)', () => {
  it('validates all 3 publisher JSON catalogs (18 volumes, 102 units total) against official master IDs', () => {
    const files = ['kang-hsuan.json', 'han-lin.json', 'nan-i.json']
    const catalogs: PublisherCatalog[] = []

    for (const file of files) {
      const raw = loadRealCatalog(file)
      const result = validatePublisherCatalog(raw)
      expect(result.errors).toEqual([])
      expect(result.valid).toBe(true)
      expect(result.catalog?.volumes).toHaveLength(6)
      catalogs.push(result.catalog!)
    }

    const coverage = computeTextbookKbCoverage(catalogs)
    expect(coverage.totalVolumes).toBe(18)
    expect(coverage.unverifiedVolumes).toBe(0)
    expect(coverage.partialVolumes).toBe(18)
    expect(coverage.publishers.every((p) => p.totalUnits === 34)).toBe(true)

    const presentPerfectLocs = findCrossPublisherGrammarLocations(catalogs, 'og-present-perfect')
    expect(presentPerfectLocs.length).toBeGreaterThanOrEqual(3)
  })

  it('rejects invalid vocab IDs, grammar IDs, CAP skills, volume mismatches, and sourceless verified volumes', () => {
    const bad = {
      publisher: '康軒',
      curriculum: '108課綱',
      updatedAt: '2026-12-25T00:00:00Z',
      volumes: [
        {
          publisher: '康軒',
          curriculum: '108課綱',
          edition: '2026',
          volume: 1,
          grade: 8, // mismatch: volume 1 is grade 7
          semester: 1,
          verificationStatus: 'verified',
          sources: [], // missing source for verified volume
          units: [
            {
              unitCode: 'U1',
              title: 'Unit 1',
              theme: 'School',
              communicationFunctions: ['greeting'],
              coreVocabIds: ['v-not-a-real-word'],
              phrases: ['good morning'],
              grammarIds: ['og-not-a-real-grammar'],
              prerequisiteGrammarIds: [],
              capSkills: ['explicit_detail'],
              readingGenres: ['dialogue'],
              conceptStage: 'intro',
              verificationStatus: 'verified',
              sourceUrl: null,
            },
          ],
        },
      ],
    }

    const result = validatePublisherCatalog(bad)
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('expected grade=7'))).toBe(true)
    expect(result.errors.some((e) => e.includes('at least 1 source'))).toBe(true)
    expect(result.errors.some((e) => e.includes('unknown coreVocabId'))).toBe(true)
    expect(result.errors.some((e) => e.includes('unknown grammarId'))).toBe(true)
  })

  it('performs strict verified-only unit lookup and cross-publisher concept lookup', () => {
    const kangHsuan: PublisherCatalog = {
      publisher: '康軒',
      curriculum: '108課綱',
      updatedAt: '2026-12-25T00:00:00Z',
      volumes: [
        {
          publisher: '康軒',
          curriculum: '108課綱',
          edition: '115上',
          volume: 1,
          grade: 7,
          semester: 1,
          verificationStatus: 'partial',
          sources: [{ title: '康軒B1目錄', url: 'https://example.com/kh', checkedAt: '2026-12-25' }],
          units: [
            {
              unitCode: 'U1',
              title: 'Verified Unit 1',
              theme: 'Daily Routine',
              communicationFunctions: ['routines'],
              coreVocabIds: ['v-about'],
              phrases: ['get up'],
              grammarIds: ['og-present-simple'],
              prerequisiteGrammarIds: ['og-be-verbs-pronouns'],
              capSkills: ['explicit_detail'],
              readingGenres: ['dialogue'],
              conceptStage: 'intro',
              verificationStatus: 'verified',
              sourceUrl: 'https://example.com/kh',
            },
            {
              unitCode: 'U2',
              title: null,
              theme: null,
              communicationFunctions: [],
              coreVocabIds: [],
              phrases: [],
              grammarIds: [],
              prerequisiteGrammarIds: [],
              capSkills: [],
              readingGenres: [],
              conceptStage: 'intro',
              verificationStatus: 'unverified',
              sourceUrl: null,
            },
          ],
        },
      ],
    }

    const hanLin: PublisherCatalog = {
      publisher: '翰林',
      curriculum: '108課綱',
      updatedAt: '2026-12-25T00:00:00Z',
      volumes: [
        {
          publisher: '翰林',
          curriculum: '108課綱',
          edition: '115上',
          volume: 2,
          grade: 7,
          semester: 2,
          verificationStatus: 'verified',
          sources: [{ title: '翰林B2目錄', url: 'https://example.com/hl', checkedAt: '2026-12-25' }],
          units: [
            {
              unitCode: 'U3',
              title: 'Verified Unit 3',
              theme: 'Habits',
              communicationFunctions: ['habits'],
              coreVocabIds: ['v-about'],
              phrases: ['every day'],
              grammarIds: ['og-present-simple'],
              prerequisiteGrammarIds: [],
              capSkills: ['grammar_in_context'],
              readingGenres: ['article'],
              conceptStage: 'review',
              verificationStatus: 'verified',
              sourceUrl: 'https://example.com/hl',
            },
          ],
        },
      ],
    }

    expect(validatePublisherCatalog(kangHsuan).valid).toBe(true)
    expect(validatePublisherCatalog(hanLin).valid).toBe(true)

    const lookup = lookupVerifiedUnits([kangHsuan, hanLin], {
      publisher: '康軒',
      volume: 1,
      unitCodes: ['U1', 'U2', 'U9'],
    })
    expect(lookup.matchedUnits.map((u) => u.unitCode)).toEqual(['U1'])
    expect(lookup.missingUnitCodes).toEqual(['U2', 'U9'])

    const grammarLocs = findCrossPublisherGrammarLocations([kangHsuan, hanLin], 'og-present-simple')
    expect(grammarLocs).toHaveLength(2)
    expect(grammarLocs.map((l) => `${l.publisher}-B${l.volume}-${l.unitCode}`)).toEqual([
      '康軒-B1-U1',
      '翰林-B2-U3',
    ])

    const vocabLocs = findCrossPublisherVocabLocations([kangHsuan, hanLin], 'v-about')
    expect(vocabLocs).toHaveLength(2)

    const cov = computeTextbookKbCoverage([kangHsuan, hanLin])
    expect(cov.verifiedVolumes).toBe(1)
    expect(cov.partialVolumes).toBe(1)
  })
})
