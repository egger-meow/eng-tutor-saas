import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { prepare, validate, version, type openAiReviewer } from './review.js'

type Provider = ReturnType<typeof openAiReviewer>
type Job = {
  directory: string
  provider: string
  model: string
  generate: Provider
}

async function run(job: Job, prepared: ReturnType<typeof prepare>) {
  const { raw, ...usage } = await job.generate(prepared.input)
  return {
    version, provider: job.provider, model: job.model, ...usage,
    ...validate(raw, prepared),
  }
}

type Result = Awaited<ReturnType<typeof run>>

// Local runner only. A second process must not pay for an in-flight submission.
async function processOnce(job: Job, prepared: ReturnType<typeof prepare>) {
  const id = createHash('sha256').update(JSON.stringify([
    version, job.provider, job.model, prepared.materialId, prepared.items.map(i => i.questionId), prepared.input,
  ])).digest('hex')
  await mkdir(job.directory, { recursive: true })
  const path = join(job.directory, id + '.json')
  const lock = path + '.lock'
  await writeFile(lock, String(process.pid), { flag: 'wx' })
  try {
    const cached = await readFile(path, 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (cached) return { result: JSON.parse(cached) as Result, cached: true, path }
    const result = await run(job, prepared)
    const pending = path + '.' + randomUUID()
    await writeFile(pending, JSON.stringify(result, null, 2), { mode: 0o600 })
    await rename(pending, path)
    return { result, cached: false, path }
  } finally {
    await unlink(lock)
  }
}

export function afterSubmission(evidence: unknown, job: Job | null) {
  // Snapshot before yielding. The caller can acknowledge submission without waiting for inference.
  if (!job) return Promise.resolve({ status: 'disabled' } as const)
  try {
    const prepared = prepare(evidence)
    return processOnce(job, prepared)
      .then(value => ({ status: 'completed' as const, ...value }))
      .catch((error: unknown) => {
        const code = error instanceof Error ? error.message.match(/^OPENAI_HTTP_\d{3}|^OPENAI_OUTPUT_TRUNCATED|^EEXIST/)?.[0] : null
        return { status: 'failed' as const, code: code ?? 'REVIEW_FAILED' }
      })
  } catch {
    return Promise.resolve({ status: 'failed', code: 'INVALID_SUBMISSION' } as const)
  }
}
