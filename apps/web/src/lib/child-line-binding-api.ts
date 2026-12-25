import { getSupabaseClient } from './supabase'
import { revokeStudyDeskLink, setChildStudyDeskReveal } from './study-desk-api'

export { revokeStudyDeskLink, setChildStudyDeskReveal }

export type ChildLineBindingStatus = {
  bound: boolean
  lineDisplayName: string | null
  isFriend: boolean
  unfollowedAt: string | null
  linkedAt: string | null
  revealResults: boolean
  legacyStudyDeskEnabled: boolean
}

export type ChildLineBindCodeResult = {
  code: string
  expiresAt: string
  shareText: string
  lineShareUrl: string
  addFriendUrl: string
}

export async function getChildLineBindingStatus(childId: string): Promise<ChildLineBindingStatus> {
  const { data, error } = await getSupabaseClient().functions.invoke('child-line-binding', {
    body: { action: 'status', childId },
  })
  if (error || !data) throw error ?? new Error('無法讀取孩子 LINE 綁定狀態')
  return data as ChildLineBindingStatus
}

export async function createChildLineBindCode(childId: string): Promise<ChildLineBindCodeResult> {
  const { data, error } = await getSupabaseClient().functions.invoke('child-line-binding', {
    body: { action: 'create-code', childId },
  })
  if (error || !data) throw error ?? new Error('無法產生孩子 LINE 綁定碼')
  return data as ChildLineBindCodeResult
}

export async function unbindChildLine(childId: string): Promise<ChildLineBindingStatus> {
  const { data, error } = await getSupabaseClient().functions.invoke('child-line-binding', {
    body: { action: 'unbind', childId },
  })
  if (error || !data) throw error ?? new Error('無法解除孩子 LINE 綁定')
  return data as ChildLineBindingStatus
}
