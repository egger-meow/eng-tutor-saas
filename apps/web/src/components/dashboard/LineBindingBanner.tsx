import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useResetOnPageReturn } from '../../hooks/use-reset-on-page-return'
import { lineOaConfig } from '../../lib/config'
import { fetchParentLineBinding, startLineAuth, unbindParentLine, type ParentLineBinding } from '../../lib/social-auth'
import { getSupabaseClient } from '../../lib/supabase'

function isSyntheticLineEmail(email: string | null | undefined): boolean {
  return /@line\.paperbond\.internal$/i.test((email ?? '').trim())
}

export function LineBindingBanner({
  parentId,
  userEmail,
}: {
  parentId: string
  userEmail?: string | null
}) {
  const [binding, setBinding] = useState<ParentLineBinding | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [showEmailForm, setShowEmailForm] = useState(false)
  const [emailInput, setEmailInput] = useState('')
  const [emailBusy, setEmailBusy] = useState(false)
  const [bannerNotice, setBannerNotice] = useState<{ kind: 'success' | 'warning' | 'error'; text: string } | null>(null)

  const resetBusy = useCallback(() => setBusy(false), [])
  useResetOnPageReturn(resetBusy)

  useEffect(() => {
    let active = true

    const params = new URLSearchParams(window.location.search)
    const bindResult = params.get('line_bind')
    if (bindResult === 'ok') {
      setBannerNotice({ kind: 'success', text: '✅ LINE 官方帳號已綁定完成！每週教材完成後會自動推播通知。' })
    } else if (bindResult === 'ok_not_friend') {
      setBannerNotice({ kind: 'warning', text: '已連結 LINE 帳號，但尚未加入官方帳號好友，暫時無法收到推播通知。請點下方按鈕重新連接並勾選加入好友。' })
    } else if (bindResult === 'conflict') {
      setBannerNotice({ kind: 'error', text: '此 LINE 帳號已綁定到另一個 PaperBond 帳號，無法重複綁定。' })
    } else if (bindResult === 'conflict_parent') {
      setBannerNotice({ kind: 'error', text: '此帳號已綁定另一個 LINE 帳號，請先解除原綁定後再重新連接。' })
    } else if (bindResult === 'child_conflict') {
      setBannerNotice({ kind: 'error', text: '這個 LINE 帳號目前已綁定為「孩子書桌帳號」，無法重複綁定成家長帳號。' })
    } else if (bindResult === 'error') {
      setBannerNotice({ kind: 'error', text: 'LINE 綁定過程發生錯誤，請稍後再試一次。' })
    }

    if (bindResult) {
      params.delete('line_bind')
      const nextSearch = params.toString()
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
      window.history.replaceState({}, '', cleanUrl)
    }

    void fetchParentLineBinding(parentId).then((row) => {
      if (!active) return
      setBinding(row)
      setLoading(false)
    })

    return () => {
      active = false
    }
  }, [parentId])

  async function handleBind() {
    if (busy) return
    setBusy(true)
    setBannerNotice(null)
    try {
      await startLineAuth({ flow: 'bind', returnPath: '/dashboard' })
    } catch (error) {
      console.error('LINE bind failed:', error)
      setBusy(false)
      setBannerNotice({ kind: 'error', text: '目前無法啟動 LINE 綁定，請稍後再試。' })
    }
  }

  async function handleUnbind() {
    if (busy) return
    if (!window.confirm('確定要解除 LINE 帳號綁定嗎？解除後將不再收到 LINE 每週教材通知。')) return
    setBusy(true)
    setBannerNotice(null)
    try {
      await unbindParentLine(parentId)
      setBinding(null)
      setBannerNotice({ kind: 'success', text: '已解除 LINE 綁定，隨時可重新連接。' })
    } catch (error) {
      console.error('LINE unbind failed:', error)
      setBannerNotice({ kind: 'error', text: '目前無法解除 LINE 綁定，請稍後再試。' })
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (emailBusy) return
    const nextEmail = emailInput.trim().toLowerCase()
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail) || isSyntheticLineEmail(nextEmail)) {
      setBannerNotice({ kind: 'error', text: '請輸入有效的收件 Email 地址。' })
      return
    }
    setEmailBusy(true)
    setBannerNotice(null)
    try {
      const { error } = await getSupabaseClient().auth.updateUser({ email: nextEmail })
      if (error) throw error
      setShowEmailForm(false)
      setEmailInput('')
      setBannerNotice({
        kind: 'success',
        text: `已寄送驗證信到 ${nextEmail}，請點擊信中連結完成收件 Email 設定。`,
      })
    } catch (error) {
      console.error('Update email failed:', error)
      setBannerNotice({ kind: 'error', text: '目前無法更新收件 Email，請稍後再試或改用其他信箱。' })
    } finally {
      setEmailBusy(false)
    }
  }

  if (loading) return null

  const isConnectedAndFriend = Boolean(binding && binding.is_friend && !binding.unfollowed_at)
  const isUnreachableBlackHole = isSyntheticLineEmail(userEmail) && !isConnectedAndFriend

  return (
    <section
      className={`line-binding-banner ${bannerNotice ? 'has-notice' : ''} ${isConnectedAndFriend ? 'is-connected' : ''} ${isUnreachableBlackHole ? 'is-unreachable' : ''}`}
      aria-label="LINE 通知設定"
    >
      <div className="line-binding-banner__content">
        <div className="line-binding-banner__title-row">
          <span
            className={`line-binding-dot ${isConnectedAndFriend ? 'is-active' : isUnreachableBlackHole ? 'is-danger' : ''}`}
            aria-hidden="true"
          />
          <strong>
            {isUnreachableBlackHole
              ? '目前無法通知你教材完成'
              : isConnectedAndFriend
                ? `LINE 通知已連接${binding?.line_display_name ? `（${binding.line_display_name}）` : ''}`
                : binding
                  ? '尚未加入紙屬英文 LINE 官方帳號好友'
                  : '綁定 LINE，每週教材做好立即通知'}
          </strong>
        </div>
        <p className="line-binding-banner__desc">
          {isUnreachableBlackHole
            ? '帳號尚未設定可寄送的 Email，也還沒加入 LINE 官方帳號好友。請擇一完成，才不會錯過教材通知。'
            : isConnectedAndFriend
              ? '孩子每週教材完成後，我們會第一時間透過 @931kxayl 推播給您。'
              : binding
                ? '目前帳號已連結 LINE，但尚未加好友或已封鎖，暫時無法收到每週推播。'
                : '不用再翻信箱！連接 @931kxayl 官方帳號，教材完成一鍵開啟。'}
        </p>
      </div>
      <div className="line-binding-banner__actions">
        <a
          className="line-binding-oa-link"
          href={lineOaConfig.addFriendUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          開啟官方 LINE
        </a>
        {isConnectedAndFriend ? (
          <button
            type="button"
            className="line-binding-unbind-btn"
            disabled={busy}
            onClick={() => void handleUnbind()}
          >
            {busy ? '處理中…' : '解除綁定'}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="line-binding-connect-btn"
              disabled={busy}
              onClick={() => void handleBind()}
            >
              {busy ? '前往 LINE…' : isUnreachableBlackHole ? '加入 LINE 好友' : binding ? '重新連接並加好友' : '一鍵綁定 LINE'}
            </button>
            {isUnreachableBlackHole && (
              <button
                type="button"
                className="line-binding-email-btn"
                onClick={() => setShowEmailForm((prev) => !prev)}
              >
                補設定收件 Email
              </button>
            )}
          </>
        )}
      </div>
      {isUnreachableBlackHole && showEmailForm && (
        <form className="line-binding-email-form" onSubmit={(event) => void handleSaveEmail(event)}>
          <input
            type="email"
            className="line-binding-email-input"
            placeholder="輸入常用 Email（例如 parent@gmail.com）"
            value={emailInput}
            onChange={(event) => setEmailInput(event.target.value)}
            required
          />
          <button type="submit" className="line-binding-email-submit" disabled={emailBusy}>
            {emailBusy ? '寄送驗證信…' : '寄送驗證信'}
          </button>
        </form>
      )}
      {bannerNotice && (
        <p className={`line-binding-notice line-binding-notice--${bannerNotice.kind}`} role="status">
          {bannerNotice.text}
        </p>
      )}
    </section>
  )
}
