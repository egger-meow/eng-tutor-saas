import type { PublisherCatalog, TextbookPublisher, TextbookUnit, TextbookVerificationStatus } from './schema.js'

export interface VerifiedUnitLookupResult {
  matchedUnits: TextbookUnit[]
  missingUnitCodes: string[]
  volumeStatus: TextbookVerificationStatus | 'not_found'
}

export function lookupVerifiedUnits(
  catalogs: PublisherCatalog[],
  query: {
    publisher: TextbookPublisher
    volume: 1 | 2 | 3 | 4 | 5 | 6
    unitCodes: string[]
  },
): VerifiedUnitLookupResult {
  const catalog = catalogs.find((c) => c.publisher === query.publisher)
  const volume = catalog?.volumes.find((v) => v.volume === query.volume)
  if (!volume) {
    return {
      matchedUnits: [],
      missingUnitCodes: [...query.unitCodes],
      volumeStatus: 'not_found',
    }
  }

  const unitMap = new Map(volume.units.map((u) => [u.unitCode, u]))
  const matchedUnits: TextbookUnit[] = []
  const missingUnitCodes: string[] = []

  for (const code of query.unitCodes) {
    const unit = unitMap.get(code)
    if (unit && (unit.verificationStatus === 'verified' || unit.verificationStatus === 'partial')) {
      matchedUnits.push(unit)
    } else {
      missingUnitCodes.push(code)
    }
  }

  return {
    matchedUnits,
    missingUnitCodes,
    volumeStatus: volume.verificationStatus,
  }
}

export interface CrossPublisherLocation {
  publisher: TextbookPublisher
  volume: number
  grade: number
  semester: number
  unitCode: string
  unitTitle: string | null
  conceptStage: 'intro' | 'review' | 'extension'
}

export function findCrossPublisherGrammarLocations(
  catalogs: PublisherCatalog[],
  grammarId: string,
): CrossPublisherLocation[] {
  const matches: CrossPublisherLocation[] = []
  for (const catalog of catalogs) {
    for (const vol of catalog.volumes) {
      for (const unit of vol.units) {
        if (unit.verificationStatus === 'unverified') continue
        if (unit.grammarIds.includes(grammarId)) {
          matches.push({
            publisher: catalog.publisher,
            volume: vol.volume,
            grade: vol.grade,
            semester: vol.semester,
            unitCode: unit.unitCode,
            unitTitle: unit.title,
            conceptStage: unit.conceptStage,
          })
        }
      }
    }
  }
  return matches
}

export function findCrossPublisherVocabLocations(
  catalogs: PublisherCatalog[],
  vocabId: string,
): CrossPublisherLocation[] {
  const matches: CrossPublisherLocation[] = []
  for (const catalog of catalogs) {
    for (const vol of catalog.volumes) {
      for (const unit of vol.units) {
        if (unit.verificationStatus === 'unverified') continue
        if (unit.coreVocabIds.includes(vocabId)) {
          matches.push({
            publisher: catalog.publisher,
            volume: vol.volume,
            grade: vol.grade,
            semester: vol.semester,
            unitCode: unit.unitCode,
            unitTitle: unit.title,
            conceptStage: unit.conceptStage,
          })
        }
      }
    }
  }
  return matches
}
