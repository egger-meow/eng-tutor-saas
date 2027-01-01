import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import { hashChildLineAccessToken } from '../_shared/child-line-binding.ts'
import { hashStudyDeskToken } from '../_shared/study-desk-policy.ts'
import {
  buildDictionaryLookupResult,
  generateLemmaCandidates,
  normalizeLookupQuery,
  parseFreeDictionaryPayload,
  parseMyMemoryPayload,
  reviewedMeaning,
  parseWiktionaryZhPayload,
  type ParsedFreeDictionary,
} from '../_shared/word-lookup.ts'

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type, x-study-desk-token',
  'access-control-allow-methods': 'POST, OPTIONS',
}

const MAX_BODY_BYTES = 4096
const LOOKUP_BUDGET_MS = 2400
const RATE_WINDOW_MS = 60_000
const MAX_AUTH_REQ_PER_MIN = 60
const MAX_SAMPLE_REQ_PER_MIN = 30

const rateBuckets = new Map<string, number[]>()

function checkRateLimit(bucketKey: string, maxPerMinute: number): boolean {
  const now = Date.now()
  const cutoff = now - RATE_WINDOW_MS
  const entries = (rateBuckets.get(bucketKey) ?? []).filter((ts) => ts > cutoff)
  if (entries.length >= maxPerMinute) {
    rateBuckets.set(bucketKey, entries)
    return false
  }
  entries.push(now)
  rateBuckets.set(bucketKey, entries)
  if (rateBuckets.size > 2000) {
    for (const [key, list] of rateBuckets) {
      const fresh = list.filter((ts) => ts > cutoff)
      if (fresh.length === 0) rateBuckets.delete(key)
      else rateBuckets.set(key, fresh)
    }
  }
  return true
}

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

function readClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (forwarded) return forwarded
  return 'unknown'
}

async function fetchJsonWithTimeout(url: string, signal: AbortSignal): Promise<{ ok: boolean; status: number; data: unknown }> {
  if (signal.aborted) return { ok: false, status: 0, data: null }
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal,
      headers: {
        accept: 'application/json',
        'user-agent': 'PaperBondWordLookup/1.0 (+https://paperbond.jjmowlab.com)',
      },
    })
    if (!response.ok) return { ok: false, status: response.status, data: null }
    const data = await response.json().catch(() => null)
    return { ok: data !== null, status: response.status, data }
  } catch {
    return { ok: false, status: 0, data: null }
  }
}

async function lookupFreeDictionary(
  key: string,
  wordCount: number,
  signal: AbortSignal,
): Promise<{ dict: ParsedFreeDictionary | null; lemma: string | null }> {
  const attempts = [key]
  if (wordCount === 1) {
    for (const candidate of generateLemmaCandidates(key).slice(0, 2)) {
      attempts.push(candidate)
    }
  }

  let best: { dict: ParsedFreeDictionary; lemma: string } | null = null

  for (const term of attempts) {
    const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term)}`
    const result = await fetchJsonWithTimeout(url, signal)
    if (!result.ok) continue
    const parsed = parseFreeDictionaryPayload(result.data)
    if (!parsed) continue
    if (!best) {
      best = { dict: parsed, lemma: term }
    } else {
      // Backfill missing pronunciation/IPA from the lemma form if the inflected entry lacked them.
      if (!best.dict.audioUrl && parsed.audioUrl) best.dict.audioUrl = parsed.audioUrl
      if (!best.dict.ipa && parsed.ipa) best.dict.ipa = parsed.ipa
      if (!best.dict.definitionEn && parsed.definitionEn) best.dict.definitionEn = parsed.definitionEn
      if (term !== key && !best.dict.audioUrl && !parsed.audioUrl) continue
      best.lemma = best.lemma === key ? term : best.lemma
    }
    if (best.dict.audioUrl && best.dict.ipa) {
      return best
    }
  }
  return best ?? { dict: null, lemma: null }
}

async function lookupChineseMeaning(
  key: string,
  wordCount: number,
  signal: AbortSignal,
): Promise<{ meaningZh: string | null; source: string | null }> {
  const verified = reviewedMeaning(key)
  if (verified) return { meaningZh: verified, source: 'reviewed' }
  const contactEmail = Deno.env.get('WORD_LOOKUP_CONTACT_EMAIL')?.trim()
  const emailParam = contactEmail ? `&de=${encodeURIComponent(contactEmail)}` : ''
  const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(key)}&langpair=en|zh-TW${emailParam}`
  const mmResult = await fetchJsonWithTimeout(mmUrl, signal)
  if (mmResult.ok) {
    const parsed = parseMyMemoryPayload(mmResult.data, key)
    if (parsed) return { meaningZh: parsed, source: 'mymemory' }
  }

  if (wordCount === 1) {
    const wiktUrl = `https://zh.wiktionary.org/w/api.php?action=query&titles=${encodeURIComponent(key)}&prop=extracts&exintro=1&explaintext=1&variant=zh-tw&format=json`
    const wiktResult = await fetchJsonWithTimeout(wiktUrl, signal)
    if (wiktResult.ok) {
      const parsed = parseWiktionaryZhPayload(wiktResult.data, key)
      if (parsed) return { meaningZh: parsed, source: 'wiktionary-zh' }
    }
  }

  return { meaningZh: null, source: null }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const tokenSecret = Deno.env.get('STUDY_DESK_TOKEN_SECRET') ?? serviceRoleKey
  if (!supabaseUrl || !serviceRoleKey || !tokenSecret) {
    return json(503, { error: 'server_not_configured' })
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > MAX_BODY_BYTES) return json(413, { error: 'payload_too_large' })
  const rawBody = await request.text()
  if (rawBody.length > MAX_BODY_BYTES) return json(413, { error: 'payload_too_large' })

  let body: Record<string, unknown>
  try {
    const parsed = JSON.parse(rawBody || '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return json(400, { error: 'invalid_json' })
    }
    body = parsed as Record<string, unknown>
  } catch {
    return json(400, { error: 'invalid_json' })
  }

  const normalized = normalizeLookupQuery(body.word ?? body.query)
  if (!normalized.ok) {
    return json(400, { error: normalized.error })
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Three-mode access control: Study Desk token > Parent JWT > public /sample demo
  const deskToken = request.headers.get('x-study-desk-token')?.trim() ?? ''
  const authHeader = request.headers.get('authorization') ?? ''
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : ''
  const isSample = body.context === 'sample'

  let rateKey = ''
  let maxPerMin = MAX_AUTH_REQ_PER_MIN

  if (deskToken) {
    if (deskToken.length < 32 || deskToken.length > 256) {
      return json(401, { error: 'unauthorized' })
    }
    const childLineHash = await hashChildLineAccessToken(deskToken)
    let { data: resolved, error: resolveError } = await admin
      .rpc('child_line_resolve_access_token', { p_token_hash: childLineHash })
      .maybeSingle()
    if (!resolved && !resolveError) {
      const tokenHash = await hashStudyDeskToken(deskToken, tokenSecret)
      const legacy = await admin
        .rpc('study_desk_resolve_token', { p_token_hash: tokenHash })
        .maybeSingle()
      resolved = legacy.data
      resolveError = legacy.error
    }
    if (resolveError) return json(503, { error: 'lookup_unavailable' })
    if (!resolved?.child_id) return json(401, { error: 'unauthorized' })
    rateKey = `desk:${resolved.child_id}`
  } else if (bearerToken && bearerToken !== anonKey) {
    const { data: userData, error: userError } = await admin.auth.getUser(bearerToken)
    if (userError || !userData?.user?.id) {
      if (isSample) {
        rateKey = `sample:${readClientIp(request)}`
        maxPerMin = MAX_SAMPLE_REQ_PER_MIN
      } else {
        return json(401, { error: 'unauthorized' })
      }
    } else {
      rateKey = `parent:${userData.user.id}`
    }
  } else if (isSample) {
    rateKey = `sample:${readClientIp(request)}`
    maxPerMin = MAX_SAMPLE_REQ_PER_MIN
  } else {
    return json(401, { error: 'unauthorized' })
  }

  if (!checkRateLimit(rateKey, maxPerMin)) {
    return json(429, { error: 'rate_limited' })
  }

  const { key, display, wordCount } = normalized

  // Layer 2: Global non-PII dictionary cache
  const { data: cached, error: cacheReadError } = await admin
    .from('dictionary_cache')
    .select('lookup_key, headword, lemma, part_of_speech, ipa, audio_url, meaning_zh, definition_en, source, hit_count')
    .eq('lookup_key', key)
    .maybeSingle()

  if (!cacheReadError && cached) {
    EdgeRuntime.waitUntil(admin
      .from('dictionary_cache')
      .update({ hit_count: (Number(cached.hit_count) || 1) + 1, updated_at: new Date().toISOString() })
      .eq('lookup_key', key)
      .then(() => undefined, () => undefined))

    return json(200, {
      found: true,
      cached: true,
      word: display,
      headword: cached.headword,
      lemma: cached.lemma,
      partOfSpeech: cached.part_of_speech,
      ipa: cached.ipa,
      audioUrl: cached.audio_url,
      meaningZh: reviewedMeaning(key) ?? cached.meaning_zh,
      definitionEn: cached.definition_en,
      source: cached.source,
    })
  }

  // Layer 3: External public APIs (only sanitized single word/short phrase, never PII)
  // Share one deadline across the dictionary, translation and all lemma retries.
  const signal = AbortSignal.timeout(LOOKUP_BUDGET_MS)
  const [dictResult, zhInitial] = await Promise.all([
    lookupFreeDictionary(key, wordCount, signal),
    lookupChineseMeaning(key, wordCount, signal),
  ])

  let meaningZh = zhInitial.meaningZh
  let meaningSource = zhInitial.source
  if (!meaningZh && dictResult.lemma && dictResult.lemma !== key) {
    const zhLemma = await lookupChineseMeaning(dictResult.lemma, 1, signal)
    meaningZh = zhLemma.meaningZh
    meaningSource = zhLemma.source
  }

  const entry = buildDictionaryLookupResult({
    display,
    key,
    dict: dictResult.dict,
    dictLemma: dictResult.lemma,
    meaningZh,
    meaningSource,
  })

  if (!entry && signal.aborted) return json(504, { error: 'lookup_timeout' })
  if (!entry) {
    return json(200, {
      found: false,
      cached: false,
      word: display,
      headword: display,
      lemma: null,
      partOfSpeech: null,
      ipa: null,
      audioUrl: null,
      meaningZh: null,
      definitionEn: null,
      source: 'none',
    })
  }

  // Partial results after a timeout are useful now, but should not poison future lookups.
  if (!signal.aborted) EdgeRuntime.waitUntil(admin
    .from('dictionary_cache')
    .upsert({
      lookup_key: key,
      headword: entry.headword,
      lemma: entry.lemma,
      part_of_speech: entry.partOfSpeech,
      ipa: entry.ipa,
      audio_url: entry.audioUrl,
      meaning_zh: entry.meaningZh,
      definition_en: entry.definitionEn,
      source: entry.source,
      hit_count: 1,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'lookup_key', ignoreDuplicates: true })
    .then(() => undefined, () => undefined))

  return json(200, {
    found: true,
    cached: false,
    word: display,
    ...entry,
  })
})
