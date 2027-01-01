import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent, RefObject } from 'react'
import type { VocabularyItem } from '../types/student-material'
import {
  extractEnglishWordAtPoint,
  extractSelectedEnglishPhrase,
  lookupWord,
  normalizeClientLookupWord,
  playPronunciation,
  type PronunciationState,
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

  const timer = useRef<number | undefined>(undefined)
  const lastPhrase = useRef<string | null>(null)
  const requestKey = useRef('')
  const request = useRef<AbortController | null>(null)
  const sound = useRef<AbortController | null>(null)
  const [audioState, setAudioState] = useState<PronunciationState>('idle')
  const [above, setAbove] = useState(false)
  const [spokenWord, setSpokenWord] = useState('')
  const stopSpeech = speech.stop
  const stopSound = useCallback(() => {
    if (!sound.current) return
    sound.current.abort()
    sound.current = null
    stopSpeech()
    setSpokenWord('')
    setAudioState('idle')
  }, [stopSpeech])
  const cancel = useCallback(() => {
    requestIdRef.current += 1
    request.current?.abort()
    request.current = null
    window.clearTimeout(timer.current)
    stopSound()
  }, [stopSound])
  useEffect(() => cancel, [cancel])

  const close = useCallback(() => {
    cancel()
    lastPhrase.current = null
    const selection = window.getSelection()
    if (selection?.rangeCount && containerRef.current?.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      selection.removeAllRanges()
    }
    setActive(null)
  }, [cancel, containerRef])

  const triggerLookup = useCallback(async (rawQuery: string, clientY?: number) => {
    const display = normalizeClientLookupWord(rawQuery)
    if (!display) return
    const key = display.toLowerCase()

    if (request.current && requestKey.current === key) return
    cancel()
    requestKey.current = key
    if (clientY !== undefined) setAbove(clientY > window.innerHeight * .5)
    const coreMatch = vocabulary?.find((item) => item.word.trim().toLowerCase() === key)
    if (coreMatch) {
      setActive({ kind: 'core', query: display, item: coreMatch })
      return
    }

    const reqId = requestIdRef.current
    const controller = new AbortController()
    request.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 6500)
    setActive({ kind: 'dictionary', query: display, status: 'loading' })

    try {
      const entry = await lookupWord(display, auth, controller.signal)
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
    } finally {
      window.clearTimeout(timeout)
      if (request.current === controller) request.current = null
    }
  }, [auth, cancel, vocabulary])

  const openRecent = useCallback((entry: WordLookupEntry) => {
    cancel()
    setAbove(false)
    setActive({ kind: 'dictionary', query: entry.word, status: 'ready', entry })
  }, [cancel])

  const speakQuery = useCallback((word: string, audioUrl?: string | null) => {
    stopSound()
    sound.current = new AbortController()
    setSpokenWord(word)
    // Start an installed English voice in the tap gesture. On retry allow the recording.
    const localVoice = speech.voices.some(voice => voice.localService && (!speech.voiceURI || speech.voiceURI === voice.voiceURI))
    void playPronunciation({ word, audioUrl: localVoice && !speech.error ? null : audioUrl,
      speech, signal: sound.current.signal, onState: setAudioState })
  }, [speech, stopSound])
  const pronunciation: PronunciationState = spokenWord && spokenWord === speech.currentText
    ? speech.index < 0 ? 'loading' : 'playing'
    : spokenWord && speech.error ? 'error' : audioState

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
      void triggerLookup(word, event.clientY)
    }
  }, [containerRef, tapEnabled, triggerLookup])

  useEffect(() => {
    if (typeof document === 'undefined') return
    let selectingWithMouse = false

    function checkSelection() {
      const container = containerRef.current
      if (!container) return
      if (selectingWithMouse) return
      const phrase = extractSelectedEnglishPhrase(window.getSelection(), container)
      if (phrase === lastPhrase.current) return
      lastPhrase.current = phrase
      if (phrase) void triggerLookup(phrase, window.getSelection()?.getRangeAt(0).getBoundingClientRect().top)
    }

    function scheduleLookup() {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(checkSelection, 250)
    }

    function onPointerDown(event: PointerEvent) {
      if (event.pointerType === 'mouse' && containerRef.current?.contains(event.target as Node)) {
        selectingWithMouse = true
      }
    }

    function onPointerUp() {
      if (!selectingWithMouse) return
      selectingWithMouse = false
      scheduleLookup()
    }

    document.addEventListener('selectionchange', scheduleLookup)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('pointerup', onPointerUp)
    document.addEventListener('pointercancel', onPointerUp)
    return () => {
      window.clearTimeout(timer.current)
      document.removeEventListener('selectionchange', scheduleLookup)
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('pointerup', onPointerUp)
      document.removeEventListener('pointercancel', onPointerUp)
    }
  }, [containerRef, triggerLookup])

  return {
    tapEnabled,
    toggleTapEnabled,
    active,
    close,
    triggerLookup,
    recentLookups,
    openRecent,
    speakQuery,
    pronunciation,
    above,
    onPassageClick,
  }
}
