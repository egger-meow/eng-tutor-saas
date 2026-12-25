import { beforeEach, describe, expect, it, vi } from 'vitest'
import { legalConfig } from './config'
import { emptyProfileDraft } from './profile-form'
import { startLandingOnboarding } from './landing-onboarding-start'

const invoke = vi.fn()

vi.mock('./supabase', () => ({
  getSupabaseClient: vi.fn(() => ({
    functions: { invoke },
  })),
}))

const input = {
  email: ' Parent@Example.COM ',
  draft: emptyProfileDraft,
  anonymousId: 'anon-123',
  redirectOrigin: 'https://paperbond.jjmowlab.com',
}

describe('landing onboarding start client', () => {
  beforeEach(() => invoke.mockReset())

  it('returns accepted from the trusted Edge Function and sends legal + attribution context', async () => {
    invoke.mockResolvedValueOnce({ data: { status: 'accepted' }, error: null })

    await expect(startLandingOnboarding(input)).resolves.toEqual({ status: 'accepted' })
    expect(invoke).toHaveBeenCalledWith('start-landing-onboarding', {
      body: {
        email: 'parent@example.com',
        draft: emptyProfileDraft,
        termsVersion: legalConfig.termsVersion,
        privacyVersion: legalConfig.privacyVersion,
        anonymousId: 'anon-123',
        sessionId: null,
        redirectOrigin: 'https://paperbond.jjmowlab.com',
      },
    })
  })

  it('preserves waitlisted without exposing account classification', async () => {
    invoke.mockResolvedValueOnce({ data: { status: 'waitlisted' }, error: null })

    await expect(startLandingOnboarding(input)).resolves.toEqual({ status: 'waitlisted' })
  })

  it('never leaks transport or Edge Function implementation errors to parents', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { message: 'Edge Function returned a non-2xx status code' } })

    let message = ''
    try {
      await startLandingOnboarding(input)
    } catch (caught) {
      message = caught instanceof Error ? caught.message : String(caught)
    }

    expect(message).toContain('目前無法送出登入信')
    expect(message).not.toContain('Edge Function')
    expect(message).not.toContain('non-2xx')
  })

  it('uses the same human-safe message for unexpected public response shapes', async () => {
    invoke.mockResolvedValueOnce({ data: { accepted: true }, error: null })

    await expect(startLandingOnboarding(input)).rejects.toThrow('目前無法送出登入信')
  })

  it('parses valid initialProgress without leaking materialId and drops malformed stages', async () => {
    const token = 'f'.repeat(64)
    invoke.mockResolvedValueOnce({
      data: {
        status: 'accepted',
        progressToken: token,
        initialProgress: {
          stage: 'ready',
          stageUpdatedAt: '2026-12-26T00:00:00.000Z',
          ready: true,
          materialId: 'secret-mat-id',
        },
      },
      error: null,
    })

    await expect(startLandingOnboarding(input)).resolves.toEqual({
      status: 'accepted',
      progressToken: token,
      initialProgress: {
        stage: 'ready',
        stageUpdatedAt: '2026-12-26T00:00:00.000Z',
        ready: true,
      },
    })

    invoke.mockResolvedValueOnce({
      data: {
        status: 'accepted',
        progressToken: token,
        initialProgress: { stage: 'bogus_stage', ready: false },
      },
      error: null,
    })
    await expect(startLandingOnboarding(input)).resolves.toEqual({
      status: 'accepted',
      progressToken: token,
    })
  })
})
