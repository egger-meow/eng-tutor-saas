import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { WordLookupCardContent, WordLookupPopover } from './WordLookupPopover'

describe('WordLookupPopover', () => {
  it('renders selection action pill when a phrase is selected and no card is open', () => {
    const html = renderToStaticMarkup(
      <WordLookupPopover
        active={null}
        selectionCandidate="legal code"
        onLookupSelection={vi.fn()}
        onSpeak={vi.fn()}
        onDismissSelection={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(html).toContain('🔍 查「legal code」')
    expect(html).toContain('朗讀')
  })

  it('renders dictionary result with lemma, normalized IPA, real audio badge, and zh-TW meaning', () => {
    const html = renderToStaticMarkup(
      <WordLookupCardContent
        active={{
          kind: 'dictionary',
          query: 'published',
          status: 'ready',
          entry: {
            found: true,
            word: 'published',
            headword: 'publish',
            lemma: 'publish',
            partOfSpeech: 'v.',
            ipa: '/ˈpʌblɪʃ/',
            audioUrl: 'https://example.com/publish-us.mp3',
            meaningZh: '出版；發表',
            definitionEn: 'To issue for public sale.',
            source: 'freedict+mymemory',
          },
        }}
        readOnly={false}
        revealedCore={false}
        onRevealCore={vi.fn()}
        onSpeak={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(html).toContain('published')
    expect(html).toContain('原型：publish')
    expect(html).toContain('[v.]')
    expect(html).toContain('/ˈpʌblɪʃ/')
    expect(html).toContain('（真人）')
    expect(html).toContain('出版；發表')
    expect(html).toContain('To issue for public sale.')
  })

  it('preserves context-guessing clue for core vocab before submission and reveals meaning on request or readOnly', () => {
    const coreActive = {
      kind: 'core' as const,
      query: 'discover',
      item: {
        id: 'v-1',
        word: 'discover',
        partOfSpeech: 'v.',
        pronunciationHint: '/dɪˈskʌvər/',
        meaningZh: '發現',
      },
    }

    const hiddenHtml = renderToStaticMarkup(
      <WordLookupCardContent
        active={coreActive}
        readOnly={false}
        revealedCore={false}
        onRevealCore={vi.fn()}
        onSpeak={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(hiddenHtml).not.toContain('發現')
    expect(hiddenHtml).toContain('仍想看中文提示')

    const revealedHtml = renderToStaticMarkup(
      <WordLookupCardContent
        active={coreActive}
        readOnly={false}
        revealedCore={true}
        onRevealCore={vi.fn()}
        onSpeak={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(revealedHtml).toContain('發現')

    const submittedHtml = renderToStaticMarkup(
      <WordLookupCardContent
        active={coreActive}
        readOnly={true}
        revealedCore={false}
        onRevealCore={vi.fn()}
        onSpeak={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(submittedHtml).toContain('發現')
    expect(submittedHtml).not.toContain('仍想看中文提示')
  })

  it('renders graceful not-found and error states', () => {
    const notFoundHtml = renderToStaticMarkup(
      <WordLookupCardContent
        active={{ kind: 'dictionary', query: 'Anthropic', status: 'not-found' }}
        readOnly={false}
        revealedCore={false}
        onRevealCore={vi.fn()}
        onSpeak={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(notFoundHtml).toContain('查無此字詞的字典釋義')

    const errorHtml = renderToStaticMarkup(
      <WordLookupCardContent
        active={{ kind: 'dictionary', query: 'rulebook', status: 'error', errorMessage: '暫時無法查詢中文釋義，仍可點擊聽發音。' }}
        readOnly={false}
        revealedCore={false}
        onRevealCore={vi.fn()}
        onSpeak={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(errorHtml).toContain('暫時無法查詢中文釋義')
  })
})
