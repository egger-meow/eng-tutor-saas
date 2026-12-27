import { monthlySchedule, annualPrice, annualSavingsPercent } from '../lib/billing-plans'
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
import { DisclosureItem } from '../components/motion/Disclosure'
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
  ['願意開始讀', '先用孩子有興趣、也有內容的題材降低抗拒，再把注意力帶進真正的英文閱讀。'],
  ['練得到能力', '單字、文法、閱讀理解與推理，都以國中英文與會考能力為長期方向。'],
  ['家長不用備課', '每週直接拿到學生教材與家長解答，不必自己找文章、出題或判斷難度。'],
] as const

const evolutionPillars = [
  ['01', '孩子越用，教材越懂他', '起點程度、選用的程度診斷、學校進度、學過的內容與每週真實作答回饋會持續累積，系統以最新學習表現為優先依據往前推進。'],
  ['02', '教材系統自己也會持續升級', '題型、課程對齊、錯誤診斷與教材設計能力會持續改善，後續教材直接承接這些改善。'],
  ['03', 'AI 進步，教材也跟著進步', '我們持續把更適合教育的模型與方法接進系統；家長不用研究模型版本。'],
] as const

export const faqItems = [
  ['一定要列印嗎？', '不用。網頁是主要閱讀與作答介面，支援文字輸入與裝置朗讀；空白學生 PDF 保留給喜歡紙筆的家庭。寫句子目前是文字輸入，並非手寫筆跡。'],
  ['答案什麼時候出現？', '新教材在線上交卷後開放解答。使用紙本時，家長可在網頁教材底部選「記錄紙本完成」並確認。可以部分完成，未答不算錯；開放題尚未評分。提交後作答鎖定，家長回饋選填，申請下一份是獨立動作，每服務月最多 4 份。'],
  ['這適合幾年級的孩子？', '目前主要為國小高年級到國中生設計，長期方向是國中英文與會考所需能力，不是高中英文產品。難度不按年級死切，而會依實際程度、作答表現與回饋調整。'],
  ['第一週怎麼判斷孩子程度？', '會先參考年級、課本版本與家長設定的起點程度。登入後，家長亦可自由選擇讓孩子做一段程度診斷（題數會依作答情況調整），讓系統直接掌握單字、文法與閱讀的具體能力輪廓；即使不進行診斷，第一週也會依年級基準出題，並在收到每週作答回饋後迅速微調難度。'],
  ['程度診斷一定要做嗎？', '不用，完全是選用的。如果不做診斷，系統會先依據年級與家長填寫的起點程度生成每週教材，並隨每週實際作答回饋逐步調整。若孩子願意做，自適應程度診斷（題數會依作答情況調整）能讓系統在第一時間掌握更具體的能力輪廓。'],
  ['多久可以重新做程度診斷？', '完成診斷後需間隔 90 天才能再次進行。這項設計是為了避免孩子產生頻繁測驗的壓力，同時給孩子足夠的時間透過每週教材與練習累積真實進步。在 90 天冷卻期間，系統會持續依據每週的作答回饋自動微調教材，不需要依賴頻繁重測。'],
  ['多久可以拿到第一份教材？', '名額開放時，完成孩子資料後，第一份專屬教材會自動排入製作。完成後就能線上作答或下載列印。若目前額滿，會先進入候補且不收費，有名額時再通知你。若孩子已線上交卷，首次付款成功後會自動申請第二份。家長回饋可以選填，每服務月最多 4 份。'],
  ['一定要讓孩子自己學嗎？', '不用。孩子可以直接用家長的手機或電腦在網頁作答，也能隨時下載學生教材印成紙本；如果孩子有自己的手機或平板，家長也可以在後台開啟「孩子專屬書桌」免註冊連結給他自己寫，看得到進度、看不到家長解答本。'],
  ['教材之後也會持續變好嗎？', '會。除了孩子自己的學習記憶會持續累積，紙屬英文也會持續改善教材架構、題型、課程對齊與使用的 AI 能力。這些系統升級會直接反映在之後產生的教材，不需要家長另外設定。'],
  ['可以直接把紙本教材寄到家嗎？', '目前教材可線上閱讀與作答，也提供空白學生 PDF 下載列印。我們目前專注在每週教材內容的個人化調整，暫不提供實體郵寄服務。'],
  ['一定要讓孩子使用 AI 嗎？', '不用。AI 使用是選擇性的；核心仍是孩子先閱讀、作答、對答案與找錯因。只有需要更多解釋或類題時才使用外部 AI 工具。'],
  ['目前需要付費嗎？', '第一份完整專屬教材免費，免綁卡、不自動扣款。申請第二份起需要有效訂閱。月繳為固定期數，' + monthlySchedule + '。年繳一次付清 ' + annualPrice + '，比月繳 12 個月約省 ' + annualSavingsPercent + '%。兩種方案期滿皆不自動續約。'],
  ['目前有名額限制嗎？', '為維持每份教材品質，系統保留內部容量上限；額滿後會先開放登記候補、不收費，已加入的孩子不受影響。'],
] as const

export function LandingPage({ enrollment: propEnrollment }: { enrollment?: EnrollmentState | null } = {}) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null)
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null)
  const { state: enrollment, error: enrollmentError } = useEnrollmentState(propEnrollment)
  const cta = getEnrollmentCta(enrollment, enrollmentError)
  const capacityOpen = Boolean(enrollment && !cta.isWaitlist)
  const entryHref = cta.isWaitlist ? cta.href : '/#onboarding'

  useEffect(() => {
    trackLandingView()
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return
    // Keep the mobile contact pill off examples, the teacher introduction and plan details while they pass behind it.
    const examples = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.toggleAttribute('data-example-visible', entry.isIntersecting)
    })
    document.querySelectorAll('.hero-live-preview, .early-sample-section, .personalization-story-track, #founder, #pricing')
      .forEach(section => examples.observe(section))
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
      examples.disconnect()
      observer.disconnect()
    }
  }, [])

  return (
    <AppShell className="landing-page" header={<PublicHeader enrollment={enrollment} enrollmentError={enrollmentError} />}>
      <PageTransition>
        <section className="landing-hero coast-cover" aria-labelledby="hero-title">
          <div className="hero-copy">
            <a className="cover-index" href="#edition">PAPERBOND <i>Weekly</i> <span>翻開試讀 ↓</span></a>
            <p className="hero-kicker">國小高年級至國中 <span /> 個人化英文讀本</p>
            <h1 className="hero-title" id="hero-title">
              <span>每週一份，</span><span><em>只屬</em>於你孩子的</span><span>英文教材。</span>
            </h1>
            <p className="hero-intro"><span>從孩子喜歡的故事開始讀。</span><span>再依學校進度和孩子的錯題，</span><span>調整下一份的單字、文法與閱讀練習。</span></p>
            <div className="hero-actions">
              <a className="button hero-cta" href={entryHref} onClick={event => { trackFreeTrialClick('hero'); handleInternalLink(event) }}>
                {cta.label}
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 12h17m-7-7 7 7-7 7" /></svg>
              </a>
              <a className="button button-secondary hero-checkup" href="/checkup" onClick={event => { trackSampleClick('hero_checkup_cta'); handleInternalLink(event) }}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="13.5" r="8.3" /><path d="M9 2h6m-3 0v3m0 9 4-5m2-2 2-2" /></svg>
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
              <span><strong>JJmow 老師</strong> 國中英文家教<span className="hero-founder-edu">陽明交大數據所碩士班・會考英文 A++・學測頂標・多益金色證書</span></span>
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
            <p className="overline">讀本選集　/　公開合成範例</p>
            <h2 id="edition-title">同一堂英文課，<br />三個不同的故事。</h2>
            <p>選一個孩子喜歡的主題，聽一段英文。切換到家長視角，看看這一段在練什麼。</p>
          </div>
          <HeroLivePreviewCard />
        </section>

        <nav className="landing-section-nav" aria-label="首頁快速導覽">
          <a href="#samples" aria-current={activeSectionId === 'samples' ? 'location' : undefined}>試做一題</a>
          <a href="#assessment" aria-current={activeSectionId === 'assessment' ? 'location' : undefined}>程度診斷（選填）</a>
          <a href={entryHref} onClick={handleInternalLink} aria-current={activeSectionId === 'onboarding' ? 'location' : undefined}>{cta.isWaitlist ? '登記候補' : '免費開始'}</a>
          <a href="#personalization" aria-current={activeSectionId === 'personalization' ? 'location' : undefined}>學習記憶</a>
          <a href="#usage-modes" aria-current={activeSectionId === 'usage-modes' ? 'location' : undefined}>使用方法</a>
          <a href="#pricing" aria-current={activeSectionId === 'pricing' ? 'location' : undefined}>訂閱方案</a>
        </nav>

        <section className="public-section deliverables-section early-sample-section" id="samples">
          <div className="section-heading early-sample-intro">
            <p className="overline">公開合成範例　 /　 免登入</p>
            <h2>讀一則公告，<br />找出入場條件。</h2>
            <p>選完就能看解題線索。下方還有完整範例，可以線上作答或列印練習。</p>
          </div>
          <InlineSampleChallenge cta={cta} />

          <div className="document-pair">
            <article className="sample-context-card">
              <p className="overline">Try the learning loop</p>
              <h3>Two Places, One Question</h3>
              <p>用屋頂花園的合成故事練習找證據、推論與 do / does。這份固定範例不是為你的孩子生成的個人化教材。</p>
              <a className="button" href="/sample" onClick={() => trackSampleClick('interactive_demo')}>試讀與作答範例</a>
            </article>
            <article className="sample-context-card">
              <p className="overline">Print when you prefer</p>
              <h3>同一份內容，A4 學生教材</h3>
              <p>喜歡紙筆時下載列印，圈字、寫句子與做筆記。列印不會帶入這次試用的填答或參考答案。</p>
              <a className="button button-secondary" href="/samples/demo-student.pdf" target="_blank" rel="noreferrer" onClick={() => trackSampleClick('demo_student_pdf')}>檢視學生教材 PDF</a>
            </article>
          </div>
        </section>

        <AssessmentSellingSection />

        <section className="public-section onboarding-login-section" aria-labelledby="onboarding-section-title">
          <div className="section-heading">
            <p className="overline">家長專區</p>
            <h2 id="onboarding-section-title">{cta.isWaitlist ? '新生候補，舊生照常登入。' : '孩子的第一份讀本，從這裡開始。'}</h2>
            {cta.isWaitlist
              ? <a className="button" href={cta.href}>{cta.label}</a>
              : <p>第一週免費體驗，喜歡再訂閱，免綁卡、不自動扣款。</p>}
            {capacityOpen && (
              <ol className="login-expectations">
                <li>填寫一位孩子的學習狀況</li>
                <li>選擇 LINE、Google 或 Email 登入</li>
                <li>第一週完成後，登入即可閱讀、作答或下載。</li>
              </ol>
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
            <p className="overline">這週的狀況，會改變下週</p>
            <h2>個人化不是換個故事主題。<br />是孩子下一步練什麼，真的會變。</h2>
            <p>已提交的客觀題表現與開放題作答會成為下一份設計的依據；未答不當成答錯，家長也可選填觀察。</p>
          </div>
          <PersonalizationStory />
          <div className="inline-objection">
            <p className="overline">不只是換一個有趣主題</p>
            <h3>興趣是入口，孩子也真的會讀到新東西。</h3>
            <p>文章本身會帶進適合程度的真實知識與可查證內容。遇到科技、AI、運動等快速變動的題材，也會在適合時納入近期發展；英文能力仍是主線。</p>
          </div>
        </section>

        <StudyDeskFlow />

        <AnimatedDetails id="method" summary="孩子怎麼讀文章、複習錯題、用 AI 練習？">
          <div className="landing-details-body">
            <section className="philosophy-section philosophy-card">
              <div className="philosophy-copy">
                <p className="overline">線上閱讀與作答</p>
                <h2>先讀懂大意，再回頭看生字。</h2>
              </div>
              <div className="philosophy-detail">
                <p>網頁提供閱讀、作答草稿與裝置朗讀；喜歡紙筆時可下載學生教材，畫線、圈單字、留下思考痕跡。AI 在幕後協助教材設計，孩子仍要自己讀、自己答。</p>
              </div>
            </section>

            <section className="ai-section">
              <div className="ai-heading">
                <p className="overline">AI 是教材背後的機制，不是替孩子作答的人</p>
                <h2>先自己讀、自己答；<br className="heading-break" />真的不懂，再請 AI 解釋為什麼。</h2>
                <p>每週學習仍從孩子的閱讀與作答開始。AI 可以在卡住時當解釋與延伸練習工具，但不是完成作業的捷徑。</p>
              </div>

              <ol className="learning-sequence" aria-label="紙屬英文五步驟自主學習法">
                <li><span>01</span><strong>先完整讀過文章</strong></li>
                <li><span>02</span><strong>記下不懂的字句</strong></li>
                <li><span>03</span><strong>自己完成作答</strong></li>
                <li><span>04</span><strong>對答案、找出錯因</strong></li>
                <li><span>05</span><strong>需要時請 AI 解釋，再做一題</strong></li>
              </ol>

              <div className="why-not-gpt" id="chatgpt-difference">
                <div className="why-not-gpt-header">
                  <p className="overline">常見疑問</p>
                  <h3>那直接用 ChatGPT 不就好了？</h3>
                  <p className="why-not-gpt-subtitle">ChatGPT 本身很強；差別不是它會不會，而是誰把這些能力變成一套持續運作的教材系統。</p>
                </div>
                <div className="comparison-compact">
                  <div className="comparison-col">
                    <div className="comparison-badge">通用對話 AI</div>
                    <h4>直接使用 ChatGPT</h4>
                    <p>可以幫忙解釋英文、找資料與設計練習。自行使用時，家長仍需要維護孩子的程度、學校進度、歷次作答與教材安排，並確認內容和答案是否適合。</p>
                  </div>
                  <div className="comparison-col highlighted">
                    <div className="comparison-badge accent">專屬教材系統</div>
                    <h4>紙屬英文</h4>
                    <p>把孩子的長期學習記憶、全網知識搜尋與可靠資訊篩選、會考命題大腦和每週品質檢查接成固定流程，交付可線上閱讀作答、也能列印的完整教材。</p>
                  </div>
                </div>
                <p className="comparison-conclusion">差別不是我們用了另一個 AI，而是把 AI 變成一套專門替孩子持續做教材的系統。</p>
              </div>

              <div className="parent-role">
                <p className="overline">家長每週要做什麼？</p>
                <h2>一起看看結果，有觀察再補充。<br className="heading-break" />不用自己當英文老師。</h2>
                <p>線上作答由系統保存，整份提交後可一起回顧。家長可選填回饋，補充孩子的學習近況。紙本學習時，也可補充難度與卡住之處，不必自己找文章、出題或維護錯題紀錄。</p>
              </div>
            </section>
          </div>
        </AnimatedDetails>

        <AnimatedDetails summary="想了解這套系統怎麼越用越準、越做越好？">
          <div className="landing-details-body">
            <section className="system-evolution-section" id="system-evolution">
              <div className="system-evolution-heading">
                <p className="overline">訂閱的是一個會變好的系統</p>
                <h2>你訂閱的不是一份教材，而是一套會陪孩子一起進步的教材系統。</h2>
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

        <section className="public-section faq" id="faq">
          <div className="section-heading"><p className="overline">FAQ</p><h2>決定之前，你可能還想確認。</h2></div>
          <div>
            {faqItems.map(([question, answer], index) => (
              <DisclosureItem
                key={question}
                id={`faq-${index}`}
                title={question}
                open={openFaqIndex === index}
                onToggle={() => setOpenFaqIndex(openFaqIndex === index ? null : index)}
                className="faq-item"
                triggerClassName="faq-trigger"
                panelClassName="faq-answer"
                panelId={`faq-answer-${index}`}
              >
                <p>{answer}</p>
              </DisclosureItem>
            ))}
          </div>
        </section>

        <AnimatedDetails className="improvement-note" summary="Beta 期間我們還在改善什麼？">
          <div className="landing-details-body">
            <div className="improvement-note-inner">
              <p className="overline">持續改善，也保持透明</p>
              <h2>我們還在把它做得更好</h2>
              <div className="improvement-note-copy">
                <p>紙屬英文目前已能依孩子的程度、興趣與學習紀錄調整教材內容，但我們知道「個人化」不只是不斷換主題。</p>
                <p>我們正在持續改善不同週次之間的文本形式、題型組合與學習任務變化，讓長期使用不會逐漸形成固定套路。</p>
                <p>這些變化不會以隨機取代教學邏輯。孩子該學什麼、難度怎麼走、哪些內容需要複習，仍會由學習狀態與證據決定。</p>
              </div>
              <p className="improvement-note-commitment">
                <strong>我們會持續公開我們看見的限制，也持續把系統做得更好。不會因為你填了孩子資料就自動訂閱或扣款，也不會自動替你開啟付費訂閱。</strong>
              </p>
            </div>
          </div>
        </AnimatedDetails>

        <PublicFooter />
      </PageTransition>
    </AppShell>
  )
}
