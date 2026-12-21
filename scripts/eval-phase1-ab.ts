import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { compactAuthoringBundle, filterBundleQualityProfiles } from '../packages/worker/src/authoring-context.js'
import { buildStageAwareAuthoringBundleCandidate } from '../packages/worker/src/bundle-presentation-candidate.js'

const REPO_ROOT = resolve(import.meta.dirname, '..')

export const PHASE1_PERSONAS = [
  { id: 'curry-3pt', grade: 7, interest: 'Steph Curry three-point shooting mechanics & practice rules' },
  { id: 'keshi-bedroom', grade: 8, interest: 'keshi home bedroom acoustic songwriting & lo-fi vocal layering' },
  { id: 'bts-stage', grade: 8, interest: 'BTS synchronized stage choreography & live concert preparation' },
  { id: 'ohtani-twoway', grade: 9, interest: 'Shohei Ohtani two-way baseball workload & pitching-hitting balance' },
  { id: 'shinkai-light', grade: 7, interest: 'Makoto Shinkai anime lighting & weather background composition' },
  { id: 'minecraft-redstone', grade: 8, interest: 'Minecraft redstone logic gates & real digital circuit parallels' },
] as const

function stats(label: string, text: string) {
  return {
    label,
    chars: text.length,
    bytes: Buffer.byteLength(text, 'utf8'),
    words: text.trim().split(/\s+/u).length,
    sha256: createHash('sha256').update(text).digest('hex').slice(0, 12),
  }
}

async function main() {
  const oldBundle = await readFile(resolve(REPO_ROOT, 'packages/generator/bundles/2.16.0-production-authoring-bundle.md'), 'utf8')
  const newBundle = await readFile(resolve(REPO_ROOT, 'packages/generator/bundles/production-authoring-bundle.md'), 'utf8')

  const oldAuthor = compactAuthoringBundle(buildStageAwareAuthoringBundleCandidate(oldBundle, 'author').content)
  const newAuthorGpt = filterBundleQualityProfiles(compactAuthoringBundle(buildStageAwareAuthoringBundleCandidate(newBundle, 'author').content), 'gpt-6.3')
  const newAuthorGemini = filterBundleQualityProfiles(compactAuthoringBundle(buildStageAwareAuthoringBundleCandidate(newBundle, 'author').content), 'gemini-4.0-flash')
  const newCritic = filterBundleQualityProfiles(compactAuthoringBundle(buildStageAwareAuthoringBundleCandidate(newBundle, 'critic').content), 'gpt-6.3')
  const newRepair = filterBundleQualityProfiles(compactAuthoringBundle(buildStageAwareAuthoringBundleCandidate(newBundle, 'repair').content), 'gpt-6.3')

  const rows = [
    stats('rel_1.13.0 full (2.16.0)', oldBundle),
    stats('rel_2.0.0  full (3.0.0)', newBundle),
    stats('rel_1.13.0 author runtime', oldAuthor),
    stats('rel_2.0.0  author (gpt-*)', newAuthorGpt),
    stats('rel_2.0.0  author (gemini-*)', newAuthorGemini),
    stats('rel_2.0.0  critic (gpt-*)', newCritic),
    stats('rel_2.0.0  repair (gpt-*)', newRepair),
  ]

  console.table(rows)
  const fullCut = ((1 - newBundle.length / oldBundle.length) * 100).toFixed(1)
  const authorCut = ((1 - newAuthorGpt.length / oldAuthor.length) * 100).toFixed(1)
  console.log(`Full bundle reduction:   -${fullCut}% (${oldBundle.length} -> ${newBundle.length} chars)`)
  console.log(`Author input reduction:  -${authorCut}% (${oldAuthor.length} -> ${newAuthorGpt.length} chars)`)
  console.log(`6-persona A/B suite ready: ${PHASE1_PERSONAS.map((p) => p.id).join(', ')}`)

  if (newBundle.length > 30000) {
    throw new Error(`BUDGET_EXCEEDED: full bundle ${newBundle.length} > 30000 chars`)
  }
  if (newAuthorGpt.length > 22000) {
    throw new Error(`BUDGET_EXCEEDED: author gpt runtime ${newAuthorGpt.length} > 22000 chars`)
  }
  if (process.argv.includes('--live')) {
    console.log('NOTE: --live Codex A/B generation writes to .runtime/phase1-ab/. Run from an authenticated Codex session.')
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
