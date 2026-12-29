import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { liveSettings, runOne } from '../../../packages/worker/src/reviewer/live.ts'

Deno.serve(async request => {
  const key = Deno.env.get('REVIEWER_WAKE_TOKEN')
  const stamp = request.headers.get('x-reviewer-time') ?? ''
  const supplied = request.headers.get('x-reviewer-wake') ?? ''
  const encode = new TextEncoder()
  if (request.method !== 'POST' || !key || !/^[0-9]{10}$/.test(stamp) ||
    Math.abs(Date.now() / 1000 - Number(stamp)) > 60 || !/^[a-f0-9]{64}$/.test(supplied) ||
    !timingSafeEqual(encode.encode(createHmac('sha256', key).update(stamp).digest('hex')), encode.encode(supplied))) {
    return new Response(null, { status: 403 })
  }
  try {
    const config = liveSettings(Deno.env.toObject())
    if (!config) return new Response(null, { status: 503 })
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } })
    // The caller cannot supply evidence, a material ID or a provider URL.
    const state = await runOne(async (name, args) => {
      const { data, error } = await client.rpc(name, args)
      if (error) throw new Error('REVIEW_RPC_FAILED')
      return data
    }, config)
    return Response.json({ state }, { status: state === 'failed' ? 502 : 200 })
  } catch {
    return new Response(null, { status: 503 })
  }
})
