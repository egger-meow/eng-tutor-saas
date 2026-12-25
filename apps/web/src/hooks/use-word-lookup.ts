import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent, RefObject } from 'react'
import type { VocabularyItem } from '../types/student-material'
import {
  extractEnglishWordAtPoint,
  extractSelectedEnglishPhrase,
  lookupWord,
  normalizeClientLookupWord,
  playPronunciation,
  type WordLookupEntry,
} from '../lib/word-lookup'
import { useWordLookupAuth } from '../components/materials/renderer/WordLookupContext'
import type { useSpeechSynthesis } from './use-speech-synthesis'

const TAP_PREF_KEY = 'paperbond:tap-lookup'
const MAX_RECENT_LOOKUPS = 20

function readTapPreference(): boolean {
  try {
    const raw = localStorage.getItem(TAP_PREF_KEY)
    return raw !== '0'
  } catch {
    return true
  }
}

export type ActiveWordLookup =
  | {
      kind: 'dictionary'
      query: string
      status: 'loading' | 'ready' | 'not-found' | 'error'
      entry?: WordLookupEntry
      errorMessage?: string
    }
  | {
      kind: 'core'
      query: string
      item: VocabularyItem
    }

export function useWordLookup(options: {
  containerRef: RefObject<HTMLElement | null>
  vocabulary?: VocabularyItem[]
  speech: ReturnType<typeof useSpeechSynthesis>
}) {
  const { containerRef, vocabulary, speech } = options
  const auth = useWordLookupAuth()
  const [tapEnabled, setTapEnabled] = useState<boolean>(() => readTapPreference())
  const [active, setActive] = useState<ActiveWordLookup | null>(null)
  const [selectionCandidate, setSelectionCandidate] = useState<string | null>(null)
  const [recentLookups, setRecentLookups] = useState<WordLookupEntry[]>([])
  const requestIdRef = useRef(0)

  const toggleTapEnabled = useCallback(() => {
    setTapEnabled((prev) => {
      const next = !prev
      try {
        localStorage.setItem(TAP_PREF_KEY, next ? '1' : '0')
      } catch {
        // ignore storage restrictions
      }
      return next
    })
  }, [])

  const close = useCallback(() => {
    requestIdRef.current += 1
    setActive(null)
  }, [])

  const dismissSelection = useCallback(() => {
    setSelectionCandidate(null)
  }, [])

  const triggerLookup = useCallback(async (rawQuery: string) => {
    const display = normalizeClientLookupWord(rawQuery)
    if (!display) return
    const key = display.toLowerCase()
    setSelectionCandidate(null)

    const coreMatch = vocabulary?.find((item) => item.word.trim().toLowerCase() === key)
    if (coreMatch) {
      requestIdRef.current += 1
      setActive({ kind: 'core', query: display, item: coreMatch })
      return
    }

    const reqId = ++requestIdRef.current
    setActive({ kind: 'dictionary', query: display, status: 'loading' })

    try {
      const entry = await lookupWord(display, auth)
      if (reqId !== requestIdRef.current) return
      if (!entry.found) {
        setActive({ kind: 'dictionary', query: display, status: 'not-found', entry })
        return
      }
      setActive({ kind: 'dictionary', query: display, status: 'ready', entry })
      setRecentLookups((prev) => {
        const deduped = prev.filter((item) => item.headword.toLowerCase() !== entry.headword.toLowerCase() && item.word.toLowerCase() !== key)
        return [entry, ...deduped].slice(0, MAX_RECENT_LOOKUPS)
      })
    } catch {
      if (reqId !== requestIdRef.current) return
      setActive({
        kind: 'dictionary',
        query: display,
        status: 'error',
        errorMessage: '暫時無法查詢中文釋義，仍可點擊聽發音。',
      })
    }
  }, [auth, vocabulary])

  const openRecent = useCallback((entry: WordLookupEntry) => {
    requestIdRef.current += 1
    setSelectionCandidate(null)
    setActive({ kind: 'dictionary', query: entry.word, status: 'ready', entry })
  }, [])

  const speakQuery = useCallback((word: string, audioUrl?: string | null) => {
    void playPronunciation({ word, audioUrl, speech })
  }, [speech])

  const onPassageClick = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    if (!tapEnabled) return
    const target = event.target as HTMLElement | null
    if (!target || target.closest('button, a, input, textarea, select, [role="dialog"], .vocab-peek-wrap')) {
      return
    }
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed && selection.toString().trim().length > 0) {
      return
    }
    const word = extractEnglishWordAtPoint(event.clientX, event.clientY, containerRef.current)
    if (word) {
      void triggerLookup(word)
    }
  }, [containerRef, tapEnabled, triggerLookup])

  useEffect(() => {
    if (typeof document === 'undefined') return
    let timer: number | null = null

    function checkSelection() {
      const container = containerRef.current
      if (!container) return
      const phrase = extractSelectedEnglishPhrase(window.getSelection(), container)
      setSelectionCandidate(phrase)
    }

    function onSelectionChange() {
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(checkSelection, 120)
    }

    function onPointerUp() {
      window.setTimeout(checkSelection, 40)
    }

    document.addEventListener('selectionchange', onSelectionChange)
    document.addEventListener('pointerup', onPointerUp)
    return () => {
      if (timer !== null) window.clearTimeout(timer)
      document.removeEventListener('selectionchange', onSelectionChange)
      document.removeEventListener('pointerup', onPointerUp)
    }
  }, [containerRef])

  return {
    tapEnabled,
    toggleTapEnabled,
    active,
    close,
    selectionCandidate,
    dismissSelection,
    triggerLookup,
    recentLookups,
    openRecent,
    speakQuery,
    onPassageClick,
  }
}
