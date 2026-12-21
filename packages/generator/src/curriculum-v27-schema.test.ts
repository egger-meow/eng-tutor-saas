import { describe, expect, it } from 'vitest'
import {
  ChildToParentQuizSchema,
  CurriculumPackageSchema,
  CurriculumPackageV26Schema,
  CurriculumPackageV27Schema,
  upgradeV23ToV24,
  upgradeV24ToV25,
} from './curriculum-package-schema.js'
import { CURRENT_ENGINE_MANIFEST } from './engine-version.js'
import { validPackage } from './fixtures/canonical-package-fixture.js'
import { makeGroundedCurriculumPackage } from './fixtures/grounded-curriculum-packages.js'
import { upgradeV20ToV21 } from './upgrade-v20-to-v21.js'
import { upgradeV21ToV22 } from './upgrade-v21-to-v22.js'
import { validateCurriculumPackage } from './validate-curriculum-package.js'

function makeV26Base() {
  const prev = upgradeV24ToV25(
    upgradeV23ToV24(
      makeGroundedCurriculumPackage(upgradeV21ToV22(upgradeV20ToV21(validPackage())), 'technology'),
    ),
  )
  return {
    ...prev,
    metadata: { ...prev.metadata, schemaVersion: '2.6.0' as const },
    studentLesson: {
      ...prev.studentLesson,
      opening: {
        goalsZh: prev.studentLesson.opening.goalsZh,
        howToUseZh: prev.studentLesson.opening.howToUseZh,
        activity: { type: 'direct-reading' as const },
      },
      instruction: [
        {
          id: 'instruction-1',
          titleZh: '重點整理',
          blocks: [{ type: 'prose' as const, textZh: '閱讀文章並留意句型變化。' }],
        },
      ],
    },
  }
}

describe('Schema 2.7.0 (rel_1.10.0) compatibility and family-connection fields', () => {
  it('keeps CurriculumPackageV27Schema valid while current manifest points to rel_1.13.0 / 2.8.0 / 2.16.0', () => {
    expect(CURRENT_ENGINE_MANIFEST.releaseId).toBe('rel_1.13.0')
    expect(CURRENT_ENGINE_MANIFEST.schema).toBe('2.8.0')
    expect(CURRENT_ENGINE_MANIFEST.prompt).toBe('2.16.0')
    expect(CurriculumPackageSchema).not.toBe(CurriculumPackageV27Schema)
  })

  it('accepts valid 2.7.0 package with optional parentConversationStarterZh and childToParentQuiz', () => {
    const v26 = makeV26Base()
    const v27 = {
      ...v26,
      metadata: { ...v26.metadata, schemaVersion: '2.7.0' as const },
      parentConversationStarterZh: '今天文章提到團隊怎麼測試新點子，你覺得哪一步最重要？',
      studentLesson: {
        ...v26.studentLesson,
        childToParentQuiz: {
          questionZh: '團隊每次修改時，一次改幾項比較容易看出效果？',
          optionsZh: ['一次改一項', '一次全改', '不記錄結果'],
          correctIndex: 0,
          funFactZh: '一次只調整一個條件，才能確定真正有效的改變是哪一項。',
        },
      },
    }
    expect(CurriculumPackageV27Schema.safeParse(v27).success).toBe(true)
    expect(validateCurriculumPackage(v27).success).toBe(true)
  })

  it('rejects childToParentQuiz when correctIndex is out of bounds', () => {
    expect(
      ChildToParentQuizSchema.safeParse({
        questionZh: '測試問題',
        optionsZh: ['選項一', '選項二'],
        correctIndex: 2,
        funFactZh: '說明文字',
      }).success,
    ).toBe(false)
  })

  it('preserves 2.6.0 validation while rejecting mislabeled 2.6.0 under V27 schema', () => {
    const v26 = makeV26Base()
    expect(CurriculumPackageV26Schema.safeParse(v26).success).toBe(true)
    expect(CurriculumPackageV27Schema.safeParse(v26).success).toBe(false)
  })
})
