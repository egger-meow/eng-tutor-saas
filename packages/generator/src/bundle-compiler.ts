import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { renderAuthorIllustrationCatalog } from '../../illustrations/selector.mjs'
import { renderCompactSchemaContract } from './compact-schema-contract.js'
import { CURRENT_ENGINE_VERSION, CURRENT_PROMPT_VERSION, CURRENT_SCHEMA_VERSION } from './engine-version.js'
import { serializedCapAssessmentPlanContract } from './cap-assessment-plan-contract.js'

const currentDir = dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = resolve(currentDir, '../../..')
export const GENERATOR_ROOT = resolve(currentDir, '..')

export interface BundleMetadata {
  bundleVersion: string
  schemaVersion: string
  promptVersion: string
  engineVersion: string
  sourceHashes: Record<string, string>
  generatedAt: string
}

export interface CompiledBundle {
  metadata: BundleMetadata
  content: string
}

const frozenPromptFiles = (version: string) => [
  `packages/generator/prompts/${version}/01-plan.md`,
  `packages/generator/prompts/${version}/02-author.md`,
  `packages/generator/prompts/${version}/03-critic.md`,
  `packages/generator/prompts/${version}/04-repair.md`,
] as const

export const FROZEN_201_FILES = frozenPromptFiles('2.0.1')
export const FROZEN_210_FILES = frozenPromptFiles('2.1.0')
export const FROZEN_220_FILES = frozenPromptFiles('2.2.0')
export const FROZEN_230_FILES = frozenPromptFiles('2.3.0')
export const FROZEN_240_FILES = frozenPromptFiles('2.4.0')
export const FROZEN_250_FILES = frozenPromptFiles('2.5.0')
export const FROZEN_260_FILES = frozenPromptFiles('2.6.0')
export const FROZEN_270_FILES = frozenPromptFiles('2.7.0')
export const FROZEN_280_FILES = frozenPromptFiles('2.8.0')
export const FROZEN_2100_FILES = frozenPromptFiles('2.10.0')
export const FROZEN_2101_FILES = frozenPromptFiles('2.10.1')
export const FROZEN_2110_FILES = frozenPromptFiles('2.11.0')
export const FROZEN_2120_FILES = frozenPromptFiles('2.12.0')
export const FROZEN_2130_FILES = frozenPromptFiles('2.13.0')
export const FROZEN_2131_FILES = frozenPromptFiles('2.13.1')
export const FROZEN_2132_FILES = frozenPromptFiles('2.13.2')
export const FROZEN_2140_FILES = frozenPromptFiles('2.14.0')
export const FROZEN_2160_FILES = frozenPromptFiles('2.16.0')
export const FROZEN_300_FILES = frozenPromptFiles('3.0.0')
export const FROZEN_310_FILES = frozenPromptFiles('3.1.0')
export const FROZEN_320_FILES = frozenPromptFiles('3.2.0')

export const SOURCE_FILES = [
  'packages/generator/curriculum/constitution.md',
  'packages/generator/src/compact-schema-contract.ts',
  'packages/generator/src/compact-routing-index.ts',
  `packages/generator/prompts/${CURRENT_PROMPT_VERSION}/01-plan.md`,
  `packages/generator/prompts/${CURRENT_PROMPT_VERSION}/02-author.md`,
  `packages/generator/prompts/${CURRENT_PROMPT_VERSION}/03-critic.md`,
  `packages/generator/prompts/${CURRENT_PROMPT_VERSION}/04-repair.md`,
  'packages/generator/quality-profiles/default.md',
  'packages/generator/quality-profiles/gpt-editorial.md',
  'packages/generator/quality-profiles/gemini-3.7-flash.md',
  'packages/generator/curriculum/cap-precedent-contract.md',
  'packages/generator/src/cap-assessment-plan-contract.ts',
  'packages/generator/curriculum/cap-precedent-cards.json',
  'packages/generator/curriculum/cap-precedent-routing-index.json',
] as const

function compactQualityProfileForBundle(profile: string): string {
  const normalized = profile.replace(/\r\n/g, '\n')
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/u)
  const fm = match?.[1] ?? ''
  const body = (match?.[2] ?? normalized)
    .replace(/\n## Human-Maintained Observations[\s\S]*$/u, '')
    .replace(/<!--[\s\S]*?-->/gu, '')
    .trim()
  const ver = fm.match(/profileVersion:\s*"([^"]+)"/u)?.[1] ?? ''
  const pats = [...fm.matchAll(/^\s*-\s*"([^"]+)"/gmu)].map((m) => m[1]).join(', ')
  const header = ver ? `> profileVersion: ${ver} | patterns: ${pats}\n\n` : ''
  return `${header}${body}`.trim()
}

async function computeFrozenHashes(files: readonly string[], repoRoot: string = REPO_ROOT): Promise<Record<string, string>> {
  const hashes: Record<string, string> = {}
  for (const relativePath of files) {
    const fullPath = resolve(repoRoot, relativePath)
    const content = await readFile(fullPath, 'utf8')
    hashes[relativePath] = createHash('sha256').update(content.replace(/\r\n/g, '\n')).digest('hex')
  }
  return hashes
}

export const computeSourceHashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(SOURCE_FILES, repoRoot)
export const computeFrozen201Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_201_FILES, repoRoot)
export const computeFrozen210Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_210_FILES, repoRoot)
export const computeFrozen220Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_220_FILES, repoRoot)
export const computeFrozen230Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_230_FILES, repoRoot)
export const computeFrozen240Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_240_FILES, repoRoot)
export const computeFrozen250Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_250_FILES, repoRoot)
export const computeFrozen260Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_260_FILES, repoRoot)
export const computeFrozen270Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_270_FILES, repoRoot)
export const computeFrozen280Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_280_FILES, repoRoot)
export const computeFrozen2100Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_2100_FILES, repoRoot)
export const computeFrozen2101Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_2101_FILES, repoRoot)
export const computeFrozen2110Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_2110_FILES, repoRoot)
export const computeFrozen2120Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_2120_FILES, repoRoot)
export const computeFrozen2130Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_2130_FILES, repoRoot)
export const computeFrozen2131Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_2131_FILES, repoRoot)
export const computeFrozen2132Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_2132_FILES, repoRoot)
export const computeFrozen2140Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_2140_FILES, repoRoot)
export const computeFrozen2160Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_2160_FILES, repoRoot)
export const computeFrozen300Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_300_FILES, repoRoot)
export const computeFrozen310Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_310_FILES, repoRoot)
export const computeFrozen320Hashes = (repoRoot: string = REPO_ROOT) => computeFrozenHashes(FROZEN_320_FILES, repoRoot)

export async function compileProductionBundle(
  repoRoot: string = REPO_ROOT,
  fixedDate?: string,
): Promise<CompiledBundle> {
  const hashes = await computeSourceHashes(repoRoot)
  const readPromptStage = async (fileName: string) => {
    const stage = await readFile(resolve(repoRoot, `packages/generator/prompts/${CURRENT_PROMPT_VERSION}/${fileName}`), 'utf8')
    return `${stage.trim()}\n`
  }
  const plan = await readPromptStage('01-plan.md')
  const author = await readPromptStage('02-author.md')
  const critic = await readPromptStage('03-critic.md')
  const repair = await readPromptStage('04-repair.md')
  const constitution = await readFile(resolve(repoRoot, 'packages/generator/curriculum/constitution.md'), 'utf8')
  const compactSchema = renderCompactSchemaContract()
  const defaultProfile = compactQualityProfileForBundle(await readFile(resolve(repoRoot, 'packages/generator/quality-profiles/default.md'), 'utf8'))
  const gptProfile = compactQualityProfileForBundle(await readFile(resolve(repoRoot, 'packages/generator/quality-profiles/gpt-editorial.md'), 'utf8'))
  const geminiProfile = compactQualityProfileForBundle(await readFile(resolve(repoRoot, 'packages/generator/quality-profiles/gemini-3.7-flash.md'), 'utf8'))
  const precedentContract = await readFile(resolve(repoRoot, 'packages/generator/curriculum/cap-precedent-contract.md'), 'utf8')

  const generatedAt = fixedDate ?? '2026-12-22T00:00:00.000Z'

  const metadata: BundleMetadata = {
    bundleVersion: `${CURRENT_PROMPT_VERSION}-prod`,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    promptVersion: CURRENT_PROMPT_VERSION,
    engineVersion: CURRENT_ENGINE_VERSION,
    sourceHashes: hashes,
    generatedAt,
  }

  const frontmatter = [
    '---',
    `bundleVersion: "${metadata.bundleVersion}"`,
    `schemaVersion: "${metadata.schemaVersion}"`,
    `promptVersion: "${metadata.promptVersion}"`,
    `engineVersion: "${metadata.engineVersion}"`,
    `generatedAt: "${metadata.generatedAt}"`,
    'sourceHashes:',
    ...Object.entries(hashes).map(([file, hash]) => `  "${file}": "${hash}"`),
    '---',
  ].join('\n')

  const profileResolutionContract = [
    '## 3. Model Quality Profile Resolution & Provenance',
    '',
    'Preserve exact runtime `actualModel`. Match family/filename pattern (lowercase, strip `models/`); else `default` `(fallback)`. Record one passing `qualityEvidence.criticalChecks` entry `id: "model-quality-profile"` with evidence: `actualModel=<model> | resolvedQualityProfile=<profile> | qualityProfileVersion=<version> | engineVersion=<engineVersion>`.',
    '',
    '### Profile: default',
    defaultProfile,
    '',
    '### Profile: gpt-editorial',
    gptProfile,
    '',
    '### Profile: gemini-3.7-flash',
    geminiProfile,
  ].join('\n')

  const body = [
    '# 紙屬英文 Production Authoring Bundle',
    '',
    '> Deterministically compiled contract. Recompile with `pnpm compile:bundle`.',
    '',
    '## 1. Curriculum Constitution',
    constitution.trim().replace(/\r\n/g, '\n'),
    '',
    '## 2A. CAP Precedent-First Contract',
    precedentContract.trim().replace(/\r\n/g, '\n'),
    '',
    '### Canonical CAP Assessment Plan Contract',
    '```json',
    JSON.stringify(JSON.parse(serializedCapAssessmentPlanContract())),
    '```',
    '',
    '## 2B. Retrieved Authoritative CAP Precedent Cards (Selective)',
    'Anchor, blend, or calibrate against these retrieved cards without structural imitation.',
    '```json',
    '[]',
    '```',
    '',
    profileResolutionContract,
    '',
    '## 4. Curriculum Package Schema',
    '```typescript',
    compactSchema.trim().replace(/\r\n/g, '\n'),
    '```',
    '',
    '### Illustration Catalog (paper-cut/2.1 — 146 subjects: 128 classic + 18 teen)',
    'Pick `{ subject, venue?, mood? }` strictly from these valid IDs, or `null` when none fits cleanly:',
    renderAuthorIllustrationCatalog(),
    '',
    '## 5. Prompt 01: Planning Engine',
    plan.trim().replace(/\r\n/g, '\n'),
    '',
    '## 6. Prompt 02: Authoring Engine',
    author.trim().replace(/\r\n/g, '\n'),
    '',
    '## 7. Prompt 03: Critic Engine',
    critic.trim().replace(/\r\n/g, '\n'),
    '',
    '## 8. Prompt 04: Repair Specialist',
    repair.trim().replace(/\r\n/g, '\n'),
    '',
  ].join('\n')

  return {
    metadata,
    content: `${frontmatter}\n\n${body}`,
  }
}

export async function writeProductionBundle(repoRoot: string = REPO_ROOT): Promise<void> {
  const bundle = await compileProductionBundle(repoRoot)
  const outputPath = resolve(repoRoot, 'packages/generator/bundles/production-authoring-bundle.md')
  await writeFile(outputPath, bundle.content, 'utf8')
  console.log(`Compiled production bundle to ${outputPath}`)
}

if (process.argv[1] && process.argv[1].includes('bundle-compiler')) {
  writeProductionBundle().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
