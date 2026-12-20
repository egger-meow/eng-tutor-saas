import { getSupabaseClient } from './supabase'

export type ReadingMode = 'explore' | 'serial'

export type SerialEpisodeChoice = {
  id: string
  labelZh: string
  teaserZh: string
  knowledgeAngleHint: string
}

export type SerialEpisodeData = {
  arcId: string
  arcTitleZh: string
  episodeNumber: 1 | 2 | 3
  totalEpisodes: 3
  recapZh?: string
  cliffhangerZh?: string
  nextChoices?: SerialEpisodeChoice[]
  finaleNoteZh?: string
  continuityUpdateZh: string
}

export type ActiveSerialArcSummary = {
  id: string
  status: 'active' | 'completed' | 'abandoned'
  titleZh: string
  premiseZh: string
  totalEpisodes: 3
  currentEpisode: number
  pendingChoiceId: string | null
  pendingChoiceLabelZh: string | null
  pendingChoiceSourceMaterialId: string | null
  updatedAt: string
}

export type ChildSerialStatus = {
  childId: string
  readingMode: ReadingMode
  examSprintPaused: boolean
  activeArc: ActiveSerialArcSummary | null
}

export function readSerialEpisode(lesson: unknown): SerialEpisodeData | null {
  if (!lesson || typeof lesson !== 'object') return null
  const raw = (lesson as Record<string, unknown>).serialEpisode
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const ep = obj.episodeNumber
  if (ep !== 1 && ep !== 2 && ep !== 3) return null
  if (typeof obj.arcId !== 'string' || typeof obj.arcTitleZh !== 'string') return null
  const choicesRaw = Array.isArray(obj.nextChoices) ? obj.nextChoices : undefined
  const nextChoices = choicesRaw
    ?.filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c) => ({
      id: String(c.id ?? ''),
      labelZh: String(c.labelZh ?? ''),
      teaserZh: String(c.teaserZh ?? ''),
      knowledgeAngleHint: String(c.knowledgeAngleHint ?? ''),
    }))
    .filter((c) => c.id && c.labelZh)
  return {
    arcId: obj.arcId,
    arcTitleZh: obj.arcTitleZh,
    episodeNumber: ep,
    totalEpisodes: 3,
    recapZh: typeof obj.recapZh === 'string' && obj.recapZh.trim() ? obj.recapZh.trim() : undefined,
    cliffhangerZh: typeof obj.cliffhangerZh === 'string' && obj.cliffhangerZh.trim() ? obj.cliffhangerZh.trim() : undefined,
    nextChoices: nextChoices && nextChoices.length === 2 ? nextChoices : undefined,
    finaleNoteZh: typeof obj.finaleNoteZh === 'string' && obj.finaleNoteZh.trim() ? obj.finaleNoteZh.trim() : undefined,
    continuityUpdateZh: typeof obj.continuityUpdateZh === 'string' ? obj.continuityUpdateZh.trim() : '',
  }
}

export async function getChildSerialStatus(childId: string): Promise<ChildSerialStatus> {
  const { data, error } = await getSupabaseClient().rpc('get_child_serial_status', {
    p_child_id: childId,
  })
  if (error) throw error
  return data as ChildSerialStatus
}

export async function setChildReadingMode(childId: string, mode: ReadingMode): Promise<ChildSerialStatus> {
  const { data, error } = await getSupabaseClient().rpc('set_child_reading_mode', {
    p_child_id: childId,
    p_mode: mode,
  })
  if (error) throw error
  return data as ChildSerialStatus
}

export async function startNewSerialArc(childId: string): Promise<ChildSerialStatus> {
  const { data, error } = await getSupabaseClient().rpc('start_new_serial_arc', {
    p_child_id: childId,
  })
  if (error) throw error
  return data as ChildSerialStatus
}

export async function saveSerialEpisodeChoice(
  materialId: string,
  choiceId: string,
): Promise<{
  arcId: string
  materialId: string
  episodeNumber: number
  selectedChoiceId: string
  selectedChoiceLabelZh: string
}> {
  const { data, error } = await getSupabaseClient().rpc('save_serial_episode_choice', {
    p_material_id: materialId,
    p_choice_id: choiceId,
  })
  if (error) throw error
  return data as {
    arcId: string
    materialId: string
    episodeNumber: number
    selectedChoiceId: string
    selectedChoiceLabelZh: string
  }
}
