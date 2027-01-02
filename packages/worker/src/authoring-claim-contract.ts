import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { CURRENT_ENGINE_MANIFEST } from '@paper-english/generator'

export const REL_3_2_2_CONTRACT = {
  releaseId: 'rel_3.2.2', schemaVersion: '3.0.0', promptVersion: '3.3.2', engineVersion: '2.3.0',
  workerVersion: '2.3.2', rendererVersion: '2.2.0', bundleVersion: '3.3.2-prod',
  bundleSha256: '36a9e7ff427e62d06c7ac997d376c230004ea8669e734733ed6c8306f095ecff',
} as const
export const REL_3_2_1_CONTRACT = {
  releaseId: 'rel_3.2.1', schemaVersion: '3.0.0', promptVersion: '3.3.1', engineVersion: '2.3.0',
  workerVersion: '2.3.1', rendererVersion: '2.2.0', bundleVersion: '3.3.1-prod',
  bundleSha256: 'af27068d0545700ceac511b798b9186177c144bb62ba3980eb8a49eee1b1b08e',
} as const
export const REL_3_2_CONTRACT = {
  releaseId: 'rel_3.2.0', schemaVersion: '3.0.0', promptVersion: '3.3.0', engineVersion: '2.3.0',
  workerVersion: '2.3.0', rendererVersion: '2.2.0', bundleVersion: '3.3.0-prod',
  bundleSha256: 'c5aa00d8e4e1f1b0407c509e1a3aec0b3474fa9c54ccce304c10d84ea7c6730e',
} as const
export const REL_3_1_CONTRACT = {
  releaseId: 'rel_3.1.0', schemaVersion: '3.0.0', promptVersion: '3.2.0', engineVersion: '2.2.0',
  workerVersion: '2.2.0', rendererVersion: '2.1.0', bundleVersion: '3.2.0-prod',
  bundleSha256: 'a1bd1a11c3cf3b9466613b71c413cdcae7b2c47b5bdfc6dc819eff6bf983811c',
} as const
export const REL_3_0_CONTRACT = {
  releaseId: 'rel_3.0.0', schemaVersion: '3.0.0', promptVersion: '3.1.0', engineVersion: '2.1.0',
  workerVersion: '2.1.0', rendererVersion: '2.0.0', bundleVersion: '3.1.0-prod',
  bundleSha256: '3c409bb936cfc07601f72171de193adb2bec9c00dda6ee90f960713b44420052',
} as const
export const REL_2_0_CONTRACT = {
  releaseId: 'rel_2.0.0', schemaVersion: '2.8.0', promptVersion: '3.0.0', engineVersion: '2.0.0',
  workerVersion: '2.0.0', rendererVersion: '1.8.0', bundleVersion: '3.0.0-prod',
  bundleSha256: '049317581e7ee3d1e37d7d225641130afd234e36b91c74b4fab22c6ed5624859',
} as const
export const REL_1_13_CONTRACT = {
  releaseId: 'rel_1.13.0', schemaVersion: '2.8.0', promptVersion: '2.16.0', engineVersion: '1.9.0',
  workerVersion: '1.9.0', rendererVersion: '1.8.0', bundleVersion: '2.16.0-prod',
  bundleSha256: '6ae93dbdd00d756b4cba9ac794cfc6dd710c1317733b76b0ec3613aeb40deb36',
} as const
export const REL_1_12_CONTRACT = {
  releaseId: 'rel_1.12.0', schemaVersion: '2.8.0', promptVersion: '2.16.0', engineVersion: '1.9.0',
  workerVersion: '1.9.0', rendererVersion: '1.7.0', bundleVersion: '2.16.0-prod',
  bundleSha256: '6ae93dbdd00d756b4cba9ac794cfc6dd710c1317733b76b0ec3613aeb40deb36',
} as const
export const PRE_ART_CONTRACT = {
  releaseId: 'rel_1.11.0', schemaVersion: '2.8.0', promptVersion: '2.16.0', engineVersion: '1.9.0',
  workerVersion: '1.8.0', rendererVersion: '1.6.1', bundleVersion: '2.16.0-prod',
  bundleSha256: '6ae93dbdd00d756b4cba9ac794cfc6dd710c1317733b76b0ec3613aeb40deb36',
} as const
export const PREVIOUS_AUTHORING_CONTRACT = {
  releaseId: 'rel_1.10.0', schemaVersion: '2.7.0', promptVersion: '2.15.0', engineVersion: '1.9.0',
  workerVersion: '1.8.0', rendererVersion: '1.6.1', bundleVersion: '2.15.0-prod',
  bundleSha256: '57501b585f1af6793bea3ac87b142244af809cce74978ed31ee1ea3a75649f70',
} as const
export const LEGACY_AUTHORING_CONTRACT = {
  releaseId: 'rel_1.9.1', schemaVersion: '2.6.0', promptVersion: '2.14.1', engineVersion: '1.9.0',
  workerVersion: '1.8.0', rendererVersion: '1.6.1', bundleVersion: '2.14.1-prod',
  bundleSha256: 'd72ca08a83b41c34f64d703541f34d6120d629bc2b0d4919037a749808591211',
} as const
export const desiredAuthoringContract = {
  releaseId: CURRENT_ENGINE_MANIFEST.releaseId, schemaVersion: CURRENT_ENGINE_MANIFEST.schema,
  promptVersion: CURRENT_ENGINE_MANIFEST.prompt, engineVersion: CURRENT_ENGINE_MANIFEST.engine,
  workerVersion: CURRENT_ENGINE_MANIFEST.worker, rendererVersion: CURRENT_ENGINE_MANIFEST.pdfRenderer,
  bundleVersion: `${CURRENT_ENGINE_MANIFEST.prompt}-prod`,
}
export const supportedAuthoringContracts = [desiredAuthoringContract, REL_3_2_2_CONTRACT, REL_3_2_1_CONTRACT, REL_3_2_CONTRACT, REL_3_1_CONTRACT, REL_3_0_CONTRACT, REL_2_0_CONTRACT, REL_1_13_CONTRACT, REL_1_12_CONTRACT, PRE_ART_CONTRACT, PREVIOUS_AUTHORING_CONTRACT, LEGACY_AUTHORING_CONTRACT] as const

export function claimAuthoringContract(context: Record<string, unknown>) {
  const bound = context.activeAuthoringContract
  if (bound === undefined) return desiredAuthoringContract
  if (!bound || typeof bound !== 'object' || Array.isArray(bound)) throw new Error('AUTHORING_CONTRACT_INVALID')
  const contract = bound as Record<string, unknown>
  const supported = supportedAuthoringContracts.find(candidate =>
    Object.entries(desiredAuthoringContract).every(([key]) => contract[key] === candidate[key as keyof typeof desiredAuthoringContract]))
  if (!supported || context.targetReleaseId !== contract.releaseId ||
    typeof contract.bundleSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(contract.bundleSha256)) {
    throw new Error('AUTHORING_CONTRACT_UNSUPPORTED_OR_MISMATCHED')
  }
  return { ...supported, bundleSha256: contract.bundleSha256 }
}
export async function readClaimAuthoringBundle(repoRoot: string, context: Record<string, unknown>): Promise<string> {
  const contract = claimAuthoringContract(context)
  const path = contract.releaseId === desiredAuthoringContract.releaseId
    ? 'packages/generator/bundles/production-authoring-bundle.md'
    : `packages/generator/bundles/${contract.promptVersion}-production-authoring-bundle.md`
  const bytes = await readFile(resolve(repoRoot, path))
  const digest = createHash('sha256').update(bytes).digest('hex')
  if ('bundleSha256' in contract && digest !== contract.bundleSha256) throw new Error('AUTHORING_BUNDLE_HASH_MISMATCH')
  return bytes.toString('utf8')
}
