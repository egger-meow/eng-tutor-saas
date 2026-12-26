import { expect, it } from 'vitest'
import { buildPacketPlanningPrompt, validatePacketPlan } from './packet-planning.js'
import { buildPrivatePlanningCapsule, measurePromptInput } from './local-codex-authoring.js'

const item = { itemId: 'q1', targetSkill: 'local_inference', targetLanguageDifficulty: 'A2_basic', targetCognitiveDepth: 'D3_multi_step_synthesis', learningFunction: 'infer a turning point from evidence', reasoningOperation: 'inference', responseFormat: 'table:organizer', formatRationale: 'connect clues to a justified inference', scaffoldLevel: 'supported' }
const plan = { selectedAngle: 'A named character decision', evidenceRationale: 'Supported by researched evidence', hookPitch: 'One quiet choice changed the entire final scene.', wtfFact: 'The animators redrew the sequence three times to match real light angles.', selectedLearningTargets: { vocabulary: ['choice'], grammar: ['past_simple'] }, assessmentPlans: [item] }
it('rejects missing decisions, duplicate IDs and non-string targets instead of inventing curriculum', () => {
  for (const field of ['itemId', 'targetSkill', 'targetLanguageDifficulty', 'targetCognitiveDepth', 'learningFunction', 'reasoningOperation', 'responseFormat', 'formatRationale', 'scaffoldLevel']) {
    const missing = { ...item, [field]: undefined }
    expect(() => validatePacketPlan({ ...plan, assessmentPlans: [missing] }, {})).toThrow('PACKET_PLAN_INVALID')
  }
  expect(() => validatePacketPlan({ ...plan, assessmentPlans: [item, item] }, {})).toThrow('duplicate itemId')
  expect(() => validatePacketPlan({ ...plan, selectedLearningTargets: { vocabulary: [{}], grammar: [] } }, {})).toThrow('non-empty strings')
  expect(validatePacketPlan(plan, {}).assessmentPlans[0].targetCognitiveDepth).toBe('D3_multi_step_synthesis')
})
it('preserves actual claim interests, feedback and delivery guidance without mutating the snapshot', () => {
  const context = { child: { grade: 8, preferences: { interests: ['keshi', 'Chihiro from Spirited Away'] } }, feedback: { difficulty: 'too_easy' }, learningState: { grammar_focus: 'past_simple' }, profile: { weekly_minutes: 45 }, recentDeliveryMemory: [{ materialWeek: 'Week 10', responseLayoutTypes: ['table'], pedagogicalFormats: ['table:grid'] }] }
  const before = JSON.stringify(context)
  expect(buildPrivatePlanningCapsule(context).topics).toEqual(['keshi', 'Chihiro from Spirited Away'])
  const prompt = buildPacketPlanningPrompt(context, 'Public source evidence')
  for (const value of ['Chihiro', 'too_easy', 'past_simple', 'table:grid']) expect(prompt).toContain(value)
  expect(JSON.stringify(context)).toBe(before)
})
it('measures UTF-8 inputs without recording private prompt content or claiming token usage', () => {
  const metric = measurePromptInput('中文 abc')
  expect(metric.chars).toBe(6)
  expect(metric.bytes).toBe(10)
  expect(metric.sha256).toHaveLength(64)
  expect(metric).not.toHaveProperty('input')
  expect(metric).not.toHaveProperty('tokens')
})

it('uses profile preferences when other claim preference shapes are absent', () => {
  expect(buildPacketPlanningPrompt({ profile: { preferences: { interests: ['IU'] } } }, 'evidence')).toContain('IU')
})

it('includes assessment evidence and resolved evidence in prompt, honoring precedence', () => {
  const context = {
    child: { grade: 7 },
    cutoffTimestamp: '2026-09-01T00:00:00.000Z',
    assessmentEvidence: {
      projectionVersion: 'child-assessment-state-v1',
      assessedAt: '2026-08-15T00:00:00.000Z',
      freshness: 'fresh',
      ageDays: 17,
      domains: {
        reading: { domain: 'reading', level: 'needs_support', confidence: 'high' },
        grammar: { domain: 'grammar', level: 'developing', confidence: 'medium' },
        vocabulary: { domain: 'vocabulary', level: 'developing', confidence: 'high' },
      },
      skills: {
        inference: {
          level: 'needs_support',
          confidence: 'high',
        },
      },
    },
  }

  const prompt = buildPacketPlanningPrompt(context, 'Research evidence on marine biology')
  expect(prompt).toContain('"assessmentEvidence"')
  expect(prompt).toContain('"resolvedEvidence"')
  expect(prompt).toContain('"prioritySkills"')
  expect(prompt).toContain('"canonicalCapSkill":"local_inference"')
  expect(prompt).toContain('"direction":"support"')
  expect(prompt).toContain('"fresh"')
  // Ensure the planning guidance mentions resolvedEvidence
  expect(prompt).toContain('Calibrate difficulty and scaffolding using `resolvedEvidence`')
})

it('includes direct child post-submission reflection in planningContext and guidance', () => {
  const prompt = buildPacketPlanningPrompt({
    child: { grade: 8 },
    childReflection: {
      difficultyFeel: 'hard',
      nextTopicWish: 'custom',
      customTopicNote: 'Minecraft 紅石電路',
      source: 'child_desk',
    },
  }, 'Research evidence on Minecraft')
  expect(prompt).toContain('"childReflection"')
  expect(prompt).toContain('Minecraft 紅石電路')
  expect(prompt).toContain('Direct Child Post-Submission Reflection')
})
