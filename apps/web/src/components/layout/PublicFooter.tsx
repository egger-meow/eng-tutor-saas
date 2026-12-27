import { useContext } from 'react'
import { ParentSession } from './ParentSession'
import { handleInternalLink } from '../../app/use-route'
import { legalConfig } from '../../lib/config'

export function PublicFooter() {
  const signedIn = useContext(ParentSession)
  return (
    <footer className="site-footer" aria-label="頁尾資訊與法規聲明">
      <div className="footer-inner">
        <div className="footer-brand-section">
          <div className="footer-brand">
            <strong>紙屬英文</strong>
            <p>每週一份，只屬於你孩子的英文教材。</p>
          </div>
          <p className="footer-philosophy">線上讀與答，紙筆也保留。</p>
        </div>

        <nav className="footer-nav" aria-label="產品導覽與法律條款連結">
          <div className="footer-nav-column">
            <span className="footer-nav-title">產品與介紹</span>
            <ul>
              <li><a href="/sample" onClick={handleInternalLink}>試讀與作答範例</a></li>
              {signedIn ? <>
                <li><a href="/dashboard" onClick={handleInternalLink}>學習總覽</a></li>
                <li><a href="/parent-guide-feedback" onClick={handleInternalLink}>使用指南與回饋</a></li>
                <li><a href="/billing" onClick={handleInternalLink}>訂閱方案</a></li>
              </> : <>
              <li><a href="/#personalization" onClick={handleInternalLink}>如何調整</a></li>
              <li><a href="/#method" onClick={handleInternalLink}>學習方法與 AI 指引</a></li>
              <li><a href="/#pricing" onClick={handleInternalLink}>方案費用與容量</a></li>
              <li><a href="/#faq" onClick={handleInternalLink}>常見問題</a></li>
              </>}
            </ul>
          </div>

          <div className="footer-nav-column">
            <span className="footer-nav-title">法規與條款</span>
            <ul>
              <li>
                <a
                  href="/terms"
                  onClick={handleInternalLink}
                >
                  服務條款與定型化契約
                </a>
              </li>
              <li>
                <a
                  href="/privacy"
                  onClick={handleInternalLink}
                >
                  隱私權政策與個資告知
                </a>
              </li>
              <li>
                <a href="/refund" onClick={handleInternalLink}>
                  退款政策 / Refund Policy
                </a>
              </li>
            </ul>
          </div>
        </nav>
      </div>

      <div className="footer-bottom-row">
        <div className="footer-operator-info">
          <span>營運團隊：{legalConfig.companyName}</span>
          <span className="footer-divider" aria-hidden="true">｜</span>
          <span>客服信箱：<a href={`mailto:${legalConfig.contactEmail}`}>{legalConfig.contactEmail}</a></span>
          <span className="footer-divider" aria-hidden="true">｜</span>
          <span>通訊地址：{legalConfig.companyAddress}</span>
        </div>
        <p className="copyright-line">
          © 2026 紙屬英文. All rights reserved.
        </p>
      </div>
    </footer>
  )
}
