import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import type { CurriculumPackageV30 } from '@paper-english/generator'
import { buildGoldenEditions } from './golden-week1-editions.js'
import { loadLocalGoldenPackets, computeCanonicalSha256 } from './golden-week1-library.js'

const dir = fileURLToPath(new URL('../../../content/golden-week1/', import.meta.url))

it('bounds added writing by level while leaving the primary lesson and review intact', async () => {
  const packets = await loadLocalGoldenPackets(dir)
  const bases = new Map(packets.filter(p => !p.targetMinutes).map(p => [p.slug, p]))
  for (const p of packets.filter(p => p.targetMinutes)) {
    const base = bases.get(p.slug.replace(/-m\d+$/, ''))!.canonicalSource as unknown as CurriculumPackageV30
    const pkg = p.canonicalSource as unknown as CurriculumPackageV30
    expect(pkg.studentLesson.opening.howToUseZh).not.toMatch(/\d+\s*分鐘/)
    expect(pkg.studentLesson.homework).toEqual(base.studentLesson.homework)
    const start = base.studentLesson.practice.length
    expect(pkg.studentLesson.practice.slice(0, start)).toEqual(base.studentLesson.practice)
    const missions = pkg.studentLesson.practice.slice(start)
    for (const mission of missions) {
      expect(mission.titleZh + mission.instructionsZh).not.toMatch(/重組句子|確認語序/)
      expect(mission.missionTagZh).toContain(mission.titleZh)
      if (mission.titleZh === '從線索推論') expect(mission.questions.every(q => q.itemType === 'inference')).toBe(true)
    }
    const extra = missions.flatMap(s => s.questions)
    const cap = { support: 0, standard: 3, challenge: 4 }[p.levelTier]
    expect(extra.filter(q => !q.options).length, p.slug).toBeLessThanOrEqual(cap)
    for (const q of extra) {
      const a = pkg.answers.find(a => a.questionId === q.id)!
      if (q.options) {
        expect(new Set(q.options).size).toBe(4)
        expect(a.answer).toMatch(/^[A-D]$/)
        expect(q.writingLines).toBe(0)
        expect(pkg.qualityEvidence.criticalChecks.some(c => c.id === 'cap-plan:' + q.id)).toBe(true)
      }
      if (p.levelTier === 'support') expect(q.difficulty).toBe('supported')
    }
  }
})

it('binds editorial overrides to the task across durations and rejects stale keys', async () => {
  const base = (await loadLocalGoldenPackets(dir)).find(p => !p.targetMinutes && p.levelTier === 'support')!
  const extension = JSON.parse(await readFile(resolve(dir, 'editions', base.slug + '.json'), 'utf8'))
  const original = buildGoldenEditions(base, extension)
  const pkg = original[2]!.canonicalSource as unknown as CurriculumPackageV30
  const plan = JSON.parse(pkg.qualityEvidence.criticalChecks.find(c => c.id === 'cap-plan:E1')!.evidence)
  const word0 = { itemType: 'vocabulary', prompt: 'Synthetic example', options: ['a', 'b', 'c', 'd'], answer: 'C', explanationZh: '測試', plan }
  const changed = buildGoldenEditions(base, { ...extension, choices: { ...extension.choices, word0 } })
  for (const [index, p] of changed.entries()) {
    const candidate = p.canonicalSource as unknown as CurriculumPackageV30
    expect(candidate.answers.find(a => a.questionId === 'E1')!.answer).toBe('C')
    expect(computeCanonicalSha256(p.canonicalSource)).not.toBe(computeCanonicalSha256(original[index]!.canonicalSource))
  }
  expect(() => buildGoldenEditions(base, { ...extension, choices: { typo: word0 } })).toThrow('unknown choice')
  expect(() => buildGoldenEditions(base, { ...extension, choices: { word0: { ...word0, plan: undefined } } })).toThrow('missing CAP plan')
  for (const prompt of ['It ____d.', 'A few ____s.', 'They re____.']) {
    const choices = { ...extension.choices, word0: { ...word0, prompt } }
    expect(() => buildGoldenEditions(base, { ...extension, choices })).toThrow('whole-word blanks')
  }
})

it('requires authored tasks and binds headline and evidence edits only to the long edition', async () => {
  const base = (await loadLocalGoldenPackets(dir)).find(p => !p.targetMinutes && p.levelTier === 'challenge')!
  const extension = JSON.parse(await readFile(resolve(dir, 'editions', base.slug + '.json'), 'utf8'))
  const original = buildGoldenEditions(base, extension)
  extension.writing.headline.prompt = '替這篇文章下標。'
  extension.writing.evidence.prompt = '找出支持判斷的關鍵字。'
  const revised = buildGoldenEditions(base, extension)
  expect(revised.slice(0, 2)).toEqual(original.slice(0, 2))
  const pkg = revised[2]!.canonicalSource as unknown as CurriculumPackageV30
  const prompts = pkg.studentLesson.practice.flatMap(m => m.questions.map(q => q.prompt))
  expect(prompts).toContain(extension.writing.evidence.prompt)
  expect(prompts).toContain(extension.writing.headline.prompt)
  extension.writing.evidence.answer = 'fabricated quote'
  expect(() => buildGoldenEditions(base, extension)).toThrow('evidence must quote')
  delete extension.choices.ending2
  expect(() => buildGoldenEditions(base, extension)).toThrow('author contextual choices for ending2')
})
