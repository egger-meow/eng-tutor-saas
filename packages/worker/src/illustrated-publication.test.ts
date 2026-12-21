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
  it('matches whole tags, respects settings and ignores non-visible evidence', () => {
    const { pkg } = fixture('current')
    const reading = pkg.studentLesson.reading
    reading.title = 'Basketball after school'
    reading.contextZh = '他們在籃球場投籃。'
    const recipe = selectIllustration(pkg)
    expect(recipe).toMatchObject({ subject: 'basketball', venue: 'hoop' })
    pkg.answers = [{ answer: 'whale' }]
    expect(selectIllustration(pkg)).toEqual(recipe)
    reading.title = 'A hidden category'
    reading.contextZh = '請同學閱讀文章，先找出原因。'
    expect(selectIllustration(pkg)).toBeNull()
    reading.title = 'Table tennis'
    expect(selectIllustration(pkg)?.subject).toBe('tabletennis')
    reading.title = 'Blue whales'
    reading.contextZh = '海洋深處'
    expect(selectIllustration(pkg)).toMatchObject({ subject: 'whale', venue: 'bay' })
  })
  it('keeps the parent key and historical editions free of new illustrations', () => {
    const { pkg } = fixture('current')
    expect(renderCurriculumStudentHtml(pkg)).toContain('data:image/svg+xml')
    expect(renderCurriculumParentAnswerHtml(pkg)).not.toContain('data:image/svg+xml')
    expect(renderCurriculumStudentHtml(fixture('pre-art').pkg)).not.toContain('data:image/svg+xml')
  })
  it.runIf(process.env.PAPERBOND_ART_PROOF === '1')('exports the synthetic lesson and inspected PDF pair', async () => {
    const { pkg } = fixture('current')
    const output = resolve(import.meta.dirname, '../../../output/pdf/illustrated')
    await mkdir(output, { recursive: true })
    // The legacy grounding fixture appends three solar facts for validator coverage.
    // Tie those sentences into this visual proof without changing production prompts.
    const blocks = pkg.studentLesson.reading.blocks
    blocks[0].text = blocks[0].text.replace('Photovoltaic cells', 'The robot runs on sunlight. Photovoltaic cells')
    blocks[1].text = blocks[1].text.replace('Many solar cells', 'Jay points to the power supply. Many solar cells')
    blocks[2].text = blocks[2].text.replace('The electricity', 'They keep the window bright for the solar cells. The electricity')
    pkg.studentLesson.reading.wordCount = blocks.map((b: { text: string }) => b.text).join(' ').split(/\s+/u).length
    await renderCurriculumPackagePair(pkg, output)
    const lesson = structuredClone(pkg.studentLesson)
    lesson.reading.illustration = selectIllustration(pkg)
    await writeFile(resolve(output, 'lesson.json'), JSON.stringify(lesson))
  }, 60000)
})
