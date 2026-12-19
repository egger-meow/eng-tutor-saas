import { useEffect, useState } from 'react'
import { fetchParentLineBinding, startLineAuth, unbindParentLine, type ParentLineBinding } from '../../lib/social-auth'

export function LineBindingBanner({ parentId }: { parentId: string }) {
  const [binding, setBinding] = useState<ParentLineBinding | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [bannerNotice, setBannerNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let active = true

    const params = new URLSearchParams(window.location.search)
    const bindResult = params.get('line_bind')
    if (bindResult === 'ok') {
      setBannerNotice({ kind: 'success', text: '✅ LINE 官方帳號已綁定完成！每週教材完成後會自動推播通知。' })
    } else if (bindResult === 'conflict') {
      setBannerNotice({ kind: 'error', text: '此 LINE 帳號已綁定到另一個 PaperBond 帳號，無法重複綁定。' })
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

  if (loading) return null

  const isConnectedAndFriend = Boolean(binding && binding.is_friend && !binding.unfollowed_at)

  return (
    <section className={`line-binding-banner ${isConnectedAndFriend ? 'is-connected' : ''}`} aria-label="LINE 通知設定">
      <div className="line-binding-banner__content">
        <div className="line-binding-banner__title-row">
          <span className={`line-binding-dot ${isConnectedAndFriend ? 'is-active' : ''}`} aria-hidden="true" />
          <strong>
            {isConnectedAndFriend
              ? `LINE 通知已連接${binding?.line_display_name ? `（${binding.line_display_name}）` : ''}`
              : binding
                ? '尚未加入紙屬英文 LINE 官方帳號好友'
                : '綁定 LINE，每週教材做好立即通知'}
          </strong>
        </div>
        <p className="line-binding-banner__desc">
          {isConnectedAndFriend
            ? '孩子每週教材完成後，我們會第一時間透過 @931kxayl 推播給您。'
            : binding
              ? '目前帳號已連結 LINE，但尚未加好友或已封鎖，暫時無法收到每週推播。'
              : '不用再翻信箱！連接 @931kxayl 官方帳號，教材完成一鍵開啟。'}
        </p>
      </div>
      <div className="line-binding-banner__actions">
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
          <button
            type="button"
            className="line-binding-connect-btn"
            disabled={busy}
            onClick={() => void handleBind()}
          >
            {busy ? '前往 LINE…' : binding ? '重新連接並加好友' : '一鍵綁定 LINE'}
          </button>
        )}
      </div>
      {bannerNotice && (
        <p className={`line-binding-notice line-binding-notice--${bannerNotice.kind}`} role="status">
          {bannerNotice.text}
        </p>
      )}
    </section>
  )
}
