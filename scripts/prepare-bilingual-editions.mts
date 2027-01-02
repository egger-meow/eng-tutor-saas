// Offline R4 candidates only. Preserve the reviewed R3 source, job, fingerprint and publication paths.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { readingHeading } from '../apps/web/src/lib/reading-headings.ts'
import { computeCanonicalSha256, loadLocalGoldenPackets, validateGoldenPacketEnvelope } from '../packages/worker/src/golden-week1-library.ts'

const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const root = resolve('output/pdf/bilingual-r4')
const tracker = JSON.parse(await readFile('docs/golden-week1-r3-tracker.json', 'utf8'))
const original = new Map(tracker.variants.map((v: { variantSlug: string }) => [v.variantSlug, v] as const))
const packets = await loadLocalGoldenPackets('content/golden-week1')
assert.equal(packets.length, original.size)
function bilingual(value: string) {
  const { en, zh } = readingHeading(value)
  assert(zh && en === value, 'Missing reviewed heading for ' + value)
  return en + '｜' + zh
}

const candidates = packets.map(packet => {
  const row = original.get(packet.slug) as { finalSha256: string; publicationSlug: string; familySlug: string }
  assert.equal(computeCanonicalSha256(packet.canonicalSource), row.finalSha256)
  assert.match(row.publicationSlug, /-r3(?:-m(?:60|90|120))?$/)
  const slug = row.publicationSlug.replace(/-r3(?=-m|$)/, '-r4')
  const reading = packet.canonicalSource.studentLesson.reading
  reading.title = bilingual(reading.title)
  for (const block of reading.blocks) if (block.type === 'subheading') block.text = bilingual(block.text)
  return { row, envelope: { ...packet, slug, isActive: false }, contentSha256: computeCanonicalSha256(packet.canonicalSource) }
})

assert.equal(new Set(candidates.map(c=>c.envelope.slug)).size, original.size)
const files = ['pnpm-lock.yaml','packages/worker/src/golden-week1-library.ts','scripts/prepare-bilingual-editions.mts']
for (const folder of ['packages/pdf/src','packages/generator/src']) {
  for (const name of await readdir(folder,{recursive:true})) {
    if (name.endsWith('.ts') && !name.endsWith('.test.ts')) files.push(folder+'/'+name.replaceAll('\\','/'))
  }
}
const toolchain = createHash('sha256').update([process.version,process.platform,process.arch].join('/'))
for (const file of files.sort()) toolchain.update(file).update(hash(await readFile(file)))
const version = toolchain.digest('hex')
const render = process.argv.includes('--render')
const filter = process.argv.find(a=>a.startsWith('--slug='))?.slice(7)
const selected = candidates.filter(c=>filter===undefined || c.envelope.slug===filter)
assert(selected.length, 'Unknown candidate')
console.log({version, candidates:selected.length, render})
async function existing(path:string) {
  try { return await readFile(path) } catch(error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}
async function save(path:string, bytes:Uint8Array|string) {
  const temp = path+'.'+process.pid+'.partial'
  await writeFile(temp,bytes)
  await rename(temp,path)
}
async function prepare(candidate:typeof candidates[number]) {
  const { envelope, contentSha256, row } = candidate
  const dir = resolve(root,envelope.slug)
  await mkdir(dir,{recursive:true})
  const file = resolve(dir,'candidate.json')
  const json = JSON.stringify({ row, contentSha256, envelope },null,2)
  const same = (await existing(file))?.toString() === json
  if (!same) await save(file,json)
  if (!render) return same ? 'unchanged' : 'prepared'
  const check = resolve(dir,'inspection.json')
  const paths = ['student.pdf','parent-answer.pdf'].map(n=>resolve(dir,n))
  const previous = await existing(check)
  let record
  try { record = JSON.parse(previous?.toString() ?? 'null') } catch { console.warn('Invalid checkpoint', envelope.slug) }
  const candidateHash = hash(Buffer.from(json))
  const [student, parentAnswer] = await Promise.all(paths.map(existing))
  const matched = same && record?.contentSha256 === contentSha256 && student && parentAnswer &&
    record.student === hash(student) && record.parent === hash(parentAnswer)
  if (matched && record.version===version && record.candidateHash===candidateHash &&
      record.inspection && record.inspectionHash===hash(Buffer.from(JSON.stringify(record.inspection)))) return 'reused'
  // Explicit one-time import of local interrupted pre-checkpoint batch. Reinspect both PDFs.
  const importPair = matched && !record.version && process.argv.includes('--inspect-legacy') && student && parentAnswer
    ? {student,parentAnswer} : undefined
  const result = await validateGoldenPacketEnvelope(envelope, importPair ? {render:async()=>importPair} : {})
  assert(result.valid && result.pdfBytes && result.inspection, envelope.slug+' '+JSON.stringify(result.errors))
  assert.equal(contentSha256, result.contentSha256)
  const pair = result.pdfBytes
  if (!importPair) {
    await save(paths[0],pair.student)
    await save(paths[1],pair.parentAnswer)
  }
  await save(check,JSON.stringify({version,candidateHash,contentSha256,student:hash(pair.student),
    parent:hash(pair.parentAnswer),inspection:result.inspection,
    inspectionHash:hash(Buffer.from(JSON.stringify(result.inspection))) }))
  return importPair ? 'reinspected' : 'rendered'
}
let index=0
const counts: Record<string,number> = {}
async function worker() {
  while (index<selected.length) {
    const candidate = selected[index++]
    try {
      const status = await prepare(candidate)
      counts[status]=(counts[status]??0)+1
      console.log(status,candidate.envelope.slug)
    } catch(error) {
      console.error('Failed',candidate.envelope.slug,error)
      process.exitCode=1
    }
  }
}
await Promise.all([worker(),worker(),worker()])
console.log(JSON.stringify(counts))
