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

const abilityBenefits = [
  ['願意開始讀', '從籃球、遊戲或海洋等喜歡的主題出發，孩子比較容易讀完第一段。'],
  ['練得到能力', '單字、文法、閱讀理解與推論，長期對齊國中英文與會考。'],
  ['家長不用備課', '交卷後附上解答與中文解析，陪孩子回原文找線索就能討論。'],
] as const

const evolutionPillars = [
  ['01', '第一份，先找起點', '依年級與程度，參考興趣與時間，從已審核的教材挑選合適版本。'],
  ['02', '交卷後，回頭看線索', '主課選答、難度感受與家長補充，都會用來安排接下來的練習。'],
  ['03', '下一份，換個情境再練', '申請下一份時會參考學校進度與紀錄。這次在遊戲裡學方位，下次換到球場試試。'],
] as const

export function LandingPage({ enrollment: propEnrollment }: { enrollment?: EnrollmentState | null } = {}) {
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null)
  const { state: enrollment, error: enrollmentError } = useEnrollmentState(propEnrollment)
  const cta = getEnrollmentCta(enrollment, enrollmentError)
  const capacityOpen = Boolean(enrollment && !cta.isWaitlist)
  const entryHref = cta.isWaitlist ? cta.href : '/#onboarding'

  useEffect(() => {
    trackLandingView()

    // Shared links can arrive before the session check mounts these sections.
    // Login, onboarding and the study desk manage their own focus and scroll.
    const id = window.location.hash.slice(1)
    if (!['edition', 'samples', 'reviewer', 'assessment', 'personalization', 'pricing', 'faq', 'founder'].includes(id)) return
    const frame = requestAnimationFrame(() => {
      if (window.location.hash === '#' + id) document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'instant' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return
    const sectionIds = ['samples', 'assessment', 'onboarding', 'personalization', 'usage-modes', 'pricing']
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null)

    const observer = new IntersectionObserver(
      () => {
        const center = window.innerHeight * 0.45
        const current = elements.find((el) => {
          const rect = el.getBoundingClientRect()
          return rect.top <= center && rect.bottom > center
        })
        if (current) setActiveSectionId(current.id)
      },
      { rootMargin: '-40% 0px -40% 0px', threshold: 0 },
    )
    for (const el of elements) observer.observe(el)
    return () => {
      observer.disconnect()
    }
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
              <dt>孩子</dt>
              <dd>線上讀短文、做練習，也能列印。</dd>
              <dt>家長</dt>
              <dd>填年級和程度，交卷後陪孩子看解析。</dd>
              <dt>下一份</dt>
              <dd>依作答和學校進度調整。<a href="#edition">看教材範例</a></dd>
            </dl>
            <div className="hero-actions">
              <a className="button hero-cta" href={entryHref} onClick={event => { trackFreeTrialClick('hero'); handleInternalLink(event) }}>
                {cta.label}
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 12h17m-7-7 7 7-7 7" /></svg>
              </a>
              <a className="button button-secondary hero-checkup" href="/checkup" onClick={event => { trackSampleClick('hero_checkup_cta'); handleInternalLink(event) }}>
                先做 3 分鐘弱點體檢
              </a>
            </div>
            <p className="hero-trial-note" role="status">
              {enrollmentError ? '暫時無法確認名額，仍可登入或先做免費體檢。'
                : !enrollment ? '正在確認目前名額與方案…'
                : cta.isWaitlist ? '新生目前採候補登記，候補期間不收費。'
                : '免綁卡、不自動扣款。第二份起需有效訂閱。'}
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
          <div className="edition-intro">
            <p className="overline">公開合成範例</p>
            <h2 id="edition-title">換個孩子，<br />文章和練習怎麼變？</h2>
          </div>
          <HeroLivePreviewCard />
        </section>

        <nav className="landing-section-nav" aria-label="首頁快速導覽">
          <a href="#samples" aria-current={activeSectionId === 'samples' ? 'location' : undefined}>試做一題</a>
          <a href="#assessment" aria-current={activeSectionId === 'assessment' ? 'location' : undefined}>程度診斷</a>
          <a href={entryHref} onClick={handleInternalLink} aria-current={activeSectionId === 'onboarding' ? 'location' : undefined}>{cta.isWaitlist ? '登記候補' : '免費開始'}</a>
          <a href="#personalization" aria-current={activeSectionId === 'personalization' ? 'location' : undefined}>學習記憶</a>
          <a href="#usage-modes" aria-current={activeSectionId === 'usage-modes' ? 'location' : undefined}>書桌與 LINE</a>
          <a href="#pricing" aria-current={activeSectionId === 'pricing' ? 'location' : undefined}>訂閱方案</a>
        </nav>

        <section className="public-section deliverables-section early-sample-section" id="samples">
          <div className="section-heading early-sample-intro">
            <p className="overline">試做一題</p>
            <h2>讀一則公告，<br />找出入場條件。</h2>
          </div>
          <InlineSampleChallenge cta={cta} />

          <section className="reviewer-preview" id="reviewer" aria-labelledby="reviewer-title">
            <div className="reviewer-copy">
              <p className="overline">作答分析</p>
              <h2 id="reviewer-title">選錯了，<br />回哪一句找線索？</h2>
            </div>
            <figure className="reviewer-example">
              <figcaption>AI 作答分析示意 · 合成範例</figcaption>
              <blockquote lang="en">The game was set for Friday, <mark>but</mark> we moved it to <mark>Sunday</mark> because of rain.</blockquote>
              <p>比賽改到哪一天？</p>
              <div className="reviewer-answers"><span>孩子選了 <b>Friday</b></span><span>正確答案 <b>Sunday</b></span></div>
              <dl>
                <dt>給孩子</dt>
                <dd>Friday 是原來的日期。再讀一次 but 後面，比賽改到哪一天？</dd>
                <dt>給家長</dt>
                <dd>孩子可能讀到第一個日期就停了。可以問「如果星期五去，會看到比賽嗎？」再請他指出改期的線索。</dd>
                <dt>下次練習</dt>
                <dd>換成火車改點公告，請孩子劃掉原本的時間，圈出新的發車時間。</dd>
              </dl>
            </figure>
            <div className="reviewer-notes">
              <p>線上交卷後，AI 會比對選答與正解，引用原文給孩子提示。已完成的分析也能幫忙安排複習。</p>
              <p>主課每次最多分析 3 題已判錯的客觀題，不影響計分。</p>
            </div>
          </section>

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

        <section className="public-section onboarding-login-section" aria-labelledby="onboarding-section-title">
          <div className="section-heading">
            <p className="overline">家長專區</p>
            <h2 id="onboarding-section-title">{cta.isWaitlist ? <>新生候補，<br />舊生照常登入。</> : <>孩子的第一份讀本，<br />從這裡開始。</>}</h2>
            {cta.isWaitlist && <a className="button" href={cta.href}>{cta.label}</a>}
            {capacityOpen && (
              <ol className="login-expectations">
                <li>填寫一位孩子的學習狀況，包括程度、興趣和每週能練多久</li>
                <li>選擇 LINE、Google 或 Email 登入</li>
                <li>教材準備好後，分享書桌連結給孩子作答</li>
              </ol>
            )}
            {!cta.isWaitlist && (
              <p className="onboarding-trial-note">第一週免費體驗，喜歡再訂閱，免綁卡、不自動扣款。第一份教材不用在七天內做完。</p>
            )}
          </div>
          <AuthPanel isPublicLanding waitlist={cta.isWaitlist} />
        </section>

        <section className="outcome-strip" aria-label="孩子與家長得到的價值">
          {abilityBenefits.map(([title, description], index) => (
            <article key={title}><span>0{index + 1}</span><h2>{title}</h2><p>{description}</p></article>
          ))}
        </section>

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
