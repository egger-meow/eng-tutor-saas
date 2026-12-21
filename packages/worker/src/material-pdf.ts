import { CURRENT_PDF_RENDERER_VERSION, parseWeeklyLesson, type CurriculumPackage } from '@paper-english/generator'
import { inspectPdf, renderCurriculumPackageBytes, renderLessonPdfBytes } from '@paper-english/pdf'
import { PRE_ART_CONTRACT, REL_1_12_CONTRACT, REL_2_0_CONTRACT, REL_3_0_CONTRACT } from './authoring-claim-contract.js'
import type { WorkerClient } from './pipeline.js'

type PdfClaim = { id: string; leaseToken: string; path: string; kind: 'student' | 'parent'; canonicalSource: unknown }

export async function purgeMaterialPdfGarbage(client: WorkerClient, limit = 20): Promise<{ deleted: number }> {
  const listed = await client.rpc('list_material_pdf_garbage', { p_limit: limit })
  if (listed.error) throw new Error('PDF cleanup listing failed')
  let deleted = 0
  for (const item of (listed.data ?? []) as Array<{ storage_path: string }>) {
    // Only lease-specific cache objects are eligible. Never delete canonical publication paths.
    if (!/^[0-9a-f-]{36}\/pdf-cache\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.pdf$/.test(item.storage_path)) {
      throw new Error('Unsafe PDF cleanup path')
    }
    const removed = await client.storage.from('weekly-materials').remove([item.storage_path])
    if (removed.error) throw new Error('PDF cleanup removal failed')
    const acknowledged = await client.rpc('acknowledge_material_pdf_garbage', { p_path: item.storage_path })
    if (acknowledged.error) throw new Error('PDF cleanup acknowledgement failed')
    deleted += 1
  }
  return { deleted }
}

export async function renderMaterialPdf(source: unknown, kind: 'student' | 'parent'): Promise<Uint8Array> {
  // Read-only replay of already-published source; never rerun today's authoring quality gates against history.
  const isCurriculum = source !== null && typeof source === 'object' && 'studentLesson' in source
  const pair = isCurriculum
    ? await renderCurriculumPackageBytes(source as CurriculumPackage)
    : await renderLessonPdfBytes(parseWeeklyLesson(source))
  const bytes = kind === 'student' ? pair.student : pair.parentAnswer
  await inspectPdf(bytes, kind)
  return bytes
}

export async function processMaterialPdfs(client: WorkerClient, limit = 5,
  render = renderMaterialPdf): Promise<{ ready: number; failed: number }> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw new Error('PDF limit must be an integer from 1 to 10')
  // Consumers are deployed before activation. Follow the live cache version during that window.
  const active = await client.rpc('worker_current_authoring_contract', {})
  const renderer = (active.data as { rendererVersion?: string } | null)?.rendererVersion
  const supportedRenderers = new Set<string | undefined>([
    CURRENT_PDF_RENDERER_VERSION,
    REL_3_0_CONTRACT.rendererVersion,
    REL_2_0_CONTRACT.rendererVersion,
    REL_1_12_CONTRACT.rendererVersion,
    PRE_ART_CONTRACT.rendererVersion,
  ])
  if (active.error || !supportedRenderers.has(renderer)) {
    throw new Error('Unsupported active PDF renderer')
  }
  const result = { ready: 0, failed: 0 }
  for (let index = 0; index < limit; index += 1) {
    const claimed = await client.rpc('claim_material_pdf', { p_renderer: renderer })
    if (claimed.error) throw new Error('PDF claim failed')
    const claim = claimed.data as PdfClaim | null
    if (!claim) break
    try {
      const started = performance.now()
      const bytes = await render(claim.canonicalSource, claim.kind)
      const uploaded = await client.storage.from('weekly-materials').upload(claim.path, bytes, { contentType: 'application/pdf', upsert: false })
      if (uploaded.error) throw new Error('PDF upload failed')
      const completed = await client.rpc('finish_material_pdf', {
        p_id: claim.id, p_lease: claim.leaseToken, p_path: claim.path,
        p_bytes: bytes.byteLength, p_render_ms: Math.round(performance.now() - started),
      })
      if (completed.error || completed.data !== true) throw new Error('PDF completion lease expired')
      result.ready += 1
    } catch {
      const failed = await client.rpc('fail_material_pdf', { p_id: claim.id, p_lease: claim.leaseToken })
      if (failed.error) throw new Error('PDF failure recording failed')
      result.failed += 1
    }
  }
  return result
}
