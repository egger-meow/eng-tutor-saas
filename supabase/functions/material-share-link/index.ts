import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
}

const DEFAULT_SITE_URL = 'https://paperbond.jjmowlab.com'
const SHARE_TTL_MS = 30 * 24 * 60 * 60 * 1000

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

async function tokenHash(token: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode('paper-english/material-token-hash/v1'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(token))
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function generateShareToken(): string {
  const bytes = new Uint8Array(36)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/u, '')
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) return json(503, { error: 'server_not_configured' })

  const authHeader = request.headers.get('authorization') ?? ''
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!jwt) return json(401, { error: 'unauthorized' })

  let materialId = ''
  try {
    const body = await request.json() as { materialId?: unknown }
    materialId = typeof body?.materialId === 'string' ? body.materialId.trim() : ''
  } catch {
    return json(400, { error: 'invalid_json' })
  }
  if (!materialId) return json(400, { error: 'material_id_required' })

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: { user }, error: userError } = await client.auth.getUser(jwt)
  if (userError || !user) return json(401, { error: 'unauthorized' })

  const { data: material, error: materialError } = await client
    .from('materials')
    .select('id, child_id, children!inner(id, parent_id)')
    .eq('id', materialId)
    .maybeSingle()

  if (materialError || !material) return json(404, { error: 'material_not_found' })
  const child = Array.isArray(material.children) ? material.children[0] : material.children
  if (!child || child.parent_id !== user.id) return json(403, { error: 'forbidden' })

  const token = generateShareToken()
  const hash = await tokenHash(token)
  const expiresAt = new Date(Date.now() + SHARE_TTL_MS).toISOString()

  const { error: insertError } = await client
    .from('child_material_share_tokens')
    .insert({
      material_id: material.id,
      child_id: material.child_id,
      parent_id: user.id,
      token_hash: hash,
      expires_at: expiresAt,
    })

  if (insertError) {
    console.error('Failed to mint child share link', insertError.message)
    return json(500, { error: 'share_link_unavailable' })
  }

  const siteUrl = (Deno.env.get('PUBLIC_SITE_URL') ?? DEFAULT_SITE_URL).replace(/\/+$/u, '')
  return json(200, {
    url: `${siteUrl}/material?t=${encodeURIComponent(token)}`,
    expiresAt,
  })
})
