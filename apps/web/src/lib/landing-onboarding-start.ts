import { legalConfig } from './config'
import type { ProfileDraft } from './profile-form'
import { getSupabaseClient } from './supabase'
import type { Week1Progress, Week1ProgressStage } from './week1-progress'

export type LandingOnboardingStartStatus = 'accepted' | 'waitlisted'

export interface StartLandingOnboardingInput {
  email: string
  draft: ProfileDraft
  anonymousId: string
  sessionId?: string | null
  redirectOrigin: string
}

export type StartLandingOnboardingResult = {
  status: LandingOnboardingStartStatus
  progressToken?: string
  initialProgress?: Week1Progress
}

const VALID_STAGES = new Set<Week1ProgressStage>(['received', 'queued', 'authoring', 'publishing', 'ready'])

function parseInitialProgress(raw: unknown): Week1Progress | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const row = raw as Record<string, unknown>
  if (typeof row.stage !== 'string' || !VALID_STAGES.has(row.stage as Week1ProgressStage)) {
    return undefined
  }
  const stage = row.stage as Week1ProgressStage
  return {
    stage,
    stageUpdatedAt: typeof row.stageUpdatedAt === 'string' ? row.stageUpdatedAt : null,
    ready: row.ready === true || stage === 'ready',
  }
}

const LANDING_ONBOARDING_SEND_ERROR = '目前無法送出登入信。請稍後再試；如果你剛剛已收到紙屬英文的 Email，請直接使用最新一封登入信，不用再次送出。'

export async function startLandingOnboarding(
  input: StartLandingOnboardingInput,
): Promise<StartLandingOnboardingResult> {
  const normalizedEmail = input.email.trim().toLowerCase()
  if (!normalizedEmail) throw new Error('請輸入 Email。')

  const { data, error } = await getSupabaseClient().functions.invoke('start-landing-onboarding', {
    body: {
      email: normalizedEmail,
      draft: input.draft,
      termsVersion: legalConfig.termsVersion,
      privacyVersion: legalConfig.privacyVersion,
      anonymousId: input.anonymousId,
      sessionId: input.sessionId?.trim() || null,
      redirectOrigin: input.redirectOrigin,
    },
  })

  if (error) throw new Error(LANDING_ONBOARDING_SEND_ERROR)

  const status = data && typeof data === 'object' && 'status' in data
    ? (data as { status?: unknown }).status
    : null

  if (status !== 'accepted' && status !== 'waitlisted') {
    throw new Error(LANDING_ONBOARDING_SEND_ERROR)
  }

  const rawToken = data && typeof data === 'object' && 'progressToken' in data
    ? (data as { progressToken?: unknown }).progressToken
    : undefined
  const progressToken = typeof rawToken === 'string' && /^[0-9a-f]{64}$/u.test(rawToken)
    ? rawToken
    : undefined

  const initialProgress = data && typeof data === 'object' && 'initialProgress' in data
    ? parseInitialProgress((data as { initialProgress?: unknown }).initialProgress)
    : undefined

  return {
    status,
    ...(progressToken ? { progressToken } : {}),
    ...(initialProgress ? { initialProgress } : {}),
  }
}
