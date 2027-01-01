import type { VocabularyItem, VocabularyStatus } from '../../../types/student-material'
import { useSpeechSynthesis } from '../../../hooks/use-speech-synthesis'
import { Listen, SpeechControls } from './SpeechControls'

export interface VocabularyRendererProps {
  preview?: boolean
  vocabulary?: VocabularyItem[]
}

function getStatusBadgeLabel(status?: VocabularyStatus): { label: string; className: string } | null {
  switch (status) {
    case 'new':
      return { label: '本週新單字', className: 'status-new' }
    case 'review':
      return { label: '複習單字', className: 'status-review' }
    case 'repeated-miss':
      return { label: '加強記憶', className: 'status-repeated-miss' }
    case 'extension':
      return { label: '延伸挑戰', className: 'status-extension' }
    default:
      return null
  }
}

export function VocabularyRenderer({ vocabulary, preview = false }: VocabularyRendererProps) {
  const speech = useSpeechSynthesis()

  if (!vocabulary || vocabulary.length === 0) return null

  return (
    <section id={preview ? undefined : 'chapter-vocabulary'} className="paper-sheet" aria-labelledby={preview ? undefined : 'heading-vocabulary'}>
      {!preview && <div className="paper-section-header">
        <span className="paper-section-step">Step 3 · 核心字彙</span>
        <h2 id="heading-vocabulary" className="paper-section-title">
          本週精選單字與例句
        </h2>
        <p className="paper-section-desc">
          點擊發音按鈕使用裝置語音朗讀，掌握詞性、中文意涵與語境用法。
        </p>
      </div>}

      <SpeechControls speech={speech} />
      <div className="vocab-grid">
        {vocabulary.map((item) => {
          const statusBadge = getStatusBadgeLabel(item.status)
          const meaning = item.meaningZh ?? item.definition ?? ''
          const exampleEn = item.exampleEn ?? item.example ?? ''

          return (
            <div key={item.id || item.word} className="vocab-card">
              <div className="vocab-header">
                <div className="vocab-word-row">
                  <span className="vocab-word">{item.word}</span>
                  {item.partOfSpeech && (
                    <span className="vocab-pos">[{item.partOfSpeech}]</span>
                  )}
                  {statusBadge && (
                    <span className={`vocab-status-badge ${statusBadge.className}`}>
                      {statusBadge.label}
                    </span>
                  )}
                </div>

                <Listen speech={speech} text={item.word} label={`聆聽 ${item.word} 發音`} />
              </div>

              {item.pronunciationHint && (() => {
                const ipa = item.pronunciationHint.trim().replace(/^\/+|\/+$/g, '')
                return ipa ? (
                  <div style={{ fontSize: '0.8125rem', color: 'var(--color-muted)' }}>
                    /{ipa}/
                  </div>
                ) : null
              })()}

              <div className="vocab-meaning">{meaning}</div>

              {exampleEn && (
                <div className="vocab-example">
                  <div className="vocab-example-en">{exampleEn} <Listen speech={speech} text={exampleEn} label={`朗讀 ${item.word} 的例句`} /></div>
                  {item.exampleZh && (
                    <div className="vocab-example-zh">{item.exampleZh}</div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
