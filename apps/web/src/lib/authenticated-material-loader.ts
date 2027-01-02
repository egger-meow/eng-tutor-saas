import type { Material } from './materials'
import type { StudentMaterialProjection } from '../types/student-material'
import { getSupabaseClient } from './supabase'

export type OwnedMaterial = Material & { child_name: string }
export type MaterialLoadState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error' }
  | {
      status: 'ready'
      material: OwnedMaterial
      studentPdfUrl: string | null
      previewError?: boolean
      projectionError?: boolean
      projection?: StudentMaterialProjection | null
    }

// Cache only the immutable lesson within this login. Always recheck current ownership.
type CachedLesson = { id: string; revision: number; childId: string; projection: StudentMaterialProjection }
const lessons = new WeakMap<object, CachedLesson>()

async function readProjection(id: string) {
  try {
    const { data, error } = await getSupabaseClient().rpc('get_student_material_projection', { p_material_id: id }).maybeSingle()
    const projection = !error && data && typeof data === 'object' && 'student_lesson' in data && data.student_lesson ? data as StudentMaterialProjection : null
    return { projection, projectionError: Boolean(error) }
  } catch {
    return { projection: null, projectionError: true }
  }
}

export async function loadAuthenticatedMaterial(materialId: string, userId: string, session?: { user: { id: string } }, pdf = false): Promise<MaterialLoadState> {
  const start = performance.now()
  try {
    if (session && session.user.id !== userId) return { status: 'error' }
    const cached = session && lessons.get(session)
    const pending = cached?.id === materialId ? null : readProjection(materialId)
    const { data, error } = await getSupabaseClient()
      .rpc('get_owned_released_material', { p_material_id: materialId }).maybeSingle()
    if (error) {
      console.warn('material ownership check failed', error.code)
      return { status: 'error' }
    }
    if (!data) return { status: 'not-found' }
    const owned = data as OwnedMaterial
    const hit = cached?.id === materialId && cached.projection.material_id === owned.id && cached.revision === owned.revision && cached.childId === owned.child_id
    const { projection, projectionError } = hit
      ? { projection: { ...cached.projection, child_name: owned.child_name }, projectionError: false }
      : await (owned.id === materialId && pending ? pending : readProjection(owned.id))
    if (projection && (projection.material_id !== owned.id || projection.child_id !== owned.child_id || projection.revision !== owned.revision)) {
      return { status: 'error' }
    }
    if (session && projection) lessons.set(session, { id: materialId, revision: owned.revision, childId: owned.child_id, projection })
    if (projectionError) console.warn('material projection unavailable')
    if (projection && !pdf) {
      return { status: 'ready', material: owned, projection, studentPdfUrl: null }
    }
    let answerUnlockRequiresSubmission = true
    try {
      const client = getSupabaseClient()
      if (typeof client.from === 'function') {
        const { data: matGate } = await client
          .from('materials')
          .select('answer_unlock_requires_submission')
          .eq('id', owned.id)
          .maybeSingle()
        if (matGate && typeof matGate.answer_unlock_requires_submission === 'boolean') {
          answerUnlockRequiresSubmission = matGate.answer_unlock_requires_submission
        }
      }
    } catch {
      // Non-fatal fallback
    }

    const material: OwnedMaterial = {
      ...owned,
      answer_unlock_requires_submission: answerUnlockRequiresSubmission,
    }
    let studentPdfUrl: string | null = null
    let previewError = false

    try {
      const storageClient = getSupabaseClient().storage
      if (storageClient?.from) {
        const { data: signedData, error: signedError } = await storageClient
          .from('weekly-materials')
          .createSignedUrl(material.student_pdf_path, 1800)
        if (signedError || !signedData?.signedUrl) {
          const recovered = await getSupabaseClient().functions.invoke('material-pdf', {
            body: { materialId: owned.id, kind: 'student' },
          })
          if (!recovered.error && recovered.data?.state === 'ready' && typeof recovered.data.url === 'string') {
            studentPdfUrl = recovered.data.url
          } else {
            previewError = true
          }
        } else {
          studentPdfUrl = signedData.signedUrl
        }
      }
    } catch {
      console.warn('Student PDF preview unavailable')
      previewError = true
    }

    return {
      status: 'ready',
      material,
      studentPdfUrl,
      previewError,
      projectionError,
      projection,
    }
  } catch {
    console.warn('material request failed')
    return { status: 'error' }
  } finally {
    try { performance.measure?.(pdf ? 'parent-pdf' : 'parent-material', { start }) } catch { /* Older webviews */ }
  }
}
