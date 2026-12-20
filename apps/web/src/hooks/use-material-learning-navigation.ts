import { useCallback, useEffect, useRef, useState } from 'react'
import {
  fetchMaterialNavigation,
  saveMaterialNavigation,
  type MaterialNavigationPosition,
} from '../lib/material-learning-navigation'
import type { StudyDataSource } from '../lib/study-data-source'

export interface UseMaterialLearningNavigationProps {
  materialId: string
  enabled?: boolean
  dataSource?: Pick<StudyDataSource, 'getNavigation' | 'saveNavigation'>
}

export function useMaterialLearningNavigation({
  materialId,
  enabled = true,
  dataSource,
}: UseMaterialLearningNavigationProps) {
  const dataSourceRef = useRef(dataSource)
  dataSourceRef.current = dataSource
  const [position, setPosition] = useState<MaterialNavigationPosition | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [hasConflict, setHasConflict] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const versionRef = useRef<number>(0)

  // Clear and load when materialId changes
  useEffect(() => {
    versionRef.current = 0
    setPosition(null)
    setHasConflict(false)
    setSaveError(false)

    if (!enabled || !materialId) {
      setIsLoading(false)
      return
    }

    let active = true
    setIsLoading(true)

    const getNav = dataSourceRef.current?.getNavigation ?? fetchMaterialNavigation
    void getNav(materialId)
      .then((saved) => {
        if (!active) return
        if (saved) {
          setPosition(saved)
          versionRef.current = saved.version
        }
      })
      .catch(() => {
        // Non-fatal: navigation fetch failures should never block reading
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [materialId, enabled])

  const recordPosition = useCallback(
    async (chapterId: string, questionId: string | null = null) => {
      if (!enabled || !materialId) return
      try {
        setSaveError(false)
        const saveNav = dataSourceRef.current?.saveNavigation ?? saveMaterialNavigation
        const res = await saveNav(
          materialId,
          chapterId,
          questionId,
          versionRef.current
        )
        const saved = ('saved' in res && res.saved) || ('success' in res && res.success)
        if (res.conflict) {
          setHasConflict(true)
          versionRef.current = res.version
          setPosition({
            chapter_id: res.chapter_id ?? chapterId,
            question_id: res.question_id ?? questionId,
            version: res.version,
            updated_at: 'updated_at' in res ? res.updated_at : new Date().toISOString(),
          })
        } else if (saved) {
          setHasConflict(false)
          versionRef.current = res.version
          setPosition({
            chapter_id: res.chapter_id ?? chapterId,
            question_id: res.question_id ?? questionId,
            version: res.version,
            updated_at: 'updated_at' in res ? res.updated_at : new Date().toISOString(),
          })
        }
      } catch {
        // Position save failures do not block reading or answer drafts
        setSaveError(true)
      }
    },
    [materialId, enabled]
  )

  const dismissResumePrompt = useCallback(() => {
    setPosition(null)
  }, [])

  return {
    savedPosition: position,
    isLoading,
    hasConflict,
    saveError,
    recordPosition,
    dismissResumePrompt,
  }
}
