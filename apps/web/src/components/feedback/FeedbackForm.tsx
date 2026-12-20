import { useEffect, useState, type FormEvent } from 'react'
import { saveFeedback, type FeedbackInput, type Material } from '../../lib/materials'
import { Reveal } from '../layout/Disclosure'
import { fetchStudentSubmission, saveStudentParentFeedback } from '../../lib/student-material-api'

type FeedbackFormProps = {
  material: Material
  onSaved: () => void
  onClose?: () => void
  requireExplicitCompletion?: boolean
}

export type MissingFeedbackField = {
  key: string
  label: string
  targetId: string
}

function jumpToFeedbackField(targetId: string) {
  if (typeof document === 'undefined') return
  const container = document.getElementById(targetId)
  if (!container) return
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  container.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' })
  const focusable = container.querySelector<HTMLElement>('input:checked:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), button:not(:disabled)')
  if (focusable) {
    focusable.focus({ preventScroll: true })
    return
  }
  container.tabIndex = -1
  container.focus({ preventScroll: true })
}

export function MissingFeedbackHint({
  hintId,
  missingFields,
}: {
  hintId: string
  missingFields: MissingFeedbackField[]
}) {
  if (missingFields.length === 0) return null
  return (
    <div id={hintId} className="feedback-missing-hint" role="note">
      <span className="muted">尚缺必填欄位：</span>
      <span className="feedback-missing-actions">
        {missingFields.map((field) => (
          <button
            key={field.key}
            type="button"
            className="feedback-jump-link"
            onClick={() => jumpToFeedbackField(field.targetId)}
          >
            前往填寫「{field.label}」↑
          </button>
        ))}
      </span>
    </div>
  )
}

export function FeedbackForm({ material, onSaved, onClose, requireExplicitCompletion = false }: FeedbackFormProps) {
  const existing = material.feedback
  const hasExistingDetails = Boolean(existing?.mistakes_text || existing?.child_comments || existing?.parent_comments)
  const [input, setInput] = useState<{
    difficulty: number | null
    completion_rate: number | null
    weak_area: string | null
    mistakes_text: string
    child_comments: string
    parent_comments: string
  }>({
    difficulty: existing ? existing.difficulty : 3,
    completion_rate: existing ? existing.completion_rate : (requireExplicitCompletion ? null : 100),
    weak_area: existing?.weak_area ?? null,
    mistakes_text: existing?.mistakes_text ?? '',
    child_comments: existing?.child_comments ?? '',
    parent_comments: existing?.parent_comments ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [detailsOpen, setDetailsOpen] = useState(hasExistingDetails)
  const [submitted, setSubmitted] = useState<boolean | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [onlineCompletionHint, setOnlineCompletionHint] = useState('')
  useEffect(() => {
    let active = true
    setSubmitted(null)
    void fetchStudentSubmission(material.id).then((result) => {
      if (!active) return
      setSubmitted(Boolean(result))
      if (result && !existing) {
        const answered = result.results.filter((item) => item.status !== 'unanswered').length
        const completion_rate = result.results.length ? Math.round(answered * 4 / result.results.length) * 25 : 0
        setInput((current) => ({ ...current, completion_rate }))
        setOnlineCompletionHint(`線上已作答 ${answered}/${result.results.length} 題，先帶入最接近的選項。請依實際完成情況確認，包含未輸入線上的紙本作答。`)
      }
    })
      .catch(() => { if (active) setError('無法確認提交狀態，請重試。') })
    return () => { active = false }
  }, [material.id, attempt, existing])

  const completionFieldId = `feedback-completion-${material.id}`
  const difficultyFieldId = `feedback-difficulty-${material.id}`
  const missingHintId = `feedback-missing-${material.id}`
  const missingFields: MissingFeedbackField[] = []
  if (input.completion_rate === null) {
    missingFields.push({ key: 'completion', label: '完成度', targetId: completionFieldId })
  }
  if (input.difficulty === null) {
    missingFields.push({ key: 'difficulty', label: '整體難度', targetId: difficultyFieldId })
  }
  const canSubmit = !busy && submitted !== null && missingFields.length === 0

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit || input.completion_rate === null || input.difficulty === null) return
    const payload: FeedbackInput = {
      difficulty: input.difficulty,
      completion_rate: input.completion_rate,
      weak_area: input.weak_area,
      mistakes_text: input.mistakes_text,
      child_comments: input.child_comments,
      parent_comments: input.parent_comments,
    }
    setBusy(true)
    setError('')
    try {
      if (submitted) {
        await saveStudentParentFeedback(material.id, { difficulty: payload.difficulty, completionRate: payload.completion_rate,
          weakArea: payload.weak_area, comments: payload.parent_comments, mistakesText: payload.mistakes_text, childComments: payload.child_comments })
        onSaved()
        return
      }
      const result = await saveFeedback(material.child_id, material.id, payload)
      if (result.reason === 'SUBSCRIPTION_REQUIRED') {
        setNotice('回饋已儲存。第二份起需要有效訂閱；訂閱後可再次送出申請，已完成的教材與回饋會保留。')
        return
      }
      if (result.reason === 'NOT_STARTED') {
        setNotice('已儲存學習觀察。這份教材尚未開始作答，系統不會自動安排下一份。')
        return
      }
      if (result.reason === 'MONTHLY_LIMIT') {
        setNotice(`回饋已儲存。本服務月已使用 ${result.used ?? 4}/${result.limit ?? 4} 份，下一個服務月可再次申請。`)
        return
      }
      onSaved()
    } catch (caught) {
      console.error('Weekly feedback save failed', caught)
      setError('目前無法儲存回饋，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="feedback-form" onSubmit={submit}>
      <div className="feedback-intro field-wide">
        <h3>記下這週的學習感受</h3>
        <p className="muted">點選幾個選項就能儲存，其他細節有需要再補充。</p>
        {submitted && <p className="muted">觀察可隨時補充，供後續教材規劃參考；已進入製作的教材不會因此重新製作。儲存回饋不會另行申請教材。</p>}
      </div>
      {notice.includes('需要有效訂閱') && <a className="button" href={`/billing?childId=${material.child_id}`}>前往選擇訂閱方案</a>}

      <fieldset className="feedback-fields field-wide" disabled={busy || submitted === null}>
        <FeedbackChoice
          id={completionFieldId}
          legend="這週完成多少？"
          name={`completion-${material.id}`}
          value={input.completion_rate}
          options={[[0, '還沒開始'], [25, '剛開始'], [50, '做了一部分'], [75, '大部分完成'], [100, '全部完成']]}
          onChange={(completion_rate) => setInput({ ...input, completion_rate })}
        />
        {onlineCompletionHint && <p className="muted field-wide">{onlineCompletionHint}</p>}
        <FeedbackChoice
          id={difficultyFieldId}
          legend="整體難度如何？"
          name={`difficulty-${material.id}`}
          value={input.difficulty}
          options={[[1, '太簡單'], [3, '剛剛好'], [5, '太難']]}
          onChange={(difficulty) => setInput({ ...input, difficulty })}
        />
        <fieldset className="feedback-question field-wide">
          <legend>最需要加強哪裡？</legend>
          <div className="choice-group">
            {[
              ['', '沒有特別'], ['vocabulary', '單字'], ['grammar', '文法'],
              ['reading', '閱讀'], ['writing', '寫作'], ['mixed', '不只一項'],
            ].map(([value, label]) => (
              <label className="choice-chip" key={value}>
                <input
                  type="radio"
                  name={`weak-area-${material.id}`}
                  value={value}
                  checked={(input.weak_area ?? '') === value}
                  onChange={() => setInput({ ...input, weak_area: value || null })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="feedback-details-toggle field-wide">
          <button
            className="feedback-detail-trigger"
            type="button"
            aria-label={detailsOpen ? '－ 收起選填細節' : '＋ 有錯題或其他觀察想補充'}
            aria-expanded={detailsOpen}
            aria-controls={`feedback-details-${material.id}`}
            onClick={() => setDetailsOpen((open) => !open)}
          >
            <span>錯題與其他觀察</span><span aria-hidden="true">{detailsOpen ? '收起 ⌃' : '展開 ⌄'}</span>
          </button>

        </div>

        <div className="field-wide"><Reveal open={detailsOpen} id={`feedback-details-${material.id}`}>
          <div className="feedback-details">
            <label>哪裡容易錯、哪些內容還不熟？
              <span>例如：do / does 常分不清，或第 3 題看不懂。</span>
              <textarea maxLength={4000} placeholder="有觀察到再填就好" value={input.mistakes_text} onChange={(event) => setInput({ ...input, mistakes_text: event.target.value })} />
            </label>
            <label>孩子怎麼說？
              <span>例如：這篇很好看、文章太簡單、文法看不懂。</span>
              <textarea maxLength={2000} placeholder="可以記下孩子的原話" value={input.child_comments} onChange={(event) => setInput({ ...input, child_comments: event.target.value })} />
            </label>
            <label>還有什麼學習觀察想補充？
              <span>例如：學校開始教現在進行式，或最近迷上新的動漫。</span>
              <textarea maxLength={2000} placeholder="學校進度、考試、興趣變化或其他觀察" value={input.parent_comments} onChange={(event) => setInput({ ...input, parent_comments: event.target.value })} />
            </label>
          </div>
        </Reveal></div>

      </fieldset>
      <div className="feedback-submit field-wide">
        <div className="feedback-submit-row">
          <button
            className="button"
            type="submit"
            aria-busy={busy}
            aria-describedby={missingFields.length > 0 ? missingHintId : undefined}
            disabled={!canSubmit}
          >
            {busy ? '儲存中…' : submitted || input.completion_rate === 0 ? '儲存回饋' : '送出回饋並申請下一份'}
          </button>
          <MissingFeedbackHint hintId={missingHintId} missingFields={missingFields} />
        </div>
        {onClose ? <button type="button" className="button button-quiet" disabled={busy} onClick={onClose}>稍後再填</button> : submitted ? <a className="text-link" href={`/materials/${material.id}`}>返回教材查看結果／申請下一份</a> : null}
        {!submitted && submitted !== null && <p className="muted">紙本回饋完成一些內容後送出，就會申請下一份。每位孩子每個服務月最多 4 份。</p>}
        {submitted === null && error && <button className="button button-secondary" type="button" onClick={() => { setError(''); setAttempt((n) => n + 1) }}>重試提交狀態</button>}
      </div>
      {error && <p className="field-wide notice notice-error" role="alert">{error}</p>}
      {notice && <p className="field-wide notice" role="status">{notice}</p>}
    </form>
  )
}

type FeedbackChoiceProps = {
  id?: string
  legend: string
  name: string
  value: number | null
  options: Array<[number, string]>
  onChange: (value: number) => void
}

export function FeedbackChoice({ id, legend, name, value, options, onChange }: FeedbackChoiceProps) {
  return (
    <fieldset id={id} className="feedback-question field-wide">
      <legend>{legend}</legend>
      <div className="choice-group">
        {options.map(([optionValue, label]) => (
          <label className="choice-chip" key={optionValue}>
            <input type="radio" name={name} value={optionValue} checked={value === optionValue} onChange={() => onChange(optionValue)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
