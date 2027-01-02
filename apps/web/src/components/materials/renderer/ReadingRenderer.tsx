import { readingHeading } from '../../../lib/reading-headings'
import { lazy, memo, Suspense, useRef, useState } from 'react'
import { useAnswerReadOnly } from './AnswerReadOnlyContext'
import type {
  ReadingSection,
  AdaptiveExtension,
  ReadingGenre,
  VocabularyItem,
} from '../../../types/student-material'
import { speechChunks, useSpeechSynthesis } from '../../../hooks/use-speech-synthesis'
import { useWordLookup } from '../../../hooks/use-word-lookup'
import { ProjectedContent } from './ProjectedContent'
import { ConceptDiagramView } from './ConceptDiagramView'
import { Listen, SpeechControls } from './SpeechControls'
import { VocabularyRenderer } from './VocabularyRenderer'
import { WordLookupPopover } from './WordLookupPopover'

// A missing illustration chunk must not block reading or answering.
const Artwork = lazy(() => import('../../../../../../packages/illustrations/selector.mjs').then(
  ({ illustrationUrl }) => ({
    default: ({ recipe }: { recipe: unknown }) => {
      const src = illustrationUrl(recipe)
      return src ? <img className="reading-illustration" src={src} alt="" width="720" height="400" loading="lazy" /> : null
    },
  }),
  () => ({ default: () => null }),
))

export interface ReadingRendererProps {
  vocabulary?: VocabularyItem[]
  reading?: ReadingSection
  adaptiveExtension?: AdaptiveExtension | null
  draftAnswers: Record<string, string>
  onAnswerChange: (key: string, value: string) => void
}

export function highlightVocabulary(
  text: string,
  vocabulary: VocabularyItem[],
  onLookup?: (word: string, clientY?: number) => void,
) {
  const byWord = new Map<string, VocabularyItem>()
  for (const item of vocabulary) {
    const key = item.word.trim().toLowerCase()
    if (key && !byWord.has(key)) byWord.set(key, item)
  }
  const words = [...byWord.keys()].sort((a, b) => b.length - a.length)
  if (!words.length) return text
  const escaped = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(${escaped.join('|')})(?![\\p{L}\\p{N}_])`, 'giu')
  const parts = []
  let start = 0
  for (const match of text.matchAll(pattern)) {
    parts.push(text.slice(start, match.index))
    const matched = match[0]
    const entry = byWord.get(matched.toLowerCase())
    if (onLookup && entry) {
      parts.push(
        <button key={match.index} type="button" className="reading-target-word-btn" aria-haspopup="dialog"
          onClick={event => {
            if (event.detail === 0 || window.getSelection()?.isCollapsed !== false) onLookup(entry.word, event.currentTarget.getBoundingClientRect().top)
          }}>
          <span className="reading-target-word">{matched}</span>
        </button>,
      )
    } else {
      parts.push(<strong key={match.index} className="reading-target-word">{matched}</strong>)
    }
    start = match.index! + matched.length
  }
  parts.push(text.slice(start))
  return parts
}

function getGenreLabel(genre?: ReadingGenre): string {
  switch (genre) {
    case 'article':
      return '專題文章'
    case 'narrative':
      return '故事記敘'
    case 'dialogue':
      return '情境對話'
    case 'notice':
      return '公告啟事'
    case 'schedule':
      return '時間行程'
    case 'instructions':
      return '操作指引'
    case 'mini-report':
      return '微型研究報告'
    default:
      return '精選文章'
  }
}

function getAdaptivePurposeLabel(purpose: string): string {
  switch (purpose) {
    case 'strategy':
      return '閱讀策略'
    case 'reasoning':
      return '推論思考'
    case 'pronunciation':
      return '發音探索'
    case 'real-world-application':
      return '生活實務應用'
    case 'creative-depth':
      return '創意延伸'
    default:
      return '深度延伸'
  }
}

export function ReadingRenderer({
  reading,
  vocabulary,
  adaptiveExtension,
  draftAnswers,
  onAnswerChange,
}: ReadingRendererProps) {
  const readOnly = useAnswerReadOnly()
  const speech = useSpeechSynthesis()
  const [eggOpen, setEggOpen] = useState(false)
  const passageContainerRef = useRef<HTMLDivElement>(null)
  const wordLookup = useWordLookup({
    containerRef: passageContainerRef,
    vocabulary,
    speech,
  })
  const glossary = useRef<HTMLDialogElement>(null)
  const [showGlossary, setShowGlossary] = useState(false)
  const art = reading?.illustration

  if (!reading) return null

  const title = readingHeading(reading.title ?? '閱讀精選')
  const genreLabel = getGenreLabel(reading.genre)
  const isExtensionAfterReading = adaptiveExtension && adaptiveExtension.placement === 'after-reading'

  const chunks = (reading.blocks?.length ? reading.blocks.flatMap(b => {
    if (b.type === 'schedule-row') return [[b.timeOrStep, b.event, b.detail ?? ''].join(' ')]
    if (b.type === 'dialogue') return [b.speaker + ': ' + b.text]
    if (b.type === 'subheading') return [readingHeading(b.text).en]
    if (b.type === 'paragraph' || b.type === 'notice') return [b.text]
    if (b.type === 'fact-box') return [b.title, ...b.items]
    if (b.type === 'quote') return [b.text]
    return []
  }) : [reading.passage ?? '']).flatMap(speechChunks)
  const text = chunks.join(' ')

  return (
    <section id="chapter-reading" className="paper-sheet" aria-labelledby="heading-reading">
      <div className={art ? 'paper-section-header illustrated-reading' : 'paper-section-header'}>
        {Boolean(art) && (
          <Suspense fallback={<div className="reading-illustration" />}>
            <Artwork recipe={art} />
          </Suspense>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span className="paper-section-step">Step 2 · 主題閱讀</span>
            <h2 id="heading-reading" className="paper-section-title">
              {title.en}
            </h2>
            {title.zh && <p className="reading-heading-zh">{title.zh}</p>}
          </div>
          <Listen speech={speech} text={text} chunks={chunks} label="朗讀整篇文章" />
        </div>

        <div className="reading-meta-box">
          <span className="vocab-status-badge status-extension">{genreLabel}</span>
          {reading.wordCount && <span>約 {reading.wordCount} 字</span>}
          {reading.contextZh && <span>{reading.contextZh}</span>}
        </div>
        <div className="reading-tools">
          {!!vocabulary?.length && <button className="word-lookup-toggle glossary-button" type="button" aria-haspopup="dialog"
            onClick={event => {
              wordLookup.close()
              event.currentTarget.focus({ preventScroll: true })
              setShowGlossary(true)
              glossary.current?.showModal()
            }}>本週單字 {vocabulary.length}</button>}
          <button
            type="button"
            className={`word-lookup-toggle ${wordLookup.tapEnabled ? 'is-on' : ''}`}
            aria-pressed={wordLookup.tapEnabled}
            onClick={wordLookup.toggleTapEnabled}
          >
            點字查義：{wordLookup.tapEnabled ? '開' : '關'}
          </button>
        </div>
        <p className="word-lookup-hint">{wordLookup.tapEnabled ? '點一下單字，或反白選取 1–3 字（手機長按），即可查義。' : '反白選取 1–3 字（手機長按），或點選畫線的本週單字。'}</p>
      </div>

      <dialog ref={glossary} className="reader-glossary" aria-label="本週單字"
        onClick={event => { if (event.target === glossary.current) glossary.current.close() }}
        onClose={() => setShowGlossary(false)}>
        <header><strong>本週單字與例句 · {vocabulary?.length}</strong>
          <button type="button" onClick={() => glossary.current?.close()}>回到原文</button>
        </header>
        {showGlossary && <VocabularyRenderer vocabulary={vocabulary} preview />}
      </dialog>

      {reading.readingTipsZh && reading.readingTipsZh.length > 0 && (
        <div className="reading-tips-card">
          <strong style={{ display: 'block', marginBottom: '0.25rem', color: 'var(--color-action)' }}>
            💡 閱讀策略小提示
          </strong>
          {reading.readingTipsZh.map((tip, idx) => (
            <p key={idx} style={{ margin: '0.2rem 0' }}>
              • {tip}
            </p>
          ))}
        </div>
      )}

      {!vocabulary?.length ? <SpeechControls speech={speech} /> : speech.error && <p role="alert">{speech.error}</p>}
      <div
        ref={passageContainerRef}
        className={wordLookup.tapEnabled ? 'reading-lookup-surface is-enabled' : 'reading-lookup-surface'}
        onClick={wordLookup.onPassageClick}
      >
        <ReadingPassage active={speech.currentText === text ? speech.index : -1} reading={reading} vocabulary={vocabulary} onLookup={wordLookup.triggerLookup} />
      </div>

      {wordLookup.recentLookups.length > 0 && (
        <details className="reading-lookup-notebook">
          <summary>本週查過的字（{wordLookup.recentLookups.length}）</summary>
          <div className="reading-lookup-chips">
            {wordLookup.recentLookups.map((item) => (
              <button
                key={item.headword.toLowerCase()}
                type="button"
                className="reading-lookup-chip"
                onClick={() => wordLookup.openRecent(item)}
              >
                <strong>{item.word}</strong>
                {item.meaningZh ? <span> {item.meaningZh.split(/[；;，,]/)[0]}</span> : null}
              </button>
            ))}
          </div>
        </details>
      )}

      <WordLookupPopover
        active={wordLookup.active} above={wordLookup.above}
        onSpeak={wordLookup.speakQuery}
        pronunciation={wordLookup.pronunciation}
        onRetry={wordLookup.triggerLookup}
        onClose={wordLookup.close}
      />

      {reading.didYouKnowZh && (
        <div className={`reading-egg-card ${eggOpen ? 'is-open' : ''}`}>
          <button
            type="button"
            className="reading-egg-toggle"
            aria-expanded={eggOpen}
            onClick={() => setEggOpen((open) => !open)}
          >
            <span>✨ 幕後彩蛋（這段不考）</span>
            <span>{eggOpen ? '收合 ▲' : '點一下掀開 ▼'}</span>
          </button>
          {eggOpen && <p className="reading-egg-body">{reading.didYouKnowZh}</p>}
        </div>
      )}

      {reading.sourceCard && (
        <div className="reading-source-card">
          <strong>取材來源：</strong>{reading.sourceCard.publisher} · {reading.sourceCard.title}
          {reading.sourceCard.dateLabel ? `（${reading.sourceCard.dateLabel}）` : ''}
        </div>
      )}

      {!reading.sourceCard && reading.sourceNote && (
        <div style={{ fontSize: '0.8125rem', color: 'var(--color-muted)', fontStyle: 'italic', textAlign: 'right' }}>
          來源與背景：{reading.sourceNote}
        </div>
      )}

      {/* Adaptive Extension (Placement: after-reading) */}
      {isExtensionAfterReading && adaptiveExtension && (
        <div className="adaptive-extension-card">
          <div className="adaptive-extension-header">
            <h4 style={{ margin: 0, fontSize: '1rem', color: 'var(--color-ink)' }}>
              🌟 {adaptiveExtension.titleZh}
            </h4>
            <span className="adaptive-badge">
              {getAdaptivePurposeLabel(adaptiveExtension.purpose)}
            </span>
          </div>

          <div style={{ fontSize: '0.9375rem', lineHeight: 1.6, color: 'var(--color-text)' }}>
            {adaptiveExtension.contentZh}
          </div>

          {adaptiveExtension.taskZh && (
            <div style={{ marginTop: 'var(--space-2)' }}>
              <p style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-action)', marginBottom: 'var(--space-2)' }}>
                ✍️ 延伸思考練習：{adaptiveExtension.taskZh}
              </p>
              <textarea
                aria-label={adaptiveExtension.taskZh}
                readOnly={readOnly}
                className="ruled-textarea"
                placeholder="寫下你的延伸思考…"
                value={draftAnswers[`adaptive-${adaptiveExtension.id}`] ?? ''}
                onChange={(e) => onAnswerChange(`adaptive-${adaptiveExtension.id}`, e.target.value)}
                rows={adaptiveExtension.taskWritingLines || 2}
              />
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export const ReadingPassage = memo(function ReadingPassage({
  reading,
  vocabulary,
  active = -1,
  onLookup,
}: {
  active?: number
  reading: ReadingSection
  vocabulary?: VocabularyItem[]
  onLookup?: (word: string, clientY?: number) => void
}) {
  let offset = 0
  function highlight(text: string, prefix = '') {
    const words = (prefix + text).matchAll(/\S+\s*/g)
    let cursor = 0
    return speechChunks(prefix + text).map(chunk => {
      const index = offset++
      const count = chunk.split(' ').length
      // Keep the original whitespace, including line breaks in notices.
      const start = Math.max(cursor, prefix.length)
      for (let i = 0; i < count; i++) {
        const word = words.next().value
        if (word) cursor = word.index + word[0].length
      }
      return <span key={index} className={index === active ? 'reading-now' : undefined}>
        {highlightVocabulary((prefix + text).slice(start, cursor), vocabulary ?? [], onLookup)}
      </span>
    })
  }
  return (
      <div className="reading-passage-body">
        {reading.blocks && reading.blocks.length > 0 ? (
          reading.blocks.map((block, index) => {
            if (block.type === 'paragraph') {
              return (
                <p key={index} className="reading-paragraph">
                  {highlight(block.text)}
                </p>
              )
            }
            if (block.type === 'dialogue') {
              return (
                <div key={index} className="reading-dialogue-row">
                  <span className="reading-speaker-tag">{block.speaker}</span>
                  <div style={{ flex: 1, lineHeight: 1.7 }}>{highlight(block.text, block.speaker + ': ')}</div>
                </div>
              )
            }
            if (block.type === 'notice') {
              return (
                <div key={index} className="reading-notice-box">
                  {block.heading && <h5>📌 {block.heading}</h5>}
                  <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{highlight(block.text)}</div>
                </div>
              )
            }
            if (block.type === 'schedule-row') {
              const start = offset
              offset += speechChunks([block.timeOrStep, block.event, block.detail ?? ''].join(' ')).length
              return (
                <div key={index} className={active >= start && active < offset ? 'reading-now' : undefined} style={{ padding: '0.5rem', background: 'var(--color-paper-deep)', borderRadius: '4px' }}>
                  <strong>{block.timeOrStep}</strong>: {block.event}
                  {block.detail && <span style={{ color: 'var(--color-muted)' }}> ({block.detail})</span>}
                </div>
              )
            }
            if (block.type === 'subheading') {
              const heading = readingHeading(block.text)
              return <div key={index}>
                <h3 className="reading-subheading">{highlight(heading.en)}</h3>
                {heading.zh && <p className="reading-heading-zh">{heading.zh}</p>}
              </div>
            }
            if (block.type === 'fact-box') {
              return (
                <aside key={index} className="reading-fact-box">
                  <div className="reading-fact-box-title">{highlight(block.title)}</div>
                  <ul>
                    {block.items.map((item, idx) => (
                      <li key={idx}>{highlight(item)}</li>
                    ))}
                  </ul>
                </aside>
              )
            }
            if (block.type === 'quote') {
              return (
                <blockquote key={index} className="reading-quote">
                  <p>{highlight(block.text)}</p>
                  <cite>— {block.speaker}{block.role ? ` (${block.role})` : ''}</cite>
                </blockquote>
              )
            }
            if (block.type === 'diagram') {
              return <ConceptDiagramView key={index} diagram={block} />
            }
            return <ProjectedContent key={index} value={block} />
          })
        ) : reading.passage ? (
          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.85 }}>
            {highlight(reading.passage)}
          </div>
        ) : null}
      </div>
  )
})
