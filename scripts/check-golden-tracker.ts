import { readFile } from 'node:fs/promises'
import { computeCanonicalSha256, loadLocalGoldenPackets } from '../packages/worker/src/golden-week1-library.js'

// Read the library after stamping approvals. A pre-stamp envelope has stale isActive.
async function main() {
  const path = process.argv[2]
  if (!path) throw new Error('Pass the current Golden tracker JSON path')
  const tracker = JSON.parse(await readFile(path, 'utf8')) as {
    totalVariants: number
    variants: { variantSlug: string; finalSha256: string; isActive: boolean }[]
  }
  const packets = await loadLocalGoldenPackets()
  const rows = new Map(tracker.variants.map(row => [row.variantSlug, row]))
  if (rows.size !== tracker.variants.length || rows.size !== tracker.totalVariants || rows.size !== packets.length) {
    throw new Error('Tracker has duplicate, missing or extra variants')
  }
  const stale = packets.filter(packet => {
    const row = rows.get(packet.slug)
    return !row || row.isActive !== packet.isActive || row.finalSha256 !== computeCanonicalSha256(packet.canonicalSource)
  })
  if (stale.length) throw new Error('Tracker mismatch: ' + stale.map(packet => packet.slug).join(', '))
  console.log('Verified %d local packets (%d active)', packets.length, packets.filter(packet => packet.isActive).length)
}

void main()
