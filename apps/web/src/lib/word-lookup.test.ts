import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clearWordLookupCacheForTests,
  extractEnglishWordFromRangeText,
  extractSelectedEnglishPhrase,
  lookupWord,
  normalizeClientLookupWord,
  playPronunciation,
} from './word-lookup'

describe('word-lookup client helpers', () => {
  afterEach(() => {
    clearWordLookupCacheForTests()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('normalizes valid words and rejects invalid selections', () => {
    expect(normalizeClientLookupWord(' “moderators,” ')).toBe('moderators')
    expect(normalizeClientLookupWord('legal code')).toBe('legal code')
    expect(normalizeClientLookupWord('a b c d')).toBeNull()
    expect(normalizeClientLookupWord('中文')).toBeNull()
    expect(normalizeClientLookupWord('x'.repeat(41))).toBeNull()
  })

  it('extracts clicked English word around caret offset', () => {
    const text = 'Anthropic published a new rulebook, called Constitutional AI.'
    expect(extractEnglishWordFromRangeText(text, 12)).toBe('published')
    expect(extractEnglishWordFromRangeText(text, 33)).toBe('rulebook')
    expect(extractEnglishWordFromRangeText(text, 9)).toBe('Anthropic')
    expect(extractEnglishWordFromRangeText(text, 20)).toBe('a')
  })

  it('extracts selected phrase only when inside container', () => {
    const container = { contains: vi.fn((node: unknown) => node === 'inside') } as unknown as HTMLElement
    expect(
      extractSelectedEnglishPhrase(
        {
          isCollapsed: false,
          rangeCount: 1,
          getRangeAt: () => ({ commonAncestorContainer: 'inside' }),
          toString: () => '  legal code. ',
        } as unknown as Selection,
        container,
      ),
    ).toBe('legal code')
    expect(
      extractSelectedEnglishPhrase(
        {
          isCollapsed: false,
          rangeCount: 1,
          getRangeAt: () => ({ commonAncestorContainer: 'outside' }),
          toString: () => 'legal code',
        } as unknown as Selection,
        container,
      ),
    ).toBeNull()
  })

  it('caches found lookups in memory and avoids duplicate network calls', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'anon-key')
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        found: true,
        cached: false,
        word: 'published',
        headword: 'publish',
        lemma: 'publish',
        partOfSpeech: 'v.',
        ipa: 'ˈpʌblɪʃ',
        audioUrl: 'https://example.com/publish-us.mp3',
        meaningZh: '出版；發表',
        definitionEn: 'To issue for public sale.',
        source: 'freedict+mymemory',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const first = await lookupWord('published', { mode: 'desk', token: 'desk-token-123' })
    const second = await lookupWord('Published', { mode: 'desk', token: 'desk-token-123' })

    expect(first.found).toBe(true)
    expect(first.meaningZh).toBe('出版；發表')
    expect(second.cached).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[1]?.headers?.['x-study-desk-token']).toBe('desk-token-123')
  })

  it('plays HTTPS audio first and falls back to speech synthesis on failure', async () => {
    const speak = vi.fn()
    const stop = vi.fn()
    const playOk = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal(
      'Audio',
      class {
        addEventListener = vi.fn()
        play = playOk
        pause = vi.fn()
        currentTime = 0
      },
    )

    const okMode = await playPronunciation({
      word: 'publish',
      audioUrl: 'https://example.com/publish-us.mp3',
      speech: { speak, stop, isSupported: true },
    })
    expect(okMode).toBe('audio')
    expect(playOk).toHaveBeenCalledTimes(1)
    expect(speak).not.toHaveBeenCalled()

    vi.stubGlobal(
      'Audio',
      class {
        addEventListener = vi.fn()
        play = vi.fn().mockRejectedValue(new Error('Autoplay blocked'))
        pause = vi.fn()
        currentTime = 0
      },
    )
    const fallbackMode = await playPronunciation({
      word: 'publish',
      audioUrl: 'https://example.com/publish-us.mp3',
      speech: { speak, stop, isSupported: true },
    })
    expect(fallbackMode).toBe('tts')
    expect(speak).toHaveBeenCalledWith('publish')
  })

  it('cancels pending audio without speaking the previous word on a late failure', async () => {
    const speak = vi.fn()
    const stop = vi.fn()
    const controller = new AbortController()
    const audio = Object.assign(new EventTarget(), { pause: vi.fn(), play: () => new Promise(() => {}) })
    vi.stubGlobal('Audio', function () { return audio })
    const result = playPronunciation({ word: 'past', audioUrl: 'https://example.com/past.mp3',
      speech: { speak, stop }, signal: controller.signal })
    controller.abort()
    audio.dispatchEvent(new Event('error'))
    expect(await result).toBe('none')
    expect(speak).not.toHaveBeenCalled()
    expect(audio.pause).toHaveBeenCalledTimes(1)
  })

  it('reports failure when no audio or speech engine is available', async () => {
    const onState = vi.fn()
    const speech = { isSupported: false, speak: vi.fn(), stop: vi.fn() }
    expect(await playPronunciation({ word: 'past', speech, onState })).toBe('none')
    expect(speech.stop).not.toHaveBeenCalled()
    expect(onState).toHaveBeenCalledWith('error')
  })
})
