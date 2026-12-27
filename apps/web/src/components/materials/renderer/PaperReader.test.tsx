import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PaperReader } from './PaperReader'
import { AnswerReadOnlyContext } from './AnswerReadOnlyContext'
import { QuestionRenderer } from './QuestionRenderer'
import { SubmissionResultsContext } from './SubmissionResultsContext'
import { VocabularyRenderer } from './VocabularyRenderer'
import { SubmissionSummaryStats } from './SubmissionSummaryStats'
import { summarizeSubmission } from '../../../lib/submission-summary'
import type { StudentMaterialProjection } from '../../../types/student-material'

it('keeps visible sentence starters and short words tappable only while writing', () => {
  const question = <QuestionRenderer question={{ id: 'invite', prompt: 'Invite a friend. (用 Would you like to... 邀請朋友) Use "go out".' }}
    index={0} draftAnswers={{}} onAnswerChange={vi.fn()} wordBank={[]} />
  const html = renderToStaticMarkup(question)
  for (const token of ['Would you like to', 'go out', 'go']) expect(html).toContain('>' + token + '</button>')
  expect(renderToStaticMarkup(<AnswerReadOnlyContext.Provider value={true}>{question}</AnswerReadOnlyContext.Provider>))
    .not.toContain('review-words')
})

// Mock Supabase client to avoid network in static tests
vi.mock('../../../hooks/use-speech-synthesis', () => ({
  speechChunks: (text: string) => [text],
  useSpeechSynthesis: () => ({ isSupported: true, isSpeaking: false, currentText: '', speak: vi.fn(), stop: vi.fn() }),
}))

vi.mock('../../../lib/supabase', () => ({
  getSupabaseClient: () => ({
    rpc: vi.fn().mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({
        data: { answers: {}, self_check: [], version: 0, updated_at: null },
        error: null,
      }),
      single: vi.fn().mockResolvedValue({
        data: { saved: true, version: 1, updated_at: '2026-09-29T10:00:00Z', conflict: false },
        error: null,
      }),
    }),
    storage: {
      from: vi.fn().mockReturnValue({
        createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: 'https://example.com/pdf' }, error: null }),
      }),
    },
  }),
}))

describe('PaperReader Component Suite', () => {
  it('shows submitted correctness at the original question and marks the correct option', () => {
    const html = renderToStaticMarkup(<SubmissionResultsContext.Provider value={[
      { question_id: 'choice', status: 'incorrect', correct_answer: 'A' },
      { question_id: 'written', status: 'open_review', correct_answer: 'A sample response.' },
      { question_id: 'blank', status: 'unanswered', correct_answer: 'B' },
    ]}>
      <QuestionRenderer question={{ id: 'choice', prompt: 'Choose.', options: ['One', 'Two'] }} index={0}
        draftAnswers={{ choice: 'B' }} onAnswerChange={vi.fn()} />
      <QuestionRenderer question={{ id: 'written', prompt: 'Explain.' }} index={1}
        draftAnswers={{ written: 'My original response' }} onAnswerChange={vi.fn()} />
      <QuestionRenderer question={{ id: 'blank', prompt: 'Unanswered.', options: ['One', 'Two'] }} index={2}
        draftAnswers={{}} onAnswerChange={vi.fn()} />
    </SubmissionResultsContext.Provider>)
    expect(html).toContain('option-correct')
    expect(html).toContain('option-incorrect')
    expect(html).toContain('答錯')
    expect(html).toContain('未作答')
    expect(html).toContain('參考答案')
    expect(html).toContain('A sample response.')
    expect(html).toContain('My original response')
    expect(html).not.toContain('paper-results-list')
  })
  it('does not show answer review before a submission has been loaded', () => {
    const html = renderToStaticMarkup(<QuestionRenderer question={{ id: 'choice', prompt: 'Choose.', options: ['One', 'Two'] }}
      index={0} draftAnswers={{ choice: 'B' }} onAnswerChange={vi.fn()} />)
    expect(html).not.toContain('paper-result-answer')
    expect(html).not.toContain('option-correct')
  })
  it('keeps historical responses without a reference answer at full width', () => {
    const html = renderToStaticMarkup(<SubmissionResultsContext.Provider value={[
      { question_id: 'legacy', status: 'open_review', correct_answer: null },
    ]}><QuestionRenderer question={{ id: 'legacy', prompt: 'Explain.' }} index={0}
      draftAnswers={{ legacy: 'Preserved response' }} onAnswerChange={vi.fn()} /></SubmissionResultsContext.Provider>)
    expect(html).toContain('Preserved response')
    expect(html).not.toContain('question-card-reviewed')
    expect(html).not.toContain('paper-result-answer')
  })
  it('allows historical structured questions without response-unit IDs to answer under their stable question ID', () => {
    const html = renderToStaticMarkup(<QuestionRenderer
      question={{id:'legacy-organizer',prompt:'Compare the two scenes.',responseLayout:{type:'organizer',headers:['Scene','Evidence'],rows:[{label:'First scene'}]}}}
      index={0} draftAnswers={{'legacy-organizer':'My comparison'}} onAnswerChange={vi.fn()} />)
    expect(html).toContain('<table')
    expect(html).toContain('<textarea')
    expect(html).toContain('My comparison')
    expect(html).toContain('aria-labelledby="prompt-legacy-organizer"')
  })
  it('locks submitted inputs while retaining enabled pronunciation controls', () => {
    const html = renderToStaticMarkup(
      <AnswerReadOnlyContext.Provider value={true}>
        <QuestionRenderer question={{ id: 'written', prompt: 'Explain.' }} index={0}
          draftAnswers={{ written: 'My immutable answer' }} onAnswerChange={vi.fn()} />
        <QuestionRenderer question={{ id: 'choice', prompt: 'Choose.', options: ['One', 'Two'] }} index={1}
          draftAnswers={{ choice: 'B' }} onAnswerChange={vi.fn()} />
        <VocabularyRenderer vocabulary={[{ id: 'word', word: 'sound', partOfSpeech: 'n.', meaningZh: '聲音' }]} />
      </AnswerReadOnlyContext.Provider>,
    )
    expect(html).toContain('readOnly=""')
    expect(html).toContain('aria-disabled="true"')
    expect(html).toContain('My immutable answer')
    expect(html).toContain('<button')
    expect(html).not.toContain('inert=')
    expect(html).toMatch(/<button[^>]*class="tts-button[^>]*aria-label="聆聽 sound 發音"/)
    expect(html.match(/<button[^>]*class="tts-button[^>]*>/)?.[0]).not.toContain('disabled')
    expect(html).toMatch(/<button[^>]*speech-stop[^>]*disabled=""/)
  })
  it('renders complete legacy organizer columns and mobile column labels', () => {
    const html = renderToStaticMarkup(<QuestionRenderer index={0} question={{ id: 'organizer', prompt: 'Compare.', responseLayout: { type: 'organizer', headers: ['Relationship', 'Action that changes it', 'Reading-supported effect / response'], rows: [{ label: 'distance' }, { label: 'direction/orientation' }, { label: 'obstruction' }] } }} draftAnswers={{ organizer: 'Preserved answer' }} onAnswerChange={vi.fn()} />)
    expect(html.match(/scope="row"/g)).toHaveLength(3)
    expect(html.match(/<td /g)).toHaveLength(6)
    expect(html).toContain('data-column="Reading-supported effect / response"')
    expect(html).toContain('Preserved answer')
  })
  const sampleProjection: StudentMaterialProjection = {
    material_id: 'mat-test-1',
    child_id: 'child-test-1',
    child_name: 'Jonathan',
    material_week: '2026-09-28',
    week_number: 4,
    revision: 1,
    title: 'Sound and Vibration in Video Games',
    student_pdf_path: 'materials/test/student.pdf',
    release_at: '2026-09-28T12:00:00Z',
    student_lesson: {
      opening: {
        goalsZh: ['學會辨識聲音與介系詞搭配', '掌握空間介系詞 at / on / in', '閱讀遊戲音效專題文章'],
        howToUseZh: '請先閱讀導讀，聆聽單字發音，再挑戰練習。',
        activity: {
          type: 'observation',
          titleZh: '觀察介系詞的定位方式',
          examples: ['The sound is at your left.', 'Footsteps on the wooden floor.'],
          noticeZh: '注意不同介系詞所代表的空間維度',
        },
      },
      vocabulary: [
        {
          id: 'v1',
          word: 'vibration',
          partOfSpeech: 'n.',
          meaningZh: '振動；震顫',
          pronunciationHint: 'vaɪˈbreɪʃən',
          exampleEn: 'You can feel the vibration of the speaker.',
          exampleZh: '你可以感覺到喇叭的震動。',
          status: 'new',
        },
        {
          id: 'v2',
          word: 'surround',
          partOfSpeech: 'v.',
          meaningZh: '圍繞；包圍',
          pronunciationHint: 'səˈraʊnd',
          exampleEn: 'The trees surround the lake.',
          exampleZh: '樹木環繞著湖泊。',
          status: 'review',
        },
      ],
      reading: {
        title: 'How Games Place Sound in 3D Space',
        genre: 'article',
        wordCount: 320,
        contextZh: '探索電玩開發者如何利用雙耳時間差營造真實定位感',
        readingTipsZh: ['留意各段落的主題句', '找尋介系詞在方向描述中的角色'],
        blocks: [
          { type: 'paragraph', text: 'When you play a modern game with headphones, audio is not just left or right.' },
          { type: 'dialogue', speaker: 'Sound Designer Leo', text: 'We calculate the slight delay between your ears.' },
          { type: 'notice', heading: 'Sound Test Alert', text: 'Please turn on Spatial Audio before this chapter.' },
          { type: 'schedule-row', timeOrStep: 'Step 1', event: 'Frequency test', detail: '20Hz - 20kHz' },
        ],
      },
      adaptiveExtension: {
        id: 'ext-1',
        placement: 'after-reading',
        purpose: 'reasoning',
        titleZh: '物理現象與大腦定位推理',
        contentZh: '大腦是如何透過微秒等級的時間差辨識聲音來源？',
        taskZh: '試著用中文總結大腦判斷聲音前後方向的關鍵線索。',
        taskWritingLines: 3,
      },
      instruction: [
        {
          id: 'topic-prepositions',
          titleZh: '空間介系詞精析 (at, on, in)',
          blocks: [
            { type: 'prose', titleZh: '空間概念總結', textZh: 'at 代表點，on 代表面，in 代表立體空間或範圍。' },
            { type: 'bullets', titleZh: '常見情境', itemsZh: ['at the bus stop', 'on the wall', 'in the room'] },
            {
              type: 'comparison',
              titleZh: '介系詞維度對照表',
              headers: ['介系詞', '維度', '核心意象'],
              rows: [
                ['at', '零維 / 點', '精確位置或地標'],
                ['on', '二維 / 面', '接觸平面或線條'],
                ['in', '三維 / 體', '包含於立體空間內'],
              ],
              takeawayZh: '從點到面再到立體空間，層次分明。',
            },
            { type: 'steps', titleZh: '解題三步驟', itemsZh: ['辨識名詞特質', '判斷點面體', '帶入最貼切介系詞'] },
            { type: 'worked-example', titleZh: '會考經典題型分析', example: 'Meet me ___ the corner.', walkthroughZh: 'corner 是街道上的交叉點，故選 at。' },
            { type: 'error-analysis', titleZh: '易混淆陷阱', wrong: 'I live at Taipei.', corrected: 'I live in Taipei.', whyZh: 'Taipei 是一座城市的大範圍立體地理空間，應使用 in。' },
          ],
        },
      ],
      practice: [
        {
          id: 'stage-guided',
          stage: 'guided',
          titleZh: '引導練習 · 空間介系詞精準選擇',
          instructionsZh: '閱讀題目情境，選出最符合空間維度的介系詞。',
          hintZh: '注意名詞是點、平面還是立體容器。',
          questions: [
            {
              id: 'q-mc-1',
              prompt: 'The cat was sleeping comfortably ___ the soft rug.',
              itemType: 'grammar',
              options: ['at', 'on', 'in', 'to'],
            },
            {
              id: 'q-table-1',
              prompt: '將下列物體依其適用的介系詞填入對應表格：',
              itemType: 'grammar',
              responseLayout: {
                type: 'table',
                headers: ['空間類型', '適用介系詞', '範例填答'],
                rows: [
                  {
                    label: '平面',
                    values: ['on'],
                    cells: [{ responseUnitId: 'u-table-1', placeholder: '例如 the desk...' }],
                  },
                ],
              },
            },
          ],
        },
      ],
      selfCheckZh: [
        '我能正確分辨 at（點）、on（面）、in（體）的空間差異。',
        '我能讀懂雙耳時間差對聲音定位的運作原理。',
        '我已掌握本週 2 個核心字彙的用法與發音。',
      ],
      homework: {
        purposeZh: '隔日記憶提取作業：運用空間介系詞描繪自己房間的擺設。',
        estimatedMinutes: 20,
        questions: [
          {
            id: 'q-hw-1',
            prompt: 'Write three sentences describing your study desk using at, on, and in.',
            itemType: 'sentence-production',
            writingLines: 3,
          },
        ],
      },
    },
  }

  it('1. renders all 7 curriculum chapters with warm paper headers and structure', () => {
    const html = renderToStaticMarkup(
      <PaperReader projection={sampleProjection} studentPdfUrl="https://example.com/student.pdf" />
    )

    // Header info
    expect(html).toContain('Jonathan')
    expect(html).toContain('Week 4')

    // 7 Chapters (Read First: Opening → Reading → Vocabulary)
    expect(html).toContain('Step 1 · 學習導讀')
    expect(html).toContain('課前引導與學習目標')
    expect(html).toContain('Step 2 · 主題閱讀')
    expect(html).toContain('How Games Place Sound in 3D Space')
    expect(html).toContain('Step 3 · 核心字彙')
    expect(html).toContain('本週精選單字與例句')
    expect(html.indexOf('id="chapter-reading"')).toBeGreaterThan(-1)
    expect(html.indexOf('id="chapter-vocabulary"')).toBeGreaterThan(html.indexOf('id="chapter-reading"'))
    expect(html).toContain('Step 4 · 文法與句構焦點')
    expect(html).toContain('看懂句型，試著自己用')
    expect(html).toContain('Step 5 · 綜合演練')
    expect(html).toContain('課堂實戰與理解檢核')
    expect(html).toContain('Step 6 · 學習檢核')
    expect(html).toContain('自我學習狀態檢核')
    expect(html).toContain('Step 7 · 延遲提取作業')
    expect(html).toContain('課後自主複習與產出作業')
  })

  it('2. strictly enforces student data security: zero answer leakage in DOM', () => {
    const html = renderToStaticMarkup(
      <PaperReader projection={sampleProjection} studentPdfUrl="https://example.com/student.pdf" />
    )

    // Ensure answers, teacher keys, parent answer solutions never leak into student reader
    expect(html).not.toContain('"answers":')
    expect(html).not.toContain('parentSummary')
    expect(html).not.toContain('qualityEvidence')
    expect(html).not.toContain('criticFindings')
    expect(html).not.toContain('likelyMisconceptionZh')
  })

  it('renders Schema 3.0 magazine blocks, sourceCard, egg toggle, and non-spoiling VocabPeekWord buttons', () => {
    const magProjection = structuredClone(sampleProjection)
    magProjection.student_lesson.vocabulary = [
      { id: 'v-spatial', word: 'spatial', partOfSpeech: 'adj.', meaningZh: '空間的_SECRET_MEANING', pronunciationHint: 'ˈspeɪ.ʃəl', exampleEn: 'Games use spatial sound.', exampleZh: '遊戲使用空間音效。', status: 'new' },
    ]
    magProjection.student_lesson.reading = {
      title: 'How Games Place Sound',
      contextZh: '探索遊戲音效定位',
      genre: 'article',
      sourceCard: { title: 'Game Audio Primer', publisher: 'Sound Craft Desk', dateLabel: '2026' },
      didYouKnowZh: '這段彩蛋不會考，人耳靠微秒時間差辨別左右！',
      blocks: [
        { type: 'subheading', text: 'Two Ears, One Map' },
        { type: 'paragraph', text: 'Games use spatial sound cues so players hear footsteps behind them.' },
        { type: 'fact-box', title: 'Quick Facts', items: ['Sound travels about 343 m/s in air.'] },
        { type: 'quote', speaker: 'Audio Lead', text: 'Silence makes the footsteps louder.', role: 'Sound Designer' },
        { type: 'diagram', kind: 'stat', titleZh: '音訊線索比例', stats: [{ label: '方向延遲', value: '60%', barPercent: 60 }] },
      ],
    }
    const html = renderToStaticMarkup(<PaperReader projection={magProjection} />)
    expect(html).toContain('Two Ears, One Map')
    expect(html).toContain('Quick Facts')
    expect(html).toContain('Silence makes the footsteps louder.')
    expect(html).toContain('Sound Craft Desk')
    expect(html).toContain('幕後彩蛋（這段不考）')
    expect(html).toContain('音訊線索比例')
    expect(html).toContain('方向延遲')
    expect(html).not.toContain('data:image/svg+xml')
    // Non-spoiling rule: reading passage must contain peek button, NOT meaningZh inside #chapter-reading
    const readingSlice = html.slice(html.indexOf('id="chapter-reading"'), html.indexOf('id="chapter-vocabulary"'))
    expect(readingSlice).toContain('reading-target-word-btn')
    expect(readingSlice).not.toContain('空間的_SECRET_MEANING')
  })

  it('3. renders interactive multiple choice options with A/B/C/D round cards', () => {
    const html = renderToStaticMarkup(
      <PaperReader projection={sampleProjection} studentPdfUrl="https://example.com/student.pdf" />
    )

    expect(html).toContain('The cat was sleeping comfortably ___ the soft rug.')
    expect(html).toContain('option-card')
    expect(html).toContain('option-badge')
    expect(html).toContain('>A<')
    expect(html).toContain('>B<')
    expect(html).toContain('>C<')
    expect(html).toContain('>D<')
    expect(html).toContain('>at<')
    expect(html).toContain('>on<')
    expect(html).toContain('>in<')
    expect(html).toContain('>to<')
  })

  it('4. renders structured response layout (table grid with input)', () => {
    const html = renderToStaticMarkup(
      <PaperReader projection={sampleProjection} studentPdfUrl="https://example.com/student.pdf" />
    )

    expect(html).toContain('response-grid-table')
    expect(html).toContain('例如 the desk...')
    expect(html).toContain('response-grid-input')
  })

  it('5. renders vocabulary pronunciation buttons and POS tags', () => {
    const html = renderToStaticMarkup(
      <PaperReader projection={sampleProjection} studentPdfUrl="https://example.com/student.pdf" />
    )

    expect(html).toContain('vibration')
    expect(html).toContain('[n.]')
    expect(html).toContain('振動；震顫')
    expect(html).toContain('/vaɪˈbreɪʃən/')
    expect(html).toContain('surround')
    expect(html).toContain('[v.]')
  })

  it('6. gracefully handles unknown question types without crashing', () => {
    const projectionWithUnknownQuestion: StudentMaterialProjection = {
      ...sampleProjection,
      student_lesson: {
        ...sampleProjection.student_lesson,
        practice: [
          {
            id: 'stage-unknown',
            titleZh: '新穎實驗題型',
            questions: [
              {
                id: 'q-future-type',
                prompt: 'Future multimodal AI interactive exercise prompt',
                itemType: 'future-multimodal-unknown-type',
                customField: 12345,
              },
            ],
          },
        ],
      },
    }

    const html = renderToStaticMarkup(
      <PaperReader projection={projectionWithUnknownQuestion} studentPdfUrl={null} />
    )

    expect(html).toContain('Future multimodal AI interactive exercise prompt')
    expect(html).toContain('ruled-textarea')
  })

  it('7. preserves printable paper access with switch and download actions', () => {
    const onSwitch = vi.fn()
    const html = renderToStaticMarkup(
      <PaperReader
        projection={sampleProjection}
        studentPdfUrl="https://example.com/student.pdf"
        onSwitchToPdf={onSwitch}
      />
    )

    expect(html).toContain('檢視學生教材 PDF')
    expect(html).toContain('下載學生教材')
    expect(html).not.toContain('href="https://example.com/student.pdf"')
    expect(html).toContain('aria-busy="false"')
  })

  it('8. renders self-check criteria with interactive checklist structure', () => {
    const html = renderToStaticMarkup(
      <PaperReader projection={sampleProjection} studentPdfUrl="https://example.com/student.pdf" />
    )

    expect(html).toContain('我能正確分辨 at（點）、on（面）、in（體）的空間差異。')
    expect(html).toContain('我能讀懂雙耳時間差對聲音定位的運作原理。')
    expect(html).toContain('我已掌握本週 2 個核心字彙的用法與發音。')
    expect(html).toContain('self-check-checkbox')
    expect(html).toContain('進度：0 / 3')
  })

  it('9. renders LearningStartPanel with 10-minute starter, stage chips, and pause action', () => {
    const html = renderToStaticMarkup(
      <PaperReader projection={sampleProjection} studentPdfUrl="https://example.com/student.pdf" />
    )

    expect(html).toContain('今天先安排約 10 分鐘')
    expect(html).toContain('先讀這一段，再試前兩題；時間到了可以先停，之後繼續。')
    expect(html).toContain('先讀這一段')
    expect(html).toContain('試試前兩題')
    expect(html).toContain('先停，之後繼續')
    expect(html).toContain('請確認草稿儲存成功後再離開或換裝置')
    expect(html).toContain('先讀先試 (約 10 分鐘)')
    expect(html).toContain('理解與練習')
    expect(html).toContain('複習與作業')
  })

  it('10. preserves explicit submit button with unhurried whole-material submission flow', () => {
    const html = renderToStaticMarkup(
      <PaperReader projection={sampleProjection} studentPdfUrl="https://example.com/student.pdf" />
    )

    expect(html).toContain('提交整份教材')
    expect(html).toContain('請完成主課必做題再交卷；提交後即可核對正解與參考寫法。')
    expect(html).toContain('記錄紙本完成')
  })

  it('11. includes session navigation and chapter toolbar integration', () => {
    const html = renderToStaticMarkup(
      <PaperReader projection={sampleProjection} studentPdfUrl="https://example.com/student.pdf" />
    )

    expect(html).toContain('paper-reader-toolbar')
    expect(html).toContain('paper-chapter-nav')
  })

  it('12. integrates MaterialNextStepPanel for optional feedback and explicit requests', async () => {
    const { MaterialNextStepPanel } = await import('./MaterialNextStepPanel')
    const panelHtml = renderToStaticMarkup(
      <MaterialNextStepPanel
        materialId="mat-test-1"
        nextRequested={false}
        actionBusy={false}
        onRequestNext={vi.fn()}
        feedbackChoice="ask"
        onOpenFeedback={vi.fn()}
        onSkipFeedback={vi.fn()}
      />
    )
    expect(panelHtml).toContain('下一步')
    expect(panelHtml).toContain('申請下一份教材')
    expect(panelHtml).toContain('補充孩子近況')
  })

  it('13. renders split submission summary stats without mixed percentage scoring', () => {
    const summary = summarizeSubmission(sampleProjection.student_lesson, [
      { question_id: 'q-mc-1', status: 'correct' },
      { question_id: 'q-table-1', status: 'open_review' },
      { question_id: 'q-hw-1', status: 'unanswered' },
    ])
    const html = renderToStaticMarkup(
      <SubmissionSummaryStats
        summary={summary}
        results={[
          { question_id: 'q-mc-1', status: 'correct' },
          { question_id: 'q-table-1', status: 'open_review' },
          { question_id: 'q-hw-1', status: 'unanswered' },
        ]}
        flaggedCount={1}
      />,
    )
    expect(html).toContain('選擇題 1/1 正確')
    expect(html).toContain('寫作題 1 題請對照參考答案')
    expect(html).toContain('未作答 1 題')
    expect(html).toContain('疑似隨手打 1 題')
    expect(html).not.toContain('%')
  })

  it('14. renders QuestionRenderer side-by-side open comparison, localized Answers vary, and wrong MCQ badge', () => {
    const html = renderToStaticMarkup(
      <SubmissionResultsContext.Provider
        value={[
          { question_id: 'q-mc-1', status: 'incorrect', correct_answer: 'B' },
          { question_id: 'q-hw-1', status: 'open_review', correct_answer: 'Answers vary. Example: He stayed; She left' },
        ]}
      >
        <QuestionRenderer
          question={sampleProjection.student_lesson.practice![0].questions[0]}
          index={0}
          draftAnswers={{ 'q-mc-1': 'A' }}
          onAnswerChange={vi.fn()}
        />
        <QuestionRenderer
          question={sampleProjection.student_lesson.homework!.questions[0]}
          index={1}
          draftAnswers={{ 'q-hw-1': 'My draft answer' }}
          onAnswerChange={vi.fn()}
        />
      </SubmissionResultsContext.Provider>,
    )
    expect(html).toContain('你選的')
    expect(html).toContain('✓ 正解')
    expect(html).toContain('寫作題 · 對照參考答案')
    expect(html).toContain('你的作答')
    expect(html).toContain('參考寫法')
    expect(html).toContain('答案不唯一 · 範例：He stayed')
    expect(html).toContain('She left')
  })

  it('15. renders PaperReader in desk mode with 1-second hold button and hides paper fast-track', () => {
    const firstStage = renderToStaticMarkup(
      <PaperReader projection={sampleProjection} mode="desk" onBackToDesk={vi.fn()} />,
    )
    expect(firstStage).not.toContain('送出主課作答')
    expect(firstStage).toContain('回到我的書桌')
    const shortLesson = { ...sampleProjection.student_lesson, instruction: [], practice: [
      { id: 'warmup', titleZh: '暖身', questions: [{ id: 'warm', prompt: 'Hello?' }] },
    ] }
    const html = renderToStaticMarkup(
      <PaperReader projection={{ ...sampleProjection, student_lesson: shortLesson }} mode="desk" onBackToDesk={vi.fn()} />,
    )
    expect(html).toContain('送出主課作答')
    expect(html).toContain('按住 1 秒確認交卷')
    expect(html).toContain('回到我的書桌')
    expect(html).not.toContain('記錄紙本完成')
    expect(html).not.toContain('查看所有教材與學習紀錄')
  })

  it('16. normalizes IPA slashes, aligns direct-reading Read-First copy, and numbers homework continuously', () => {
    const proj = {
      ...sampleProjection,
      student_lesson: {
        ...sampleProjection.student_lesson,
        opening: {
          goalsZh: ['目標'],
          howToUseZh: '說明',
          activity: { type: 'direct-reading' as const },
        },
        vocabulary: [
          {
            id: 'v-history',
            word: 'history',
            partOfSpeech: 'n.',
            pronunciationHint: '/ˈhɪs.tər.i/',
            meaningZh: '歷史',
            exampleEn: 'Martin wrote the ancient history.',
            status: 'new' as const,
          },
        ],
        practice: [
          {
            id: 'p1',
            stage: 'mission' as const,
            titleZh: '任務',
            instructionsZh: '讀文章',
            questions: [
              { id: 'q1_reading', prompt: 'P Q1?', writingLines: 1 },
              { id: 'q2_reading', prompt: 'P Q2?', writingLines: 1 },
            ],
          },
        ],
        homework: {
          purposeZh: '作業',
          estimatedMinutes: 10,
          questions: [{ id: 'q3_hw', prompt: 'HW Q3?', writingLines: 1 }],
        },
      },
    }
    const html = renderToStaticMarkup(<PaperReader projection={proj} />)
    expect(html).toContain('/ˈhɪs.tər.i/')
    expect(html).not.toContain('//ˈhɪs.tər.i//')
    expect(html).toContain('請先進入主文章閱讀，遇到生字試著從前後文猜意思，再對照核心字彙。')
    expect(html).toContain('Q1.')
    expect(html).toContain('Q2.')
    expect(html).toContain('Q3.')
  })
})
