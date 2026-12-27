import { getSupabaseClient } from './supabase'
import { legalConfig } from './config'
import { getAnonymousId } from './analytics'
import { recordPendingLegalAcceptance } from './legal-acceptance'
import type { ProfileDraft } from './profile-form'

export type LineAuthFlow = 'login' | 'bind' | 'landing_onboarding'

export type ParentLineBinding = {
  parent_id: string
  line_user_id: string
  line_display_name: string | null
  line_picture_url: string | null
  line_email: string | null
  is_friend: boolean
  unfollowed_at: string | null
  linked_at: string
  updated_at: string
}

export function isLineInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false
  return /\bLine\//i.test(navigator.userAgent || '')
}

export function getAuthErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null
  switch (code) {
    case 'line_cancelled':
      return '您已取消 LINE 登入，可隨時再試或改用 Google／Email 登入。'
    case 'line_invalid_state':
      return 'LINE 登入連結已逾時，請重新點擊登入按鈕。'
    case 'line_login_not_configured':
      return 'LINE 登入目前尚未啟用，請暫時使用 Google 或 Email 登入。'
    case 'line_token_exchange_failed':
    case 'line_id_token_invalid':
    case 'line_missing_token':
    case 'line_missing_sub':
      return 'LINE 驗證失敗，請重新嘗試登入。'
    case 'line_email_existing_account':
      return '偵測到已有相同 Email 的帳號，請先以原方式登入後，再到控制台一鍵綁定 LINE。'
    case 'line_already_bound_other':
      return '此帳號已綁定另一個 LINE 帳號，為保護資料安全無法直接覆蓋。'
    case 'line_child_account_conflict':
      return '這個 LINE 帳號目前已綁定為「孩子書桌帳號」，無法登入或綁定成家長帳號。'
    case 'line_user_create_failed':
    case 'line_session_failed':
      return '帳號建立或登入階段暫時發生問題，請稍後再試或改用 Email 登入。'
    default:
      return '登入過程發生錯誤，請重新嘗試。'
  }
}

export async function startLineAuth(options: {
  flow: LineAuthFlow
  returnPath?: string
  draft?: ProfileDraft
}): Promise<void> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
  if (!supabaseUrl) {
    throw new Error('Supabase URL is missing')
  }

  if (options.flow !== 'bind') {
    recordPendingLegalAcceptance()
  }

  const headers: Record<string, string> = {
    'content-type': 'application/json',
  }

  if (options.flow === 'bind') {
    const { data } = await getSupabaseClient().auth.getSession()
    const accessToken = data.session?.access_token
    if (!accessToken) {
      throw new Error('missing_session')
    }
    headers.authorization = `Bearer ${accessToken}`
  }

  const payload: Record<string, unknown> = {
    flow: options.flow,
    redirectOrigin: window.location.origin,
    returnPath: options.returnPath ?? '/dashboard',
    anonymousId: getAnonymousId(),
    termsVersion: legalConfig.termsVersion,
    privacyVersion: legalConfig.privacyVersion,
  }

  if (options.flow === 'landing_onboarding' && options.draft) {
    payload.draft = options.draft
  }

  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/functions/v1/line-auth-start`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  })

  const data = (await response.json().catch(() => ({}))) as { authorizeUrl?: string; error?: string }
  if (!response.ok || !data.authorizeUrl) {
    throw new Error(data.error || `line_auth_start_failed_${response.status}`)
  }

  window.location.assign(data.authorizeUrl)
}

export async function startGoogleAuth(returnPath = '/dashboard'): Promise<void> {
  recordPendingLegalAcceptance()
  const safePath = returnPath.startsWith('/') && !returnPath.startsWith('//') ? returnPath : '/dashboard'
  const redirectTo = safePath === '/dashboard'
    ? `${window.location.origin}/dashboard`
    : `${window.location.origin}/?next=${encodeURIComponent(safePath)}`
  const { error } = await getSupabaseClient().auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  })
  if (error) throw error
}

export async function fetchParentLineBinding(parentId: string): Promise<ParentLineBinding | null> {
  const { data, error } = await getSupabaseClient()
    .from('parent_line_bindings')
    .select('parent_id, line_user_id, line_display_name, line_picture_url, line_email, is_friend, unfollowed_at, linked_at, updated_at')
    .eq('parent_id', parentId)
    .maybeSingle()

  if (error) throw error
  return (data as ParentLineBinding | null) ?? null
}

export async function unbindParentLine(parentId: string): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('parent_line_bindings')
    .delete()
    .eq('parent_id', parentId)

  if (error) throw error
}
