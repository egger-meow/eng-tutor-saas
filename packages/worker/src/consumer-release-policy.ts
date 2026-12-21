import { REL_3_0_CONTRACT, REL_2_0_CONTRACT, REL_1_13_CONTRACT, REL_1_12_CONTRACT, PRE_ART_CONTRACT, desiredAuthoringContract, LEGACY_AUTHORING_CONTRACT, PREVIOUS_AUTHORING_CONTRACT, claimAuthoringContract } from './authoring-claim-contract.js'

/** Compare immutable authoring metadata; never stamp it with executing consumer versions. */
export function validateConsumerRelease(context: Record<string, unknown>, metadata: Record<string, unknown>): string {
  const bound = context.activeAuthoringContract !== undefined ? claimAuthoringContract(context) : undefined
  const target = context.targetReleaseId ?? bound?.releaseId ?? metadata.releaseId
  const supported = [desiredAuthoringContract, REL_3_0_CONTRACT, REL_2_0_CONTRACT, REL_1_13_CONTRACT, REL_1_12_CONTRACT, PRE_ART_CONTRACT, PREVIOUS_AUTHORING_CONTRACT, LEGACY_AUTHORING_CONTRACT].find(candidate => candidate.releaseId === target)
  if (!supported) throw new Error(`Release mismatch: unsupported consumer target release '${String(target)}'`)
  for (const key of ['releaseId', 'schemaVersion', 'promptVersion', 'engineVersion', 'workerVersion', 'rendererVersion'] as const) {
    if (metadata[key] !== supported[key]) throw new Error(`Release mismatch: immutable metadata ${key} does not match claimed release ${target}`)
  }
  return supported.releaseId
}
