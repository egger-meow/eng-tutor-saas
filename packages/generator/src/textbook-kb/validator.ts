import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PublisherCatalogSchema, type PublisherCatalog, type TextbookPublisher } from './schema.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OFFICIAL_DIR = resolve(__dirname, '../curriculum-maps/official')

let cachedVocabIds: Set<string> | null = null
let cachedGrammarIds: Set<string> | null = null

export function loadOfficialVocabIds(): Set<string> {
  if (!cachedVocabIds) {
    const raw = JSON.parse(readFileSync(resolve(OFFICIAL_DIR, 'vocabulary-2000.json'), 'utf8')) as Array<{ id: string }>
    cachedVocabIds = new Set(raw.map((entry) => entry.id))
  }
  return cachedVocabIds
}

export function loadOfficialGrammarIds(): Set<string> {
  if (!cachedGrammarIds) {
    const raw = JSON.parse(readFileSync(resolve(OFFICIAL_DIR, 'grammar-appendix-6.json'), 'utf8')) as Array<{ id: string }>
    cachedGrammarIds = new Set(raw.map((entry) => entry.id))
  }
  return cachedGrammarIds
}

const EXPECTED_VOLUME_MAPPING: Record<number, { grade: 7 | 8 | 9; semester: 1 | 2 }> = {
  1: { grade: 7, semester: 1 },
  2: { grade: 7, semester: 2 },
  3: { grade: 8, semester: 1 },
  4: { grade: 8, semester: 2 },
  5: { grade: 9, semester: 1 },
  6: { grade: 9, semester: 2 },
}

export interface CatalogValidationResult {
  valid: boolean
  errors: string[]
  catalog: PublisherCatalog | null
}

export function validatePublisherCatalog(input: unknown): CatalogValidationResult {
  const parsed = PublisherCatalogSchema.safeParse(input)
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`),
      catalog: null,
    }
  }

  const catalog = parsed.data
  const errors: string[] = []
  const vocabIds = loadOfficialVocabIds()
  const grammarIds = loadOfficialGrammarIds()
  const seenVolumes = new Set<number>()

  for (const vol of catalog.volumes) {
    if (vol.publisher !== catalog.publisher) {
      errors.push(`volume ${vol.volume}: publisher "${vol.publisher}" does not match catalog publisher "${catalog.publisher}"`)
    }
    if (seenVolumes.has(vol.volume)) {
      errors.push(`volume ${vol.volume}: duplicate volume number in catalog`)
    }
    seenVolumes.add(vol.volume)

    const expected = EXPECTED_VOLUME_MAPPING[vol.volume]
    if (!expected || vol.grade !== expected.grade || vol.semester !== expected.semester) {
      errors.push(`volume ${vol.volume}: expected grade=${expected?.grade} semester=${expected?.semester}, got grade=${vol.grade} semester=${vol.semester}`)
    }

    if (vol.verificationStatus === 'verified') {
      if (vol.sources.length === 0) {
        errors.push(`volume ${vol.volume}: verified volume must have at least 1 source`)
      }
      if (vol.units.length === 0) {
        errors.push(`volume ${vol.volume}: verified volume must have at least 1 unit`)
      }
    }

    const seenUnits = new Set<string>()
    for (const unit of vol.units) {
      if (seenUnits.has(unit.unitCode)) {
        errors.push(`volume ${vol.volume} unit ${unit.unitCode}: duplicate unitCode`)
      }
      seenUnits.add(unit.unitCode)

      for (const vocabId of unit.coreVocabIds) {
        if (!vocabIds.has(vocabId)) {
          errors.push(`volume ${vol.volume} unit ${unit.unitCode}: unknown coreVocabId "${vocabId}"`)
        }
      }
      for (const grammarId of unit.grammarIds) {
        if (!grammarIds.has(grammarId)) {
          errors.push(`volume ${vol.volume} unit ${unit.unitCode}: unknown grammarId "${grammarId}"`)
        }
      }
      for (const prereqId of unit.prerequisiteGrammarIds) {
        if (!grammarIds.has(prereqId)) {
          errors.push(`volume ${vol.volume} unit ${unit.unitCode}: unknown prerequisiteGrammarId "${prereqId}"`)
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    catalog: errors.length === 0 ? catalog : null,
  }
}

export interface PublisherCoverageStats {
  publisher: TextbookPublisher
  totalVolumes: number
  verifiedVolumes: number
  partialVolumes: number
  unverifiedVolumes: number
  totalUnits: number
  verifiedUnits: number
  mappedGrammarIds: number
  mappedVocabIds: number
  mappedCapSkills: number
}

export interface TextbookKbCoverageSummary {
  totalVolumes: number
  verifiedVolumes: number
  partialVolumes: number
  unverifiedVolumes: number
  publishers: PublisherCoverageStats[]
}

export function computeTextbookKbCoverage(catalogs: PublisherCatalog[]): TextbookKbCoverageSummary {
  const publishers: PublisherCoverageStats[] = catalogs.map((catalog) => {
    const grammarSet = new Set<string>()
    const vocabSet = new Set<string>()
    const capSet = new Set<string>()
    let totalUnits = 0
    let verifiedUnits = 0
    let verifiedVolumes = 0
    let partialVolumes = 0
    let unverifiedVolumes = 0

    for (const vol of catalog.volumes) {
      if (vol.verificationStatus === 'verified') verifiedVolumes += 1
      else if (vol.verificationStatus === 'partial') partialVolumes += 1
      else unverifiedVolumes += 1

      for (const unit of vol.units) {
        totalUnits += 1
        if (unit.verificationStatus === 'verified') verifiedUnits += 1
        for (const g of unit.grammarIds) grammarSet.add(g)
        for (const v of unit.coreVocabIds) vocabSet.add(v)
        for (const c of unit.capSkills) capSet.add(c)
      }
    }

    return {
      publisher: catalog.publisher,
      totalVolumes: catalog.volumes.length,
      verifiedVolumes,
      partialVolumes,
      unverifiedVolumes,
      totalUnits,
      verifiedUnits,
      mappedGrammarIds: grammarSet.size,
      mappedVocabIds: vocabSet.size,
      mappedCapSkills: capSet.size,
    }
  })

  return {
    totalVolumes: publishers.reduce((s, p) => s + p.totalVolumes, 0),
    verifiedVolumes: publishers.reduce((s, p) => s + p.verifiedVolumes, 0),
    partialVolumes: publishers.reduce((s, p) => s + p.partialVolumes, 0),
    unverifiedVolumes: publishers.reduce((s, p) => s + p.unverifiedVolumes, 0),
    publishers,
  }
}
