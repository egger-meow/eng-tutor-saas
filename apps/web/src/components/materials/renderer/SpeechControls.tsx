import type { useSpeechSynthesis } from '../../../hooks/use-speech-synthesis'

export function SpeechControls({ speech }: { speech: ReturnType<typeof useSpeechSynthesis> }) {
  return <div className="speech-controls">
    {!speech.isSupported ? <p className="muted">此瀏覽器不支援裝置朗讀，可繼續閱讀與作答。</p> : <>
      {speech.voices?.length ? <label>裝置英文語音 <select value={speech.voiceURI} onChange={(event) => speech.setVoiceURI(event.target.value)}>
        <option value="">裝置預設</option>
        {speech.voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}
      </select></label> : <p className="muted">使用裝置預設英文語音。</p>}
      <label>語速<select value={speech.rate} onChange={e => speech.setRate(e.target.value)}>
        {[0.75, 0.9, 1].map(n => <option key={n} value={n}>{n}×</option>)}
      </select></label>
      <button className="button button-secondary speech-stop" type="button" disabled={!speech.isSpeaking} onClick={speech.stop}>停止朗讀</button>
      {speech.error && <p role="alert">{speech.error}</p>}
    </>}
  </div>
}

export function Listen({ speech, text, chunks, label, preview = false }: {
  speech: ReturnType<typeof useSpeechSynthesis>
  text: string
  chunks?: string[]
  label: string
  preview?: boolean
}) {
  if (!speech.isSupported || !text.trim()) return null
  const active = speech.currentText === text
  const playing = active && speech.index >= 0
  return <button type="button" className={(preview ? 'preview-audio' : 'tts-button') + (active ? ' speaking' : '')}
    aria-label={active ? '停止' + label.replace('聆聽 ', ' ') : label} aria-pressed={active}
    onClick={() => active ? speech.stop() : speech.speak(text, chunks)}>
    <svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {playing ? [5,12,18,10,5].map((size,i) => <path className="voice-bar" key={i} style={{ animationDelay: i * -137 + 'ms' }} d={`M${4+i*4} ${12-size/2}v${size}`} />)
        : <path d="M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 6q6 6 0 12" />}
    </svg>
    {preview && (active ? '停止' : '朗讀')}
  </button>
}
