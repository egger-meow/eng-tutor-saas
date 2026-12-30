import { FamilyWalkthrough } from '../components/public/FamilyWalkthrough'
import { LandingFaq } from '../components/public/LandingFaq'
import { StudyDeskFlow } from '../components/public/StudyDeskFlow'
import { founderContent } from '../content/site'
import { useEffect, useState } from 'react'
import { AuthPanel } from '../components/auth/AuthPanel'
import { AppShell } from '../components/layout/AppShell'
import { PublicFooter } from '../components/layout/PublicFooter'
import { PublicHeader } from '../components/layout/PublicHeader'
import { FounderSummary } from '../components/public/FounderSummary'
import { PricingSection } from '../components/public/PricingSection'
import { CoreBrainsSection } from '../components/public/CoreBrainsSection'
import { handleInternalLink } from '../app/use-route'
import { PageTransition } from '../components/motion/PageTransition'
import { AnimatedDetails } from '../components/motion/AnimatedDetails'
import { PersonalizationStory } from '../components/public/PersonalizationStory'
import { AssessmentSellingSection } from '../components/public/AssessmentSellingSection'
import { HeroLivePreviewCard } from '../components/public/HeroLivePreviewCard'
import { InlineSampleChallenge } from '../components/public/InlineSampleChallenge'
import { getEnrollmentCta, useEnrollmentState, type EnrollmentState } from '../lib/enrollment'
import { trackLandingView, trackSampleClick, trackFreeTrialClick } from '../lib/analytics'
import '../landing-evolution.css'
import '../styles/landing-details.css'
import '../styles/landing.css'

const highlights = [
  ['#edition', '客製化教材', '按程度選讀本，從喜歡的題材練英文。', 'M16 9Q10 5 3 7v18q7-2 13 2 6-4 13-2V7q-7-2-13 2v18M7 12l5 1m-5 4 5 1m8-5 5-1'],
  ['#samples', '交卷即時回饋', '回到原題看正解，找出漏讀的那句話。', 'M23 14v13H5V5h14M10 12l4 4L27 3M10 22h8'],
  ['#reviewer', 'AI 錯題分析', 'Reviewer 比對選答與原文，給孩子提示。', 'M22 13a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-2 7 8 8M9 11h8m-8 4h5'],
  ['#assessment', '能力檢測', '從單字、文法、閱讀找出優先練習項目。', 'M5 27V15h5v12m4 0V5h5v22m4 0V10h5v17M3 27h27'],
  ['#personalization', '長期學習紀錄', '記住學過的字、練過的句型和反覆出錯的地方。', 'M6 6h21v22H6zM11 3v6m11-6v6M6 13h21M11 20l3 3 7-7'],
  ['#walkthrough', '下一份跟著調整', '配合學校進度，換個情境再練容易錯的題目。', 'M5 14a11 11 0 0 1 20-5l2 4m0-7v7h-7M27 18a11 11 0 0 1-20 5l-2-4m0 7v-7h7'],
] as const

const perspectives = [
  ['給孩子', 'Friday 是原訂日期。再看一次 but 後面，比賽改到哪一天？'],
  ['給家長', '孩子可能只讀到第一個日期。問問他「星期五去，看得到比賽嗎？」請他指出改期的線索。'],
  ['下次練習', '換成社團改期通知，劃掉原訂日期，圈出新的集合時間。'],
] as const

function ReviewerExample() {
  const [index, setIndex] = useState(0)
  return (
    <figure className="reviewer-example">
      <figcaption>AI 作答分析示意 · 合成範例</figcaption>
      <blockquote lang="en">The game was set for Friday, <mark>but</mark> we moved it to <mark>Sunday</mark> because of rain.</blockquote>
      <p>比賽改到哪一天？</p>
      <div className="reviewer-answers"><span>孩子選了 <b>Friday</b></span><span>正確答案 <b>Sunday</b></span></div>
      <div className="reviewer-switch" role="group" aria-label="切換分析示例">
        {perspectives.map(([label], i) => (
          <button key={label} type="button" aria-pressed={index === i} onClick={() => setIndex(i)}>{label}</button>
        ))}
      </div>
      <p className="reviewer-advice" aria-live="polite"><span key={index}>{perspectives[index][1]}</span></p>
    </figure>
  )
}

const evolutionPillars = [
  ['01', '第一份，先找起點', '依年級與程度，參考興趣與時間，從已審核的教材挑選合適版本。'],
  ['02', '交卷後，回頭看線索', '主課選答、難度感受與家長補充，都會用來安排接下來的練習。'],
  ['03', '下一份，換個情境再練', '申請下一份時會參考學校進度與紀錄。這次在遊戲裡學方位，下次換到球場試試。'],
] as const

export function LandingPage({ enrollment: propEnrollment }: { enrollment?: EnrollmentState | null } = {}) {
  const { state: enrollment, error: enrollmentError } = useEnrollmentState(propEnrollment)
  const cta = getEnrollmentCta(enrollment, enrollmentError)
  const entryLabel = enrollment && !cta.isWaitlist ? '填孩子資料，免費開始' : cta.label
  const entryHref = cta.isWaitlist ? cta.href : '/#onboarding'

  useEffect(() => {
    trackLandingView()

    // Shared links can arrive before the session check mounts these sections.
    // Login, onboarding and the study desk manage their own focus and scroll.
    const id = window.location.hash.slice(1)
    if (!['walkthrough', 'highlights', 'edition', 'samples', 'reviewer', 'assessment', 'personalization', 'pricing', 'faq', 'founder'].includes(id)) return
    const frame = requestAnimationFrame(() => {
      if (window.location.hash === '#' + id) document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'instant' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return
    // Content stays visible even in browsers without scroll-driven CSS animations.
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        const interactive = target.matches('#edition, #reviewer, .onboarding-login-section')
        if (interactive) target.toggleAttribute('data-in-view', isIntersecting)
        if (!isIntersecting) continue
        target.setAttribute('data-arrived', '')
        if (!interactive) observer.unobserve(target)
      }
    }, { rootMargin: '0px 0px -6% 0px' })
    document.querySelectorAll('.landing-page :is(#edition, #reviewer, .onboarding-login-section, .landing-section-nav, .reviewer-example, .family-tour, .section-heading, .assessment-demo-card, .study-flow-steps, .pricing-heading)').forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  return (
    <AppShell className="landing-page" header={<PublicHeader enrollment={enrollment} enrollmentError={enrollmentError} />}>
      <PageTransition>
        <section className="landing-hero coast-cover" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="hero-kicker">小六升國一至國三・個人化英文讀本</p>
            <h1 className="hero-title" id="hero-title">
              <span>每週一份，</span><span><em>只屬</em>於你孩子的</span><span>英文教材。</span>
            </h1>
            <dl className="hero-guide">
              <dt>選材</dt>
              <dd>配合程度與興趣，線上讀寫或列印。</dd>
              <dt>交卷</dt>
              <dd>立即看解析，AI 再從錯題找出線索。</dd>
              <dt>下一份</dt>
              <dd>依作答和學校進度調整。<a href="#walkthrough">看流程</a></dd>
            </dl>
            <div className="hero-actions">
              <a className="button hero-cta" href={entryHref} onClick={event => { trackFreeTrialClick('hero'); handleInternalLink(event) }}>
                {entryLabel}
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 12h17m-7-7 7 7-7 7" /></svg>
              </a>
              <a className="button button-secondary hero-tour" href="#edition">比較三份教材 ↓</a>
            </div>
            <p className="hero-trial-note" role="status">
              {enrollmentError ? '暫時無法確認名額，仍可登入或先做免費體檢。'
                : !enrollment ? '正在確認目前名額與方案…'
                : cta.isWaitlist ? '新生目前採候補登記，候補期間不收費。'
                : '第一份完整教材免費，免綁卡。第二份起需有效訂閱。'}
            </p>
            <a className="hero-founder" href={founderContent.tutoringWebsite} target="_blank" rel="noreferrer">
              <img src={founderContent.portraitPath} alt="" width="46" height="46" />
              <span><strong>JJmow 老師</strong> 國中英文家教<span className="hero-founder-edu"><span>陽明交大數據所</span>・<span>會考英文 A++</span></span></span>
              <span aria-hidden="true">↗</span>
            </a>
          </div>
        </section>
        <section className="edition-sampler" id="edition" aria-labelledby="edition-title">
          <svg className="edition-flight" aria-hidden="true" viewBox="0 0 320 100" fill="none">
            <path className="flight-trace" d="M14 19 C74 20 218 101 214 49 C209 6 122 90 281 62" pathLength="1" />
            <g className="flight-plane">
              <path fill="#d06b37" d="M-20 -14 26 0 -9 3Z" />
              <path fill="#87442d" d="M-9 3 26 0 -8 13Z" />
              <path fill="#ffb45c" d="M-4 4 26 0 -8 13Z" />
              <path fill="#f08942" d="M-4 4 26 0 9 17Z" />
            </g>
          </svg>
          <HeroLivePreviewCard>
            <a className="button edition-cta" href={entryHref} onClick={event => { trackFreeTrialClick('edition'); handleInternalLink(event) }}>{entryLabel} →</a>
          </HeroLivePreviewCard>
        </section>

        <nav id="highlights" className="landing-section-nav" aria-label="紙屬英文的六個特色">
          {highlights.map(([href, title, detail, path]) => (
            <a key={title} href={href}>
              <svg aria-hidden="true" width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="20" cy="12" r="10" fill="#ffe2aa" stroke="none" />
                <path d={path} />
              </svg>
              <span><strong>{title}</strong>{detail}</span>
            </a>
          ))}
        </nav>

        <section className="reviewer-preview" id="reviewer" aria-labelledby="reviewer-title">
          <div className="reviewer-copy">
            <p className="overline">Reviewer · AI 錯題分析</p>
            <h2 id="reviewer-title">選錯了，<br />回哪一句找線索？</h2>
          </div>
          <ReviewerExample />
          <div className="reviewer-notes">
            <p>交卷即看解析。Reviewer 再比對選答與正解，引用原文給提示。已完成的分析也能幫忙安排複習。</p>
            <p>主課每次最多分析 3 題已判錯的客觀題，不影響計分。</p>
          </div>
        </section>

        <section className="public-section onboarding-login-section" aria-labelledby="onboarding-section-title">
          <FamilyWalkthrough cta={cta} />
          <AuthPanel isPublicLanding waitlist={cta.isWaitlist} />
        </section>

        <section className="public-section deliverables-section early-sample-section" id="samples">
          <div className="section-heading early-sample-intro">
            <p className="overline">試做一題</p>
            <h2>讀一則公告，<br />找出入場條件。</h2>
          </div>
          <InlineSampleChallenge cta={cta} />

          <div className="document-pair">
            <article className="sample-context-card">
              <p className="overline">線上試讀</p>
              <h3>Two Places, One Question</h3>
              <p>讀一篇屋頂花園短文，直接練習找證據與文法。範例附參考答案；想體驗 <a href="#reviewer">AI 作答分析</a>，可從孩子的第一份免費教材開始。</p>
              <a className="button" href="/sample" onClick={() => trackSampleClick('interactive_demo')}>試讀與作答範例</a>
            </article>
            <article className="sample-context-card">
              <p className="overline">紙本列印</p>
              <h3>同一份教材，印成 A4</h3>
              <p>下載空白 A4 學生 PDF，圈字、畫線、手寫作答。系統無法分析紙上的錯題；想兼顧紙筆與分析，可先寫在紙上再上網交卷。</p>
              <a className="button button-secondary" href="/samples/demo-student.pdf" target="_blank" rel="noreferrer" onClick={() => trackSampleClick('demo_student_pdf')}>檢視學生教材 PDF</a>
            </article>
          </div>
        </section>

        <AssessmentSellingSection />

        <section className="public-section week-story" id="personalization">
          <div className="section-heading">
            <p className="overline">學習記憶</p>
            <h2>這次沒看懂的方位，<br />下次放進遊戲裡練。</h2>
          </div>
          <PersonalizationStory />
          <p className="personalization-footnote">
            第一份依年級與程度配對起點；第二份起，再依學校進度、作答紀錄與回饋，調整下一份的單字、文法與閱讀練習。
          </p>
          <div className="inline-objection">
            <p className="overline">真實題材</p>
            <h3>喜歡打電動，也能讀懂聲音的方向。</h3>
            <p>讀這篇的同時，孩子也順道認識雙耳如何靠時間差辨別聲音方位。科技與運動等題材，也會在適合時納入近期發展。</p>
          </div>
        </section>

        <StudyDeskFlow />

        <AnimatedDetails id="method" summary="孩子怎麼讀文章、複習錯題、用 AI 練習？">
          <div className="landing-details-body">
            <section className="philosophy-section philosophy-card">
              <div className="philosophy-copy">
                <p className="overline">線上閱讀</p>
                <h2>先讀懂大意，再回頭看生字。</h2>
              </div>
              <div className="philosophy-detail">
                <p>選字查意思、聽裝置朗讀，草稿隨時自動保存。今天讀一段、試幾題，下次就能接著寫。</p>
              </div>
            </section>

            <section className="ai-section">
              <div className="ai-heading">
                <p className="overline">自主學習</p>
                <h2>先自己讀、自己答。<br className="heading-break" />卡住了，再請 AI 提示。</h2>
              </div>

              <ol className="learning-sequence" aria-label="紙屬英文五步驟自主學習法">
                <li><span>01</span><strong>先完整讀過文章</strong></li>
                <li><span>02</span><strong>記下不懂的字句</strong></li>
                <li><span>03</span><strong>自己完成作答</strong></li>
                <li><span>04</span><strong>對答案、找出錯因</strong></li>
                <li><span>05</span><strong>需要時請 AI 解釋，再做一題</strong></li>
              </ol>

              <p className="ai-sequence-note">
                先試著說出支持答案的那一句。需要更多練習時，再請 AI 換個情境出題；孩子不用另開 AI 帳號。
              </p>

              <div className="why-not-gpt" id="chatgpt-difference">
                <div className="why-not-gpt-header">
                  <p className="overline">常見疑問</p>
                  <h3>那直接用 ChatGPT 不就好了？</h3>
                </div>
                <div className="comparison-compact">
                  <div className="comparison-col">
                    <div className="comparison-badge">通用對話 AI</div>
                    <h4>直接使用 ChatGPT</h4>
                    <p>解釋英文與出題很方便，但家長仍需要維護孩子的程度、學校進度、歷次作答與教材安排，並自行確認難度與答案。</p>
                  </div>
                  <div className="comparison-col highlighted">
                    <div className="comparison-badge accent">專屬教材系統</div>
                    <h4>紙屬英文</h4>
                    <p>保留學習紀錄，把閱讀、單字、文法與複習排成一份教材。交卷後可回原題看解析，申請下一份時延續練習。</p>
                  </div>
                </div>
              </div>

              <div className="parent-role">
                <p className="overline">家長角色</p>
                <h2>交卷後一起看結果，不用自己當英文老師。</h2>
                <p>把書桌連結交給孩子，想補充段考範圍或興趣再填即可。準備好再申請下一份。</p>
              </div>
            </section>
          </div>
        </AnimatedDetails>

        <AnimatedDetails summary="第一份怎麼選？後面的教材怎麼出題？">
          <div className="landing-details-body">
            <section className="system-evolution-section" id="system-evolution">
              <div className="system-evolution-heading">
                <p className="overline">教材設計</p>
                <h2>從選第一篇文章，到安排下一次練習。</h2>
              </div>
              <div className="evolution-grid">
                {evolutionPillars.map(([step, title, description]) => (
                  <article className="evolution-card" key={step}><span className="evolution-step">{step}</span><h3>{title}</h3><p>{description}</p></article>
                ))}
              </div>
            </section>
            <CoreBrainsSection />
          </div>
        </AnimatedDetails>

        <FounderSummary />
        <PricingSection enrollment={enrollment} enrollmentError={enrollmentError} />

        <LandingFaq />

        <AnimatedDetails className="improvement-note" summary="Beta 期間我們還在改善什麼？">
          <div className="landing-details-body">
            <div className="improvement-note-inner">
              <p className="overline">透明說明</p>
              <h2>我們還在把它做得更好</h2>
              <div className="improvement-note-copy">
                <p>我們持續調整文章形式、題型與錯題提示。AI 推測的錯因可能和孩子的想法不同，建議先聽他說說選答案的理由。</p>
              </div>
              <p className="improvement-note-commitment">
                <strong>不會因為你填了孩子資料就自動訂閱或扣款。第一份免費，之後由你決定是否繼續。</strong>
              </p>
            </div>
          </div>
        </AnimatedDetails>

        <PublicFooter />
      </PageTransition>
    </AppShell>
  )
}
