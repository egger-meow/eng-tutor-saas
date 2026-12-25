import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import { startLandingOnboarding } from '../_shared/landing-onboarding-start.ts'
import type { LandingOnboardingProgressStage } from '../_shared/landing-onboarding-start.ts'
import { routeGoldenWeek1ForOnboardingToken } from '../_shared/golden-week1-router.ts'
import {
  dispatchWeek1WakeDoorbells,
  resolveWeek1GitHubConfig,
} from '../_shared/week1-fast-dispatch.ts'
import { onboardingAdmissionKey, readOnboardingBody, OnboardingPayloadTooLarge } from '../_shared/onboarding-admission.ts'

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
}

const allowedRedirectOrigins = [
  'https://paperbond.jjmowlab.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  })
}

function requiredString(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string') throw new Error(`invalid_${field}`)
  const clean = value.trim()
  if (!clean || clean.length > maxLength) throw new Error(`invalid_${field}`)
  return clean
}

function optionalString(value: unknown, field: string, maxLength: number): string | null {
  if (value === undefined || value === null || value === '') return null
  return requiredString(value, field, maxLength)
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) return json(503, { error: 'server_not_configured' })

  try {
    if (Number(request.headers.get('content-length') ?? 0) > 64 * 1024) return json(413, { error: 'invalid_request' })
    const body = await readOnboardingBody(request)
    const draft = body.draft
    if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
      return json(400, { error: 'invalid_request' })
    }

    const client = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const email = requiredString(body.email, 'email', 320)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: 'invalid_request' })
    const admission = await client.rpc('consume_onboarding_admission', {
      p_email_hash: await onboardingAdmissionKey(email, serviceRoleKey),
    })
    if (admission.error) throw new Error('admission_unavailable')
    if (admission.data !== true) return json(429, { error: 'temporarily_unavailable' })

    const result = await startLandingOnboarding({
      email,
      draft: draft as Record<string, unknown>,
      termsVersion: requiredString(body.termsVersion, 'terms_version', 100),
      privacyVersion: requiredString(body.privacyVersion, 'privacy_version', 100),
      anonymousId: requiredString(body.anonymousId, 'anonymous_id', 64),
      sessionId: optionalString(body.sessionId, 'session_id', 64),
      redirectOrigin: requiredString(body.redirectOrigin, 'redirect_origin', 512),
    }, {
      allowedRedirectOrigins,
      prepare: async (input) => {
        const { data, error } = await client.rpc('prepare_landing_onboarding', {
          p_email: input.email,
          p_draft: input.draft,
          p_terms_version: input.termsVersion,
          p_privacy_version: input.privacyVersion,
          p_anonymous_id: input.anonymousId,
          p_session_id: input.sessionId,
        })
        if (error) throw error
        if (typeof data !== 'string' || !data.trim()) throw new Error('prepare_failed')
        return data
      },
      sendMagicLink: async ({ email, redirectTo }) => {
        const { error } = await client.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: redirectTo,
            shouldCreateUser: true,
          },
        })
        if (error) throw error
      },
      routeGoldenWeek1: async ({ token, draft: draftObj }) => {
        await routeGoldenWeek1ForOnboardingToken(
          client,
          { token, draft: draftObj },
          {
            geminiApiKey: Deno.env.get('GEMINI_API_KEY'),
            geminiBaseUrl: Deno.env.get('GEMINI_API_BASE_URL'),
            model: Deno.env.get('GOLDEN_ROUTER_MODEL'),
          },
        )
      },
      activate: async (token) => {
        const { data, error } = await client.rpc('activate_landing_onboarding', { p_token: token })
        if (error) throw error
        return data
      },
      issueProgressToken: async (token) => {
        const { data, error } = await client.rpc('worker_issue_week1_progress_token_for_onboarding', {
          p_onboarding_token: token,
        })
        if (error) throw error
        return typeof data === 'string' && data ? data : null
      },
      readProgress: async (progressToken) => {
        const { data, error } = await client.rpc('worker_read_week1_progress_token', {
          p_token: progressToken,
        })
        if (error || !data || typeof data !== 'object') return null
        const row = data as Record<string, unknown>
        const stage = row.stage
        if (
          stage !== 'received' &&
          stage !== 'queued' &&
          stage !== 'authoring' &&
          stage !== 'publishing' &&
          stage !== 'ready'
        ) {
          return null
        }
        return {
          stage: stage as LandingOnboardingProgressStage,
          stageUpdatedAt: typeof row.stageUpdatedAt === 'string' ? row.stageUpdatedAt : null,
          ready: row.ready === true || stage === 'ready',
        }
      },
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    })

    // Admission is already committed. GitHub is only a best-effort doorbell; any failure here
    // must never turn a successful onboarding into a red error screen.
    if (result.status === 'accepted') {
      const githubConfig = resolveWeek1GitHubConfig((name) => Deno.env.get(name))
      if (githubConfig) {
        try {
          await dispatchWeek1WakeDoorbells(client, githubConfig)
        } catch {
          console.warn('[week1-fast] immediate wake doorbell failed; outbox retained')
        }
      }
    }

    return json(200, result)
  } catch (error) {
    if (error instanceof OnboardingPayloadTooLarge) return json(413, { error: 'invalid_request' })
    const message = error instanceof Error ? error.message : String(error)
    const clientError = error instanceof SyntaxError || message.startsWith('invalid_') || message.includes('Invalid ')
    if (!clientError) console.error('Landing onboarding start failed')
    return json(clientError ? 400 : 503, { error: clientError ? 'invalid_request' : 'temporarily_unavailable' })
  }
})
