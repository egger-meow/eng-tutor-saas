import { describe, expect, it, vi } from 'vitest'
import { dispatchWeek1PublishDoorbells, dispatchWeek1WakeDoorbells, resolveWeek1GitHubConfig } from './week1-fast-dispatch.ts'

describe('week1-fast-dispatch wake modes', () => {
  it('resolves pr_comment mode only when wakePrNumber is present, and allows repository_dispatch without wakePrNumber', () => {
    expect(resolveWeek1GitHubConfig(() => undefined)).toBeNull()
    expect(
      resolveWeek1GitHubConfig((k) => ({ GITHUB_WEEK1_TOKEN: 'tok' }[k])),
    ).toBeNull()
    expect(
      resolveWeek1GitHubConfig((k) => ({
        GITHUB_WEEK1_TOKEN: 'tok',
        GITHUB_WEEK1_WAKE_PR_NUMBER: '42',
      }[k])),
    ).toEqual({
      token: 'tok',
      repo: 'egger-meow/eng-tutor-saas',
      wakePrNumber: '42',
      wakeMode: 'pr_comment',
    })
    expect(
      resolveWeek1GitHubConfig((k) => ({
        GITHUB_WEEK1_TOKEN: 'tok',
        WEEK1_WAKE_MODE: 'repository_dispatch',
      }[k])),
    ).toEqual({
      token: 'tok',
      repo: 'egger-meow/eng-tutor-saas',
      wakePrNumber: undefined,
      wakeMode: 'repository_dispatch',
    })
    expect(
      resolveWeek1GitHubConfig((k) => ({
        GITHUB_WEEK1_TOKEN: 'tok',
        WEEK1_WAKE_MODE: 'disabled',
      }[k])),
    ).toEqual({
      token: 'tok',
      repo: 'egger-meow/eng-tutor-saas',
      wakePrNumber: undefined,
      wakeMode: 'disabled',
    })
  })

  it('skips wake doorbells without claiming or calling GitHub when disabled, while keeping publish doorbells active', async () => {
    const rpc = vi.fn(async (name: string) => {
      if (name === 'worker_claim_week1_publish_outbox') return { data: [{ id: 'pub-1' }], error: null }
      if (name === 'worker_finish_week1_publish_outbox') return { data: true, error: null }
      throw new Error(`Unexpected rpc: ${name}`)
    })
    const fetchCalls: Array<{ url: string; body: Record<string, unknown> }> = []
    const fetchStub = (async (url: RequestInfo | URL, init?: RequestInit) => {
      fetchCalls.push({ url: String(url), body: JSON.parse(String(init?.body)) })
      return new Response(null, { status: 204 })
    }) as typeof fetch

    const config = resolveWeek1GitHubConfig((k) => ({
      GITHUB_WEEK1_TOKEN: 'tok',
      WEEK1_WAKE_MODE: 'disabled',
    }[k]))!

    const wakeRes = await dispatchWeek1WakeDoorbells({ rpc }, config, fetchStub)
    expect(wakeRes).toEqual({ attempted: 0, sent: 0, failed: 0 })
    expect(rpc).not.toHaveBeenCalled()
    expect(fetchCalls).toHaveLength(0)

    const publishRes = await dispatchWeek1PublishDoorbells({ rpc }, config, fetchStub)
    expect(publishRes).toEqual({ attempted: 1, sent: 1, failed: 0 })
    expect(rpc).toHaveBeenCalledWith('worker_claim_week1_publish_outbox', { p_limit: 10 })
    expect(rpc).toHaveBeenCalledWith('worker_finish_week1_publish_outbox', {
      p_id: 'pub-1',
      p_success: true,
      p_error_code: null,
    })
    expect(fetchCalls).toHaveLength(1)
    expect(fetchCalls[0].url).toContain('/dispatches')
    expect(fetchCalls[0].body).toEqual({ event_type: 'week1-fast-publish', client_payload: {} })
  })

  it('dispatches PR comment in pr_comment mode, payload-free repository_dispatch in repository_dispatch mode, and both in both mode', async () => {
    const makeClient = () => ({
      rpc: vi.fn(async (name: string) => {
        if (name === 'worker_claim_week1_wake_outbox') return { data: [{ id: 'wake-1' }], error: null }
        if (name === 'worker_finish_week1_wake_outbox') return { data: true, error: null }
        throw new Error(`Unexpected rpc: ${name}`)
      }),
    })

    // 1. pr_comment
    const prCalls: Array<{ url: string; body: Record<string, unknown> }> = []
    const prRes = await dispatchWeek1WakeDoorbells(
      makeClient(),
      { token: 'tok', repo: 'egger-meow/eng-tutor-saas', wakePrNumber: '42', wakeMode: 'pr_comment' },
      (async (url: RequestInfo | URL, init?: RequestInit) => {
        prCalls.push({ url: String(url), body: JSON.parse(String(init?.body)) })
        return new Response('', { status: 201 })
      }) as typeof fetch,
    )
    expect(prRes).toEqual({ attempted: 1, sent: 1, failed: 0 })
    expect(prCalls).toHaveLength(1)
    expect(prCalls[0].url).toContain('/issues/42/comments')
    expect(prCalls[0].body).toEqual({ body: 'week1-wake:v1:wake-1' })

    // 2. repository_dispatch
    const dispatchCalls: Array<{ url: string; body: Record<string, unknown> }> = []
    const dispatchRes = await dispatchWeek1WakeDoorbells(
      makeClient(),
      { token: 'tok', repo: 'egger-meow/eng-tutor-saas', wakeMode: 'repository_dispatch' },
      (async (url: RequestInfo | URL, init?: RequestInit) => {
        dispatchCalls.push({ url: String(url), body: JSON.parse(String(init?.body)) })
        return new Response(null, { status: 204 })
      }) as typeof fetch,
    )
    expect(dispatchRes).toEqual({ attempted: 1, sent: 1, failed: 0 })
    expect(dispatchCalls).toHaveLength(1)
    expect(dispatchCalls[0].url).toContain('/dispatches')
    expect(dispatchCalls[0].body).toEqual({ event_type: 'week1-fast-author', client_payload: {} })

    // 3. both
    const bothCalls: string[] = []
    const bothRes = await dispatchWeek1WakeDoorbells(
      makeClient(),
      { token: 'tok', repo: 'egger-meow/eng-tutor-saas', wakePrNumber: '42', wakeMode: 'both' },
      (async (url: RequestInfo | URL) => {
        bothCalls.push(String(url))
        return new Response(null, { status: 204 })
      }) as typeof fetch,
    )
    expect(bothRes).toEqual({ attempted: 1, sent: 1, failed: 0 })
    expect(bothCalls).toHaveLength(2)
  })
})
