export interface LandingOnboardingStartInput {
  email: string
  draft: Record<string, unknown>
  termsVersion: string
  privacyVersion: string
  anonymousId: string
  sessionId?: string | null
  redirectOrigin: string
}

export interface LandingOnboardingPrepareInput {
  email: string
  draft: Record<string, unknown>
  termsVersion: string
  privacyVersion: string
  anonymousId: string
  sessionId: string | null
}

export type LandingOnboardingStartStatus = 'accepted' | 'waitlisted'

export type LandingOnboardingProgressStage =
  | 'received'
  | 'queued'
  | 'authoring'
  | 'publishing'
  | 'ready'

export interface LandingOnboardingInitialProgress {
  stage: LandingOnboardingProgressStage
  stageUpdatedAt: string | null
  ready: boolean
}

export interface LandingOnboardingStartDeps {
  prepare: (input: LandingOnboardingPrepareInput) => Promise<string>
  sendMagicLink: (input: { email: string; redirectTo: string }) => Promise<void>
  routeGoldenWeek1?: (input: { token: string; draft: Record<string, unknown> }) => Promise<void>
  activate: (token: string) => Promise<unknown>
  issueProgressToken?: (onboardingToken: string) => Promise<string | null>
  readProgress?: (progressToken: string) => Promise<LandingOnboardingInitialProgress | null>
  sleep: (ms: number) => Promise<void>
  allowedRedirectOrigins: string[]
}

export type LandingOnboardingStartResult = {
  status: LandingOnboardingStartStatus
  progressToken?: string
  initialProgress?: LandingOnboardingInitialProgress
}

const ACTIVATION_ATTEMPTS = 3
const ACTIVATION_RETRY_DELAYS_MS = [100, 250]

function normalizeOrigin(origin: string): string {
  return new URL(origin).origin
}

function buildRedirect(origin: string, anonymousId: string, token: string): string {
  const redirect = new URL('/', origin)
  redirect.searchParams.set('aid', anonymousId)
  redirect.searchParams.set('onboarding', token)
  return redirect.toString()
}

function readActivationStatus(value: unknown): LandingOnboardingStartStatus {
  if (!value || typeof value !== 'object' || !('status' in value)) {
    throw new Error('invalid_activation_status')
  }
  const status = (value as { status?: unknown }).status
  if (status !== 'accepted' && status !== 'waitlisted') {
    throw new Error('invalid_activation_status')
  }
  return status
}

export async function startLandingOnboarding(
  input: LandingOnboardingStartInput,
  deps: LandingOnboardingStartDeps,
): Promise<LandingOnboardingStartResult> {
  const redirectOrigin = normalizeOrigin(input.redirectOrigin)
  const allowedOrigins = deps.allowedRedirectOrigins.map(normalizeOrigin)
  if (!allowedOrigins.includes(redirectOrigin)) {
    throw new Error('invalid_redirect_origin')
  }

  const email = input.email.trim().toLowerCase()
  const token = await deps.prepare({
    email,
    draft: input.draft,
    termsVersion: input.termsVersion,
    privacyVersion: input.privacyVersion,
    anonymousId: input.anonymousId,
    sessionId: input.sessionId?.trim() || null,
  })

  await deps.sendMagicLink({
    email,
    redirectTo: buildRedirect(redirectOrigin, input.anonymousId, token),
  })

  // Best-effort Golden Week-1 classification routing before activation; never blocks admission.
  try {
    await deps.routeGoldenWeek1?.({ token, draft: input.draft })
  } catch {
    // Deterministic DB matching remains the authoritative fallback.
  }

  let lastError: unknown
  for (let attempt = 0; attempt < ACTIVATION_ATTEMPTS; attempt += 1) {
    let activation: unknown
    try {
      activation = await deps.activate(token)
    } catch (error) {
      lastError = error
      if (attempt < ACTIVATION_ATTEMPTS - 1) {
        await deps.sleep(ACTIVATION_RETRY_DELAYS_MS[attempt] ?? 250)
      }
      continue
    }

    const status = readActivationStatus(activation)
    if (status !== 'accepted') return { status }

    // Progress is an enhancement, not part of the admission transaction. If token issuance
    // is temporarily unavailable, onboarding still succeeds and the dashboard can recover it
    // after authentication from the parent-owned progress RPC.
    try {
      const progressToken = await deps.issueProgressToken?.(token)
      if (!progressToken) return { status }
      let initialProgress: LandingOnboardingInitialProgress | null = null
      try {
        initialProgress = (await deps.readProgress?.(progressToken)) ?? null
      } catch {
        initialProgress = null
      }
      return {
        status,
        progressToken,
        ...(initialProgress ? { initialProgress } : {}),
      }
    } catch {
      return { status }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('activation_failed')
}
