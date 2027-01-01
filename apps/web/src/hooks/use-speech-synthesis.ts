import { stopActiveWordAudio } from '../lib/word-lookup'
import { useCallback, useEffect, useRef, useState } from 'react'

let generation = 0
type Playback = { text: string; index: number } | null
const listeners = new Set<(state: Playback) => void>()
function publish(state: Playback) { listeners.forEach(listener => listener(state)) }
const settings = new Set<() => void>()
function preference(key: string) {
  try { return localStorage.getItem('paperbond:' + key) ?? '' } catch { return '' }
}
let voiceURI = preference('voice')
let rate = [0.75, 0.9, 1].find(n => String(n) === preference('rate')) ?? 0.9

export function speechChunks(text: string): string[] {
  const words = text.trim().split(/\s+/)
  const chunks: string[] = []
  let chunk = ''
  for (const word of words) {
    if (chunk && chunk.length + 1 + word.length > 220) { chunks.push(chunk); chunk = '' }
    chunk += (chunk ? ' ' : '') + word
    if (/[.!?][”’"')]*$/.test(word)) { chunks.push(chunk); chunk = '' }
  }
  if (chunk) chunks.push(chunk)
  return chunks.filter(Boolean)
}

export function useSpeechSynthesis() {
  const [isSupported, setIsSupported] = useState(false)
  const [playback, setPlayback] = useState<Playback>(null)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [, refresh] = useState(0)
  const [error, setError] = useState('')
  const ownedGeneration = useRef<number | null>(null)
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  useEffect(() => {
    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') return
    setIsSupported(true)
    const load = () => setVoices(window.speechSynthesis.getVoices().filter((voice) => /^en\b/i.test(voice.lang)))
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    const sync = () => refresh(n => n + 1)
    settings.add(sync)
    const update = (state: Playback) => { setPlayback(state); setError('') }
    listeners.add(update)
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load)
      listeners.delete(update)
      settings.delete(sync)
      if (ownedGeneration.current === generation) {
        generation++
        window.speechSynthesis.cancel()
        publish(null)
      }
    }
  }, [])
  const stop = useCallback(() => {
    generation++
    stopActiveWordAudio()
    window.speechSynthesis?.cancel()
    publish(null)
  }, [])
  const speak = useCallback((text: string, chunks = speechChunks(text)) => {
    if (!isSupported || !text.trim()) return
    stopActiveWordAudio()
    const token = ++generation
    ownedGeneration.current = token
    window.speechSynthesis.cancel()
    publish({ text, index: -1 })
    setError('')

    function next(index: number) {
      if (token !== generation) return
      if (index >= chunks.length) { utteranceRef.current = null; publish(null); return }
      try {
        const utterance = new SpeechSynthesisUtterance(chunks[index])
        utteranceRef.current = utterance
        utterance.lang = 'en-US'
        utterance.rate = rate
        utterance.voice = voices.find((voice) => voice.voiceURI === voiceURI) ?? null
        const watchdog = setTimeout(() => {
          if (token !== generation || utteranceRef.current !== utterance) return
          stop()
          setError('裝置語音未啟動，請再按一次發音或選擇其他語音。')
        }, 4000)
        utterance.onstart = () => {
          clearTimeout(watchdog)
          if (token === generation && utteranceRef.current === utterance) publish({ text, index })
        }
        utterance.onend = () => {
          clearTimeout(watchdog)
          if (utteranceRef.current === utterance) next(index + 1)
        }
        utterance.onerror = () => {
          clearTimeout(watchdog)
          if (token !== generation || utteranceRef.current !== utterance) return
          utteranceRef.current = null
          publish(null)
          setError('裝置語音無法播放，請重試或選擇其他語音。')
        }
        window.speechSynthesis.speak(utterance)
      } catch {
        utteranceRef.current = null
        publish(null)
        setError('裝置語音無法播放，請稍後重試。')
      }
    }
    next(0)
  }, [isSupported, voices, stop])
  function change(key: 'rate' | 'voice', value: string) {
    stop()
    if (key === 'rate') rate = Number(value)
    else voiceURI = value
    try { localStorage.setItem('paperbond:' + key, value) } catch { /* session only */ }
    settings.forEach(sync => sync())
  }
  return { isSupported, isSpeaking: !!playback, currentText: playback?.text ?? null,
    index: playback?.index ?? -1, speak, stop, voices, rate,
    voiceURI: voices.some(v => v.voiceURI === voiceURI) ? voiceURI : '',
    setRate: (value: string) => change('rate', value),
    setVoiceURI: (value: string) => change('voice', value), error }
}
