// Read-only. No claims, storage writes or learner material access.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { desiredAuthoringContract, readClaimAuthoringBundle } from '../packages/worker/src/authoring-claim-contract.ts'

const secret=process.env.AUTHORING_BRIDGE_SECRET
assert(secret,'Missing AUTHORING_BRIDGE_SECRET')
const response=await fetch('https://ykzszjrqynrhgdhoeovo.supabase.co/functions/v1/authoring-bridge/contract',{
  headers:{authorization:'Bearer '+secret},redirect:'error',signal:AbortSignal.timeout(15000),
})
assert.equal(response.status,200,'GET /contract failed')
const contract=await response.json()
const {bundleSha256,...identity}=contract
assert.deepEqual(identity,desiredAuthoringContract)
const bundle=await readClaimAuthoringBundle(process.cwd(),{
  activeAuthoringContract:contract,targetReleaseId:identity.releaseId,
})
assert.equal(createHash('sha256').update(bundle).digest('hex'),bundleSha256)
console.log({release:identity.releaseId,version:identity.bundleVersion,bundleSha256})
