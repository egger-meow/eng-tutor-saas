import { getSupabaseClient } from './supabase'

export type WordLookupAuthMode =
  | { mode: 'parent' }
  | { mode: 'desk'; token: string }
  | { mode: 'sample' }

export interface WordLookupEntry {
  found: boolean
  cached?: boolean
  word: string
  headword: string
  lemma: string | null
  partOfSpeech: string | null
  ipa: string | null
  audioUrl: string | null
  meaningZh: string | null
  definitionEn: string | null
  source: string
}

const SESSION_CACHE_KEY = 'paperbond:word-lookup-cache:v2'
const MAX_CACHE_ENTRIES = 120
const WORD_CHAR_RE = /[A-Za-z'-]/
const VALID_PHRASE_RE = /^[a-zA-Z][a-zA-Z' -]{0,39}$/
const EDGE_TRIM_RE = /^[\s.,!?;:"'()[\]{}<>—–\-“”‘’•·]+|[\s.,!?;:"'()[\]{}<>—–\-“”‘’•·]+$/gu

const memoryCache = new Map<string, WordLookupEntry>()
const inFlight = new Map<string, { task: Promise<WordLookupEntry>; signal?: AbortSignal }>()
let hydrated = false
let cancelAudio: (() => void) | undefined

function hydrateCache() {
  if (hydrated || typeof window === 'undefined') return
  hydrated = true
  try {
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return
    for (const pair of parsed) {
      if (Array.isArray(pair) && typeof pair[0] === 'string' && pair[1] && typeof pair[1] === 'object') {
        memoryCache.set(pair[0], pair[1] as WordLookupEntry)
      }
    }
  } catch {
    // Ignore storage read errors (e.g. restricted WebView storage)
  }
}

function persistCache() {
  if (typeof window === 'undefined') return
  try {
    const entries = [...memoryCache.entries()].slice(-MAX_CACHE_ENTRIES)
    memoryCache.clear()
    for (const [k, v] of entries) memoryCache.set(k, v)
    window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(entries))
  } catch {
    // Ignore storage quota errors
  }
}

export function normalizeClientLookupWord(raw: string): string | null {
  const normalized = raw
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(EDGE_TRIM_RE, '')
    .trim()
  if (!normalized || normalized.length > 40) return null
  if (!VALID_PHRASE_RE.test(normalized)) return null
  if (normalized.split(' ').filter(Boolean).length > 3) return null
  return normalized
}

export function extractEnglishWordFromRangeText(text: string, offset: number): string | null {
  if (!text) return null
  const clamped = Math.max(0, Math.min(offset, text.length))
  let index = clamped
  if (index === text.length || !WORD_CHAR_RE.test(text[index] ?? '')) {
    if (index > 0 && WORD_CHAR_RE.test(text[index - 1] ?? '')) {
      index -= 1
    } else {
      return null
    }
  }
  let start = index
  let end = index + 1
  while (start > 0 && WORD_CHAR_RE.test(text[start - 1] ?? '')) start -= 1
  while (end < text.length && WORD_CHAR_RE.test(text[end] ?? '')) end += 1
  const raw = text.slice(start, end)
  return normalizeClientLookupWord(raw)
}

export function extractEnglishWordAtPoint(
  clientX: number,
  clientY: number,
  container: HTMLElement | null,
): string | null {
  if (!container || typeof document === 'undefined') return null

  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?: (x: number, y: number) => Range | null
  }

  let node: Node | null = null
  let offset = 0

  if (typeof doc.caretPositionFromPoint === 'function') {
    const pos = doc.caretPositionFromPoint(clientX, clientY)
    if (pos) {
      node = pos.offsetNode
      offset = pos.offset
    }
  } else if (typeof doc.caretRangeFromPoint === 'function') {
    const range = doc.caretRangeFromPoint(clientX, clientY)
    if (range) {
      node = range.startContainer
      offset = range.startOffset
    }
  }

  if (!node || node.nodeType !== Node.TEXT_NODE || !container.contains(node)) {
    return null
  }

  return extractEnglishWordFromRangeText(node.textContent ?? '', offset)
}

export function extractSelectedEnglishPhrase(
  selection: Selection | null,
  container: HTMLElement | null,
): string | null {
  if (!selection || !container || selection.isCollapsed || selection.rangeCount === 0) {
    return null
  }
  const range = selection.getRangeAt(0)
  if (!container.contains(range.commonAncestorContainer)) {
    return null
  }
  return normalizeClientLookupWord(selection.toString())
}

function getWordLookupEndpoint(): { url: string; anonKey: string } {
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || ''
  const anonKey = (
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined
  )?.trim() || ''
  return {
    url: `${supabaseUrl.replace(/\/+$/u, '')}/functions/v1/word-lookup`,
    anonKey,
  }
}

export function clearWordLookupCacheForTests() {
  memoryCache.clear()
  inFlight.clear()
  hydrated = false
}

export async function lookupWord(query: string, auth: WordLookupAuthMode, signal?: AbortSignal): Promise<WordLookupEntry> {
  const display = normalizeClientLookupWord(query)
  if (!display) {
    throw new Error('INVALID_WORD')
  }
  const key = display.toLowerCase()
  hydrateCache()
  const cached = memoryCache.get(key)
  if (cached) {
    return { ...cached, word: display, cached: true }
  }
  const pending = inFlight.get(key)
  if (pending && !pending.signal?.aborted && pending.signal === signal) return pending.task

  const task = (async () => {
    const { url, anonKey } = getWordLookupEndpoint()
    if (!url || !anonKey) {
      throw new Error('LOOKUP_NOT_CONFIGURED')
    }

    const headers: Record<string, string> = {
      'content-type': 'application/json',
      apikey: anonKey,
    }
    const body: Record<string, unknown> = { word: display }

    if (auth.mode === 'desk') {
      headers['x-study-desk-token'] = auth.token
    } else if (auth.mode === 'parent') {
      const { data } = await getSupabaseClient().auth.getSession()
      if (data.session?.access_token) {
        headers.authorization = `Bearer ${data.session.access_token}`
      } else {
        body.context = 'sample'
      }
    } else {
      body.context = 'sample'
    }

    const response = await fetch(url, {
      signal,
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })

    const payload = await response.json().catch(() => ({})) as Partial<WordLookupEntry> & { error?: string }
    if (!response.ok) {
      throw new Error(payload.error || `LOOKUP_HTTP_${response.status}`)
    }

    const entry: WordLookupEntry = {
      found: Boolean(payload.found),
      cached: Boolean(payload.cached),
      word: display,
      headword: typeof payload.headword === 'string' && payload.headword ? payload.headword : display,
      lemma: typeof payload.lemma === 'string' ? payload.lemma : null,
      partOfSpeech: typeof payload.partOfSpeech === 'string' ? payload.partOfSpeech : null,
      ipa: typeof payload.ipa === 'string' ? payload.ipa : null,
      audioUrl: typeof payload.audioUrl === 'string' && payload.audioUrl.startsWith('https://') ? payload.audioUrl : null,
      meaningZh: typeof payload.meaningZh === 'string' ? payload.meaningZh : null,
      definitionEn: typeof payload.definitionEn === 'string' ? payload.definitionEn : null,
      source: typeof payload.source === 'string' ? payload.source : 'none',
    }

    if (entry.found && !signal?.aborted) {
      memoryCache.set(key, entry)
      persistCache()
    }
    return entry
  })().finally(() => {
    if (inFlight.get(key)?.task === task) inFlight.delete(key)
  })

  inFlight.set(key, { task, signal })
  return task
}

export function stopActiveWordAudio() {
  cancelAudio?.()
}

export type PronunciationState = 'idle' | 'loading' | 'playing' | 'error'

export async function playPronunciation(input: {
  word: string
  audioUrl?: string | null
  speech: { speak: (text: string) => void; stop: () => void; isSupported?: boolean }
  signal?: AbortSignal
  onState?: (state: PronunciationState) => void
}): Promise<'audio' | 'tts' | 'none'> {
  const { word, audioUrl, speech, signal, onState } = input
  if (signal?.aborted) return 'none'
  stopActiveWordAudio()
  if (speech.isSupported !== false) speech.stop()

  function fallback() {
    if (signal?.aborted) return 'none'
    if (speech.isSupported !== false && word.trim()) {
      onState?.('idle')
      speech.speak(word)
      return 'tts'
    }
    onState?.('error')
    return 'none'
  }

  if (!audioUrl?.startsWith('https://') || typeof Audio !== 'function') return fallback()
  let audio: HTMLAudioElement
  try { audio = new Audio(audioUrl) } catch { return fallback() }
  onState?.('loading')
  return new Promise(resolve => {
    // A media error and play() rejection can both fire for the same attempt.
    function finish(reason: 'error' | 'stop' | 'end') {
      if (cancelAudio !== cancel) return
      cancelAudio = undefined
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      audio.pause()
      if (reason === 'error') resolve(fallback())
      else {
        if (!signal?.aborted) onState?.('idle')
        resolve(reason === 'end' ? 'audio' : 'none')
      }
    }
    const cancel = () => finish('stop')
    const fail = () => finish('error')
    cancelAudio = cancel
    signal?.addEventListener('abort', cancel, { once: true })
    const timer = setTimeout(fail, 1500)
    audio.addEventListener('ended', () => finish('end'), { once: true })
    audio.addEventListener('error', fail, { once: true })
    try {
      audio.play().then(() => {
        if (cancelAudio !== cancel) return
        clearTimeout(timer)
        onState?.('playing')
        resolve('audio')
      }, fail)
    } catch { fail() }
  })
}
