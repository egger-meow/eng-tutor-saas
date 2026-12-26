import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import { getPaddleApiBaseUrl } from '../_shared/paddle-plans.ts'

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' })
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const paddleApiKey = Deno.env.get('PADDLE_API_KEY')
  let paddleApiBaseUrl: string
  try {
    paddleApiBaseUrl = getPaddleApiBaseUrl(Deno.env.get('PADDLE_API_BASE_URL'))
  } catch {
    return jsonResponse(503, { error: 'server_not_configured' })
  }
  if (!supabaseUrl || !serviceRoleKey || !paddleApiKey) {
    return jsonResponse(503, { error: 'server_not_configured' })
  }
  if (request.headers.get('authorization') !== `Bearer ${serviceRoleKey}`) {
    return jsonResponse(401, { error: 'authentication_required' })
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: capClaims, error } = await supabase.rpc('claim_expired_capacity_checkouts', { p_limit: 20 })
  if (error) return jsonResponse(500, { error: 'capacity_cleanup_failed' })
  for (const capClaim of capClaims ?? []) {
    const transactionId = capClaim.paddle_transaction_id
    if (typeof transactionId !== 'string') continue
    try {
      const getResponse = await fetch(`${paddleApiBaseUrl}/transactions/${transactionId}`, {
        headers: { authorization: `Bearer ${paddleApiKey}` },
      })
      const getBody = await getResponse.json()
      if (!getResponse.ok) throw new Error(`Paddle GET failed: ${getResponse.status}`)
      const transaction = getBody?.data
      if (transaction?.status === 'canceled') {
        await supabase.rpc('release_capacity_checkout_claim', {
          p_claim_id: capClaim.claim_id,
          p_transaction_id: transactionId,
          p_release_reason: 'transaction_canceled',
        })
      } else if (['draft', 'ready'].includes(transaction?.status)) {
        const cancelResponse = await fetch(`${paddleApiBaseUrl}/transactions/${transactionId}`, {
          method: 'PATCH',
          headers: {
            authorization: `Bearer ${paddleApiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ status: 'canceled' }),
        })
        const cancelBody = await cancelResponse.json()
        if (cancelResponse.ok && cancelBody?.data?.status === 'canceled') {
          await supabase.rpc('release_capacity_checkout_claim', {
            p_claim_id: capClaim.claim_id,
            p_transaction_id: transactionId,
            p_release_reason: 'transaction_canceled',
          })
        }
      }
    } catch (capError) {
      console.error('Capacity checkout claim retained after cleanup failure', transactionId, capError)
    }
  }

  return jsonResponse(200, { examined: capClaims?.length ?? 0 })
})
