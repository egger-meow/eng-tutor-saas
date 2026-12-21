import { describe, expect, it } from 'vitest'
import {
  CurriculumPackageSchema,
  CurriculumPackageV28Schema,
  SerialEpisodeSchema,
} from './curriculum-package-schema.js'
import { CURRENT_ENGINE_MANIFEST } from './engine-version.js'

const ep1 = {
  arcId: 'arc-nba-science',
  arcTitleZh: 'NBA 季後賽科學解密',
  episodeNumber: 1 as const,
  totalEpisodes: 3 as const,
  cliffhangerZh: '為什麼頂尖射手在第四節也能保持同樣的出手弧度？下一集由你決定先解密哪一個線索！',
  nextChoices: [
    {
      id: 'arc-angle',
      labelZh: '解密投籃拋物線',
      teaserZh: '物理角度怎麼把籃框「變大」？',
      knowledgeAngleHint: 'parabola-shooting-angle',
    },
    {
      id: 'brain-recovery',
      labelZh: '解密中場大腦重置',
      teaserZh: '短暫休息怎麼影響關鍵罰球？',
      knowledgeAngleHint: 'fatigue-focus-recovery',
    },
  ],
  continuityUpdateZh: '完成了第一集的數據線索蒐集。',
}

const ep2 = {
  arcId: 'arc-nba-science',
  arcTitleZh: 'NBA 季後賽科學解密',
  episodeNumber: 2 as const,
  totalEpisodes: 3 as const,
  recapZh: '上一集我們發現球隊在第四節的命中率變化，並決定先從投籃拋物線切入。',
  cliffhangerZh: '數據還藏著最後一個關鍵變因，準備好進入最終章了嗎？',
  nextChoices: [
    {
      id: 'crowd-noise',
      labelZh: '解密主場噪音干擾',
      teaserZh: '聲音分貝真的會影響節奏嗎？',
      knowledgeAngleHint: 'acoustics-and-focus',
    },
    {
      id: 'sleep-travel',
      labelZh: '解密客場時差影響',
      teaserZh: '跨時區飛行怎麼拖慢反應速度？',
      knowledgeAngleHint: 'circadian-rhythm-sports',
    },
  ],
  continuityUpdateZh: '分析完拋物線角度對命中率的影響。',
}

const ep3 = {
  arcId: 'arc-nba-science',
  arcTitleZh: 'NBA 季後賽科學解密',
  episodeNumber: 3 as const,
  totalEpisodes: 3 as const,
  recapZh: '前兩集我們分析了第四節的數據與拋物線角度，今天來到最後一集。',
  finaleNoteZh: '恭喜你完成這 3 集的科學解密連載！你已經掌握了運動背後的物理與心理線索。',
  continuityUpdateZh: '完成客場時差與表現的最終報告。',
}

describe('Schema 2.8.0 (rel_1.13.0) — Grounded 3-Episode Serial Mini-Series', () => {
  it('points CurriculumPackageSchema to 3.0.0 and rel_3.0.0 while keeping V28 valid', () => {
    expect(CURRENT_ENGINE_MANIFEST.releaseId).toBe('rel_3.0.0')
    expect(CURRENT_ENGINE_MANIFEST.schema).toBe('3.0.0')
    expect(CURRENT_ENGINE_MANIFEST.prompt).toBe('3.1.0')
    expect(CurriculumPackageSchema).not.toBe(CurriculumPackageV28Schema)
  })

  it('accepts valid EP.01, EP.02, and EP.03 serialEpisode payloads', () => {
    expect(SerialEpisodeSchema.safeParse(ep1).success).toBe(true)
    expect(SerialEpisodeSchema.safeParse(ep2).success).toBe(true)
    expect(SerialEpisodeSchema.safeParse(ep3).success).toBe(true)
  })

  it('rejects EP.01 with recapZh or finaleNoteZh', () => {
    expect(SerialEpisodeSchema.safeParse({ ...ep1, recapZh: '不該有前情提要' }).success).toBe(false)
    expect(SerialEpisodeSchema.safeParse({ ...ep1, finaleNoteZh: '不該有完結語' }).success).toBe(false)
  })

  it('rejects EP.02 without recapZh or with wrong nextChoices length', () => {
    const { recapZh: _r, ...missingRecap } = ep2
    expect(SerialEpisodeSchema.safeParse(missingRecap).success).toBe(false)
    expect(SerialEpisodeSchema.safeParse({ ...ep2, nextChoices: [ep2.nextChoices[0]] }).success).toBe(false)
  })

  it('rejects EP.03 with nextChoices or without finaleNoteZh', () => {
    expect(SerialEpisodeSchema.safeParse({ ...ep3, nextChoices: ep1.nextChoices }).success).toBe(false)
    const { finaleNoteZh: _f, ...missingFinale } = ep3
    expect(SerialEpisodeSchema.safeParse(missingFinale).success).toBe(false)
  })

  it('rejects duplicate nextChoices IDs', () => {
    expect(
      SerialEpisodeSchema.safeParse({
        ...ep1,
        nextChoices: [ep1.nextChoices[0], { ...ep1.nextChoices[1], id: ep1.nextChoices[0]!.id }],
      }).success,
    ).toBe(false)
  })
})
