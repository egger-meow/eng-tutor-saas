import { handleInternalLink } from '../app/use-route'
import { AppShell } from '../components/layout/AppShell'
import { PublicHeader } from '../components/layout/PublicHeader'

export function PayPage() {
  return (
    <AppShell className="payment-link-page" header={<PublicHeader />}>
      <section className="payment-link-shell" aria-labelledby="payment-link-title">
        <h1 id="payment-link-title">舊付款連結已停用</h1>
        <p>請回到訂閱管理確認方案。若已付款，請先查看狀態，避免重複付款。</p>
        <a className="button" href="/billing" onClick={handleInternalLink}>查看訂閱管理</a>
      </section>
    </AppShell>
  )
}
