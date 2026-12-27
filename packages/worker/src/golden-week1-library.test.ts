import { desiredAuthoringContract, REL_3_2_CONTRACT } from './authoring-claim-contract.js'
import { describe, expect, it, vi } from 'vitest'
import {
  buildGoldenGapPlan,
  computeCanonicalSha256,
  parseGoldenPacketEnvelope,
  publishGoldenPacket,
  type GoldenWeek1PacketEnvelope,
} from './golden-week1-library.js'
import { CURRENT_RELEASE_ID, CURRENT_SCHEMA_VERSION } from '@paper-english/generator'

vi.mock('@paper-english/generator', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@paper-english/generator')>()
  return {
    ...actual,
    validateCurriculumPackageForFinisher: vi.fn((source: unknown) => ({
      success: true as const,
      curriculumPackage: source as never,
    })),
  }
})

function sampleEnvelope(overrides: Partial<GoldenWeek1PacketEnvelope> = {}): GoldenWeek1PacketEnvelope {
  return {
    slug: 'g8-standard-minecraft-v1',
    grade: 8,
    levelTier: 'standard',
    interestCluster: 'acg_tech',
    title: 'Minecraft 紅石邏輯與城市規劃',
    topicTags: ['遊戲', 'Minecraft', '科技'],
    routingSummary: '適合喜歡沙盒建造與邏輯推理的國二學生',
    isActive: true,
    canonicalSource: {
      metadata: { ...desiredAuthoringContract },
      studentLesson: { reading: { title: 'Redstone Logic' } },
    },
    ...overrides,
  }
}

describe('golden-week1-library', () => {
  it('computes deterministic sorted-key SHA-256 regardless of property order', () => {
    const a = computeCanonicalSha256({ b: 2, a: { y: 1, x: 0 } })
    const b = computeCanonicalSha256({ a: { x: 0, y: 1 }, b: 2 })
    expect(a).toBe(b)
    expect(a).toMatch(/^[0-9a-f]{64}$/u)
  })

  it('validates packet envelope schema and rejects invalid fields', () => {
    const valid = parseGoldenPacketEnvelope(sampleEnvelope())
    expect(valid.slug).toBe('g8-standard-minecraft-v1')
    expect(() => parseGoldenPacketEnvelope({ ...sampleEnvelope(), slug: 'BAD SLUG!' })).toThrow(/invalid slug/u)
    expect(() => parseGoldenPacketEnvelope({ ...sampleEnvelope(), grade: 10 })).toThrow(/grade must be 7, 8, or 9/u)
    expect(() => parseGoldenPacketEnvelope({ ...sampleEnvelope(), topicTags: [] })).toThrow(/at least one tag/u)
  })

  it('prioritizes empty and high-demand cells in gap plan', () => {
    const plan = buildGoldenGapPlan(
      [sampleEnvelope()],
      {
        mode: 'golden_instant',
        totalActiveTemplates: 1,
        cells: [
          {
            grade: 7,
            levelTier: 'support',
            activeCount: 0,
            totalUsage: 0,
            slugs: [],
            coveredClusters: [],
            coveredTopicTags: [],
            realStudentCount: 15,
            demandInterests: [{ interest: '遊戲', count: 10 }],
          },
          {
            grade: 8,
            levelTier: 'standard',
            activeCount: 1,
            totalUsage: 2,
            slugs: ['g8-standard-minecraft-v1'],
            coveredClusters: ['acg_tech'],
            coveredTopicTags: ['遊戲'],
            realStudentCount: 5,
            demandInterests: [{ interest: '運動', count: 3 }],
          },
        ],
        routingStats30d: {
          total: 10,
          byMethod: { llm_classifier: 7, deterministic_fallback: 3 },
          llmClassifierRate: 0.7,
        },
      },
    )

    expect(plan.cells).toHaveLength(9)
    expect(plan.recommendedNext[0]?.grade).toBe(7)
    expect(plan.recommendedNext[0]?.levelTier).toBe('support')
    expect(plan.recommendedNext[0]?.suggestedCluster).toBe('acg_tech')
    expect(plan.routingStats30d).toEqual({
      total: 10,
      byMethod: { llm_classifier: 7, deterministic_fallback: 3 },
      llmClassifierRate: 0.7,
    })

    const localOnlyPlan = buildGoldenGapPlan([sampleEnvelope()])
    expect(localOnlyPlan.routingStats30d).toBeNull()
  })

  it('keeps the original reviewed release in the template RPC after a prompt upgrade', async () => {
    const rpc = vi.fn(async () => ({ data: {}, error: null }))
    const upload = vi.fn(async () => ({ error: null }))
    const envelope = sampleEnvelope()
    envelope.canonicalSource.metadata = { ...REL_3_2_CONTRACT }
    await publishGoldenPacket({ rpc, storage: { from: () => ({ upload }) } } as never, envelope, {
      render: async () => ({ student: Buffer.from('student'), parentAnswer: Buffer.from('parent') }),
      inspect: async () => ({}) as never,
    })
    expect(rpc).toHaveBeenCalledWith('worker_upsert_golden_week1_template', expect.objectContaining({
      p_release_id: REL_3_2_CONTRACT.releaseId, p_worker_version: REL_3_2_CONTRACT.workerVersion,
      p_prompt_version: REL_3_2_CONTRACT.promptVersion,
    }))
  })

  it('publishes PDFs and upserts versioned template metadata, or skips remote writes in dry-run', async () => {
    const uploadMock = vi.fn(async () => ({ data: { path: 'ok' }, error: null }))
    const rpcMock = vi.fn(async () => ({ data: { slug: 'g8-standard-minecraft-v1' }, error: null }))
    const client = {
      storage: { from: () => ({ upload: uploadMock }) },
      rpc: rpcMock,
    } as never

    const envelope = sampleEnvelope()

    await expect(publishGoldenPacket(client, {
      ...envelope, canonicalSource: { metadata: { ...REL_3_2_CONTRACT, promptVersion: desiredAuthoringContract.promptVersion } },
    }, { dryRun: true })).rejects.toThrow('promptVersion')
    const dryRes = await publishGoldenPacket(client, envelope, { dryRun: true })
    expect(dryRes.dryRun).toBe(true)
    expect(uploadMock).not.toHaveBeenCalled()
    expect(rpcMock).not.toHaveBeenCalled()

    const res = await publishGoldenPacket(client, envelope, {
      dryRun: false,
      render: async () => ({
        student: Buffer.from('%PDF-1.4 student'),
        parentAnswer: Buffer.from('%PDF-1.4 parent'),
      }),
      inspect: async () => ({}) as never,
    })

    expect(res.dryRun).toBe(false)
    expect(res.studentPdfPath).toBe('golden-week1/g8-standard-minecraft-v1/student.pdf')
    expect(res.parentAnswerPdfPath).toBe('golden-week1/g8-standard-minecraft-v1/parent-answer.pdf')
    expect(uploadMock).toHaveBeenCalledTimes(2)
    expect(rpcMock).toHaveBeenCalledWith(
      'worker_upsert_golden_week1_template',
      expect.objectContaining({
        p_slug: 'g8-standard-minecraft-v1',
        p_release_id: CURRENT_RELEASE_ID,
        p_schema_version: CURRENT_SCHEMA_VERSION,
        p_student_pdf_path: 'golden-week1/g8-standard-minecraft-v1/student.pdf',
        p_parent_answer_pdf_path: 'golden-week1/g8-standard-minecraft-v1/parent-answer.pdf',
      }),
    )
  })
})
