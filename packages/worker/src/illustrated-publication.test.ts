import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { selectIllustration, renderCurriculumStudentHtml, renderCurriculumParentAnswerHtml, renderCurriculumPackagePair } from '@paper-english/pdf'
import { fixture } from './test-support/release-fixture.js'

describe('student illustration publication', () => {
  it('freezes paper-cut/1 for historical reprints', async () => {
    const digest = createHash('sha256')
    for (const file of ['bank','field','frames','ink','landscape','people','sports','tales','town','venues','workshop','lesson']) {
      const source = await readFile(resolve(import.meta.dirname, '../../illustrations', file + '.mjs'), 'utf8')
      digest.update(source.replaceAll('\r\n', '\n'))
    }
    expect(digest.digest('hex')).toBe('86e7e5738a975ac4a3c11be5c44cc04806e773ee9a180432c219382ac155ff90')
  })
  it('matches whole tags, respects settings and ignores non-visible evidence (paper-cut/1)', () => {
    const { pkg } = fixture('rel-1.12')
    const reading = pkg.studentLesson.reading
    reading.title = 'Basketball after school'
    reading.contextZh = '他們在籃球場投籃。'
    const recipe = selectIllustration(pkg)
    expect(recipe).toMatchObject({ version: 'paper-cut/1', subject: 'basketball', venue: 'hoop' })
    pkg.answers = [{ answer: 'whale' }]
    expect(selectIllustration(pkg)).toEqual(recipe)
    reading.title = 'A hidden category'
    reading.contextZh = '請同學閱讀文章，先找出原因。'
    expect(selectIllustration(pkg)).toBeNull()
    reading.title = 'Table tennis'
    expect(selectIllustration(pkg)?.subject).toBe('tabletennis')
    reading.title = 'Blue whales'
    reading.contextZh = '海洋深處'
    expect(selectIllustration(pkg)).toMatchObject({ version: 'paper-cut/1', subject: 'whale', venue: 'bay' })
  })
  it('fixes homonyms, matches teen topics, and enforces confidence floor (paper-cut/1.1)', () => {
    const cases: Array<[string, string, { subject: string; venue?: string } | null]> = [
      ['How Steph Curry Trains His Three-Point Shot', 'NBA 球星如何在練習中磨練三分球', { subject: 'basketball', venue: 'hoop' }],
      ['How Athletes Train Every Morning', '運動員每天早上如何訓練體能', null],
      ['How keshi Writes Songs in His Bedroom', '創作歌手在家裡寫歌錄音的故事', { subject: 'guitar', venue: 'studio' }],
      ['How BTS Prepares a Stage Routine', '韓國團體如何為演唱會排練舞蹈', { subject: 'dance', venue: 'stage' }],
      ['Shohei Ohtani and Two-Way Baseball', '大谷翔平如何兼顧投手與打擊', { subject: 'baseball', venue: 'stadium' }],
      ['Taylor Swift and Her World Tour', '流行歌手如何籌備全球巡迴演唱會', { subject: 'microphone', venue: 'stage' }],
      ['Makoto Shinkai and Light in Anime', '新海誠動畫如何用光影說故事', { subject: 'film', venue: 'studio' }],
      ['How Lego Bricks Fit Together', '樂高積木為何幾十年來都能緊密卡合', { subject: 'puzzle' }],
      ['Why Central Banks Raise Interest Rates', '央行升息如何影響日常物價', null],
    ]
    for (const [title, contextZh, expected] of cases) {
      const { pkg } = fixture('rel-1.13')
      pkg.studentLesson.reading.title = title
      pkg.studentLesson.reading.contextZh = contextZh
      const recipe = selectIllustration(pkg)
      if (expected === null) {
        expect(recipe, title).toBeNull()
      } else {
        expect(recipe, title).toMatchObject({ version: 'paper-cut/1.1', ...expected })
      }
    }
  })
  it('renders parentConversationStarterZh only in Parent PDF and omits when absent', () => {
    const { pkg } = fixture('current')
    const starter = '文章提到每次只改一個條件，你做實驗也會這樣嗎？'
    pkg.parentConversationStarterZh = starter
    const parentHtml = renderCurriculumParentAnswerHtml(pkg)
    const studentHtml = renderCurriculumStudentHtml(pkg)
    expect(parentHtml).toContain('30 秒家長速覽卡')
    expect(parentHtml).toContain('餐桌聊一句')
    expect(parentHtml).toContain(starter)
    expect(studentHtml).not.toContain('餐桌聊一句')
    expect(studentHtml).not.toContain(starter)
    delete pkg.parentConversationStarterZh
    expect(renderCurriculumParentAnswerHtml(pkg)).not.toContain('餐桌聊一句')
  })
  it('keeps the parent key and historical editions free of new illustrations', () => {
    const { pkg } = fixture('current')
    expect(renderCurriculumStudentHtml(pkg)).toContain('data:image/svg+xml')
    expect(renderCurriculumParentAnswerHtml(pkg)).not.toContain('data:image/svg+xml')
    expect(renderCurriculumStudentHtml(fixture('pre-art').pkg)).not.toContain('data:image/svg+xml')
  })
  it('supports teen-pack subjects on paper-cut/2.1 while keeping paper-cut/2 strictly on frozen 128 subjects', () => {
    const teenCases: Array<[string, string]> = [
      ['esports', 'studio'],
      ['boba', 'street'],
      ['pitcher_mound', 'stadium'],
      ['anime_desk', 'studio'],
    ]
    for (const [subject, venue] of teenCases) {
      const { pkg } = fixture('current')
      pkg.studentLesson.reading.illustration = { subject, venue, mood: 'lanterns' }
      const recipe = selectIllustration(pkg)
      expect(recipe, subject).toMatchObject({ version: 'paper-cut/2.1', subject, venue, sky: 'lanterns' })
      expect(renderCurriculumStudentHtml(pkg)).toContain('data:image/svg+xml')

      // paper-cut/2 (rel-3.0) rejects teen-pack subjects cleanly so historical reprints never drift
      const { pkg: v2Pkg } = fixture('rel-3.0')
      v2Pkg.studentLesson.reading.illustration = { subject, venue }
      expect(selectIllustration(v2Pkg), `${subject} on paper-cut/2`).toBeNull()
    }
    const { pkg: nullPkg } = fixture('current')
    nullPkg.studentLesson.reading.illustration = null
    expect(selectIllustration(nullPkg)).toBeNull()
  })
  it.runIf(process.env.PAPERBOND_ART_PROOF === '1')('exports the synthetic lesson and inspected PDF pair', async () => {
    const { pkg } = fixture('current')
    const output = resolve(import.meta.dirname, '../../../output/pdf/illustrated')
    await mkdir(output, { recursive: true })
    // Visual fixture only. Omit unrelated validator anchors and replace placeholder answers.
    const blocks = pkg.studentLesson.reading.blocks
    blocks[0].text = blocks[0].text.split(' Photovoltaic cells')[0]
    blocks[1].text = blocks[1].text.split(' Many solar cells')[0]
    blocks[2].text = blocks[2].text.split(' The electricity')[0]
    const examples: Record<string, [string, string, string]> = {
      partner: ['n.', 'Jay is my partner.', 'Jay 是我的夥伴。'],
      suggest: ['v.', 'I suggest trying a smaller light.', '我建議試試小一點的燈。'],
      sort: ['v.', 'Can you sort books by color?', '你能依顏色將書分類嗎？'],
      camera: ['n.', 'The camera sees a blue cover.', '相機拍到藍色的封面。'],
      repeat: ['v.', 'Let’s repeat the test.', '我們再做一次測試吧。'],
      result: ['n.', 'Write down the result.', '把結果記下來。'],
      mistake: ['n.', 'I found a mistake in my notes.', '我在筆記中找到一個錯誤。'],
    }
    for (const v of pkg.studentLesson.vocabulary) {
      const [partOfSpeech, exampleEn, exampleZh] = examples[v.word]
      Object.assign(v, { partOfSpeech, exampleEn, exampleZh })
    }
    pkg.studentLesson.instruction[0].blocks[0].textZh = '問現在的動作時，主詞為 he、she、it 或單數名詞用 does，其餘用 do。後面的動詞用原形。例句：Does the camera work? Do the books move?'
    const key: Record<string, [string, string]> = {
      G1: ['It mistakes blue covers for green ones.', '第一段說明相機把藍色封面看成綠色。'],
      G2: ['She changes the light above the camera.', '找第二段 changes 後面的受詞。'],
      I1: ['She wants to see if the new light helps.', '重複相同測試才能比較換燈前後的差異。'],
      I2: ['They compare both test records.', '第三段指出兩人比較兩次測試紀錄。'],
      C1: ['A', 'Mina 拒絕一次更換所有零件。'],
      C2: ['A', '最後一段說明團隊如何從每次測試學習。'],
      P1: ['I would test a cover to keep light out of the camera.', '示例包含想改變的項目及原因，其他合理做法也可以。'],
      R1: ['Use does with he, she, it or a singular noun.', '這裡練習一般現在式的問句，後接原形動詞。'],
      R2: ['My partner checks the result.', '可用其他本課單字，確認語意和詞性。'],
      H1: ['The robot has a small camera.', 'camera 是可數名詞，單數時可在前面加 a。'],
      H2: ['She needs to know which change helps.', '一次改很多因素，難以判斷效果來自哪裡。'],
      H3: ['Does the robot sort books?', '主詞是單數，使用 Does，後面接原形 sort。'],
    }
    for (const item of pkg.answers) {
      const [answer, explanationZh] = key[item.questionId]
      Object.assign(item, { answer, explanationZh, followUpZh: null })
    }
    pkg.studentLesson.reading.wordCount = blocks.map((b: { text: string }) => b.text).join(' ').split(/\s+/u).length
    await renderCurriculumPackagePair(pkg, output)
    const lesson = structuredClone(pkg.studentLesson)
    lesson.reading.illustration = selectIllustration(pkg)
    await writeFile(resolve(output, 'lesson.json'), JSON.stringify(lesson))
  }, 60000)
})
