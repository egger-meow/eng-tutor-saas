import { z } from 'zod'

export const TextbookPublisherSchema = z.enum(['康軒', '翰林', '南一', '佳音', 'other'])
export type TextbookPublisher = z.infer<typeof TextbookPublisherSchema>

export const VerificationStatusSchema = z.enum(['verified', 'partial', 'unverified'])
export type TextbookVerificationStatus = z.infer<typeof VerificationStatusSchema>

export const CanonicalCapSkillSchema = z.enum([
  'explicit_detail',
  'local_inference',
  'cross_sentence_inference',
  'vocabulary_in_context',
  'grammar_in_context',
  'main_idea',
  'pragmatic_meaning',
  'discourse_relationship',
  'information_integration',
  'sequence_cause_consequence',
  'reference_resolution',
  'text_structure',
  'purpose_speaker_intent',
])
export type CanonicalCapSkill = z.infer<typeof CanonicalCapSkillSchema>

export const TextbookSourceSchema = z.object({
  title: z.string().min(1),
  url: z.string().url().nullable(),
  checkedAt: z.string().min(1),
})
export type TextbookSource = z.infer<typeof TextbookSourceSchema>

export const TextbookUnitSchema = z.object({
  unitCode: z.string().min(1),
  title: z.string().min(1).nullable(),
  theme: z.string().min(1).nullable(),
  communicationFunctions: z.array(z.string().min(1)),
  coreVocabIds: z.array(z.string().min(1)),
  phrases: z.array(z.string().min(1)),
  grammarIds: z.array(z.string().min(1)),
  prerequisiteGrammarIds: z.array(z.string().min(1)),
  capSkills: z.array(CanonicalCapSkillSchema),
  readingGenres: z.array(z.string().min(1)),
  conceptStage: z.enum(['intro', 'review', 'extension']),
  verificationStatus: VerificationStatusSchema,
  sourceUrl: z.string().url().nullable(),
})
export type TextbookUnit = z.infer<typeof TextbookUnitSchema>

export const TextbookVolumeSchema = z.object({
  publisher: TextbookPublisherSchema,
  curriculum: z.literal('108課綱'),
  edition: z.string().min(1).nullable(),
  volume: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
  grade: z.union([z.literal(7), z.literal(8), z.literal(9)]),
  semester: z.union([z.literal(1), z.literal(2)]),
  verificationStatus: VerificationStatusSchema,
  sources: z.array(TextbookSourceSchema),
  units: z.array(TextbookUnitSchema),
})
export type TextbookVolume = z.infer<typeof TextbookVolumeSchema>

export const PublisherCatalogSchema = z.object({
  publisher: TextbookPublisherSchema,
  curriculum: z.literal('108課綱'),
  updatedAt: z.string().min(1),
  volumes: z.array(TextbookVolumeSchema),
})
export type PublisherCatalog = z.infer<typeof PublisherCatalogSchema>
