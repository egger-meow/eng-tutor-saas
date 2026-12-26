import { handleInternalLink } from '../app/use-route'
import { AppShell } from '../components/layout/AppShell'
import { PublicFooter } from '../components/layout/PublicFooter'
import { PublicHeader } from '../components/layout/PublicHeader'
import { FadeInUp } from '../components/motion/FadeInUp'
import { PageTransition } from '../components/motion/PageTransition'
import { legalConfig } from '../lib/config'

export function RefundPage() {
  return (
    <AppShell className="legal-page" header={<PublicHeader />}>
      <PageTransition>
        <div className="legal-container">
          <FadeInUp className="legal-header">
            <p className="eyebrow">退款與取消說明</p>
            <h1>退款政策 / Refund Policy</h1>
            <p className="legal-meta">本政策為《服務條款與定型化契約》退款與取消規則之摘要</p>
          </FadeInUp>

          <article className="legal-content">
            <section>
              <div className="legal-callout legal-callout-important">
                <h3>期滿自動停止，不自動續約</h3>
                <p>家長可隨時來信申請提前終止，停止後續扣款。可保留已付款期間至期滿，或申請即時終止與退費。既有合約依原約定辦理，依法可獲更有利退費者從其規定。</p>
              </div>
            </section>

            <section>
              <p>若提前續購後申請立即終止，新方案尚未開始的預付服務可全額退費，原方案權益不受影響。</p>
              <h2>月繳方案</h2>
              <p>定期定額只在約定期數內扣款。即時終止時，按當期實付金額乘以剩餘服務日數占當期總日數的比例退費。未開始的期數不另收費。</p>
            </section>

            <section>
              <h2>年繳方案提前終止</h2>
              <p>即時終止時，按年繳實付金額乘以剩餘服務日數占全年服務總日數的比例退費。</p>
            </section>

            <section>
              <h2>專屬數位內容交付</h2>
              <p>本服務每週教材會依個別孩子的學習進度與回饋動態產製，並以會員後台下載方式提供專屬數位內容。此類非以有形媒介提供之客製數位內容，經家長確認下單並開始提供後，其解約與退訂依服務條款及適用法令辦理。</p>
              <p>若因本團隊伺服器或系統重大障礙，導致連續超過 48 小時無法下載當週教材，本團隊將主動延長受影響孩子之服務授權天數或補發教材。</p>
            </section>

            <section>
              <h2>如何申請取消、退款或支援</h2>
              <ol>
                <li>查看付款狀態請登入會員後台，前往「訂閱管理」。</li>
                <li>申請提前終止、退款，或反映教材交付障礙與交易爭議：請寄信至客服信箱 <a href={`mailto:${legalConfig.contactEmail}`}>{legalConfig.contactEmail}</a>，並提供帳戶 Email、孩子檔案名稱及訂閱／交易資訊，以便核對處理。</li>
              </ol>
            </section>

            <section>
              <h2>與服務條款的關係</h2>
              <p>本頁是退款與取消規則的便捷摘要，不取代完整契約。其他適用條件請參閱《<a href="/terms" onClick={handleInternalLink}>服務條款與定型化契約</a>》；如本摘要與完整契約有疑義，以完整契約及適用法令為準。</p>
            </section>
          </article>
        </div>
      </PageTransition>
      <PublicFooter />
    </AppShell>
  )
}
