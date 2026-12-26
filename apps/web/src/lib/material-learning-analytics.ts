import { getSupabaseClient } from './supabase'

export type MaterialLearningEvent =
  | 'material_opened'
  | 'answer_started'
  | 'save_failed'
  | 'student_downloaded'
  | 'parent_downloaded'
  | 'desk_link_shared'
  | 'desk_opened'
  | 'first_question_answered'
  | 'stage_completed'
  | 'next_day_returned'

// Fixed arguments only: no URLs, attribution, names, answers, or arbitrary metadata.
// Telemetry is best effort and must never block reading, saving, or submission.
export async function recordMaterialLearningEvent(
  materialId: string,
  event: MaterialLearningEvent,
  stageId?: string,
): Promise<void> {
  try {
    await getSupabaseClient().rpc('record_material_learning_event', {
      p_material_id: materialId,
      p_event_name: event,
      ...(stageId ? { p_stage_id: stageId } : {}),
    })
  } catch { /* A missing telemetry endpoint must not interrupt the lesson. */ }
}
