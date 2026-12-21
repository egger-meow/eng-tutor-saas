import { lazy, memo, Suspense } from 'react'
import { useAnswerReadOnly } from './AnswerReadOnlyContext'
import type {
  ReadingSection,
  AdaptiveExtension,
  ReadingGenre,
  VocabularyItem,
} from '../../../types/student-material'
import { speechChunks, useSpeechSynthesis } from '../../../hooks/use-speech-synthesis'
import { ProjectedContent } from './ProjectedContent'
import { Listen, SpeechControls } from './SpeechControls'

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

export function highlightVocabulary(text: string, vocabulary: VocabularyItem[]) {
  const words = [...new Set(vocabulary.map(({ word }) => word.trim()).filter(Boolean))].sort((a, b) => b.length - a.length)
  if (!words.length) return text
  const escaped = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(${escaped.join('|')})(?![\\p{L}\\p{N}_])`, 'giu')
  const parts = []
  let start = 0
  for (const match of text.matchAll(pattern)) {
    parts.push(text.slice(start, match.index))
    parts.push(<strong key={match.index} className="reading-target-word">{match[0]}</strong>)
    start = match.index! + match[0].length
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
  const art = reading?.illustration

  if (!reading) return null

  const title = reading.title ?? '閱讀精選'
  const genreLabel = getGenreLabel(reading.genre)
  const isExtensionAfterReading = adaptiveExtension && adaptiveExtension.placement === 'after-reading'

  const chunks = (reading.blocks?.length ? reading.blocks.map(b =>
    b.type === 'schedule-row' ? [b.timeOrStep, b.event, b.detail ?? ''].join(' ')
      : b.type === 'dialogue' ? b.speaker + ': ' + b.text : b.text
  ) : [reading.passage ?? '']).flatMap(speechChunks)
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
              {title}
            </h2>
          </div>
          <Listen speech={speech} text={text} chunks={chunks} label="朗讀整篇文章" />
        </div>

        <div className="reading-meta-box">
          <span className="vocab-status-badge status-extension">{genreLabel}</span>
          {reading.wordCount && <span>約 {reading.wordCount} 字</span>}
          {reading.contextZh && <span>· {reading.contextZh}</span>}
        </div>
      </div>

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
      <ReadingPassage active={speech.currentText === text ? speech.index : -1} reading={reading} vocabulary={vocabulary} />

      {reading.sourceNote && (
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

export const ReadingPassage = memo(function ReadingPassage({ reading, vocabulary, active = -1 }: { active?: number; reading: ReadingSection; vocabulary?: VocabularyItem[] }) {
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
        {highlightVocabulary((prefix + text).slice(start, cursor), vocabulary ?? [])}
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
