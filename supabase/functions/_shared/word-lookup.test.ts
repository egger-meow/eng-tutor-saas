import { describe, expect, it } from 'vitest'
import {
  buildDictionaryLookupResult,
  convertCommonSimplifiedToTraditional,
  generateLemmaCandidates,
  normalizeLookupQuery,
  parseFreeDictionaryPayload,
  parseMyMemoryPayload,
  parseWiktionaryZhPayload,
} from './word-lookup'

describe('word-lookup shared helpers', () => {
  it('normalizes valid English words and short phrases', () => {
    expect(normalizeLookupQuery('  “Published,” ')).toEqual({
      ok: true,
      key: 'published',
      display: 'Published',
      wordCount: 1,
    })
    expect(normalizeLookupQuery('legal   code!')).toEqual({
      ok: true,
      key: 'legal code',
      display: 'legal code',
      wordCount: 2,
    })
    expect(normalizeLookupQuery('human’s')).toEqual({
      ok: true,
      key: 'human',
      display: 'human',
      wordCount: 1,
    })
  })

  it('rejects non-ASCII, empty, long, and multi-sentence queries', () => {
    expect(normalizeLookupQuery('')).toEqual({ ok: false, error: 'empty_query' })
    expect(normalizeLookupQuery('中文測試')).toEqual({ ok: false, error: 'invalid_query' })
    expect(normalizeLookupQuery('one two three four')).toEqual({ ok: false, error: 'too_many_words' })
    expect(normalizeLookupQuery('a'.repeat(41))).toEqual({ ok: false, error: 'too_long' })
    expect(normalizeLookupQuery('hello; drop table users')).toEqual({ ok: false, error: 'invalid_query' })
  })

  it('generates lemma candidates for irregular and regular inflections', () => {
    expect(generateLemmaCandidates('children')).toContain('child')
    expect(generateLemmaCandidates('published')).toContain('publish')
    expect(generateLemmaCandidates('studies')).toContain('study')
    expect(generateLemmaCandidates('running')).toContain('run')
    expect(generateLemmaCandidates('making')).toContain('make')
    expect(generateLemmaCandidates('stopped')).toContain('stop')
    expect(generateLemmaCandidates('legal code')).toEqual([])
  })

  it('parses Free Dictionary API preferring US HTTPS audio and normalized IPA', () => {
    const parsed = parseFreeDictionaryPayload([
      {
        word: 'publish',
        phonetic: '/ˈpʌblɪʃ/',
        phonetics: [
          { text: '/ˈpʌblɪʃ/', audio: '//api.dictionaryapi.dev/media/pronunciations/en/publish-uk.mp3' },
          { text: '/ˈpʌblɪʃ/', audio: '//api.dictionaryapi.dev/media/pronunciations/en/publish-us.mp3' },
          { text: '/ˈpʌblɪʃ/', audio: 'http://insecure.example.com/publish.mp3' },
        ],
        meanings: [
          {
            partOfSpeech: 'verb',
            definitions: [{ definition: 'To make a book, article, or piece of information available to the public.' }],
          },
        ],
      },
    ])

    expect(parsed).toEqual({
      headword: 'publish',
      ipa: 'ˈpʌblɪʃ',
      audioUrl: 'https://api.dictionaryapi.dev/media/pronunciations/en/publish-us.mp3',
      partOfSpeech: 'v.',
      definitionEn: 'To make a book, article, or piece of information available to the public.',
    })
  })

  it('parses MyMemory zh-TW payload and rejects warnings or untranslated echoes', () => {
    expect(parseMyMemoryPayload({ responseData: { translatedText: '发布' } }, 'publish')).toBe('發布')
    expect(parseMyMemoryPayload({ responseData: { translatedText: 'publish' } }, 'publish')).toBeNull()
    expect(
      parseMyMemoryPayload(
        { responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS' } },
        'publish',
      ),
    ).toBeNull()
    expect(parseMyMemoryPayload({ responseData: { translatedText: '<b>法律法規</b>。' } }, 'legal code')).toBe('法律法規')
    expect(
      parseMyMemoryPayload(
        {
          responseData: { translatedText: '发布时间', match: 1 },
          matches: [
            { segment: 'published', translation: '发布时间', quality: '74', match: 1 },
            { segment: 'published ', translation: '已發表', quality: '74', match: 1 },
            { segment: 'published', translation: '已發布', quality: '74', match: 1 },
          ],
        },
        'published',
      ),
    ).toBe('已發表')
  })

  it('parses Wiktionary zh-tw extracts and converts common simplified chars without corrupting Traditional Chinese', () => {
    expect(convertCommonSimplifiedToTraditional('发现学习问题')).toBe('發現學習問題')
    expect(convertCommonSimplifiedToTraditional('發表 制度 計畫 系統 乾脆 手錶')).toBe('發表 制度 計畫 系統 乾脆 手錶')
    expect(
      parseWiktionaryZhPayload(
        {
          query: {
            pages: {
              '123': {
                extract: '== 英語 ==\n1. 出版；發表。\n2. 公布。',
              },
            },
          },
        },
        'publish',
      ),
    ).toBe('出版；發表')
  })

  it('keeps reviewed meanings after cache expiry and ignores unrelated fuzzy matches', () => {
    expect(parseMyMemoryPayload({ matches: [{ segment: 'geometric', translation: '幾何校', match: 0.99 }] }, 'geometry')).toBeNull()
    for (const [key, wrong, expected] of [['geometry', '幾何校', '幾何學'], ['it', '對話', '它'], ['heat', '相對存取頻率', '熱']]) {
      const entry = buildDictionaryLookupResult({ display: key, key, dict: null, dictLemma: null,
        meaningZh: wrong, meaningSource: 'mymemory' })
      expect(entry?.meaningZh).toContain(expected)
      expect(entry?.source).toBe('reviewed')
    }
  })

  it('combines dictionary and translation into a unified entry', () => {
    expect(
      buildDictionaryLookupResult({
        display: 'published',
        key: 'published',
        dict: {
          headword: 'publish',
          ipa: 'ˈpʌblɪʃ',
          audioUrl: 'https://example.com/publish-us.mp3',
          partOfSpeech: 'v.',
          definitionEn: 'To issue for public sale or distribution.',
        },
        dictLemma: 'publish',
        meaningZh: '出版；發表',
        meaningSource: 'mymemory',
      }),
    ).toEqual({
      headword: 'publish',
      lemma: 'publish',
      partOfSpeech: 'v.',
      ipa: 'ˈpʌblɪʃ',
      audioUrl: 'https://example.com/publish-us.mp3',
      meaningZh: '出版；發表',
      definitionEn: 'To issue for public sale or distribution.',
      source: 'freedict+mymemory',
    })
  })
})
