import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { LandingPage, faqItems } from './LandingPage'
import { PricingSection } from '../components/public/PricingSection'
import { PublicFooter } from '../components/layout/PublicFooter'
import { PublicHeader } from '../components/layout/PublicHeader'
import { getEnrollmentCta } from '../lib/enrollment'

const confirmedOpenEnrollment = {
  status: 'open' as const,
  capacity: 100,
  activeCount: 1,
  remaining: 99,
  foundingLimit: 30,
  foundingCount: 0,
  waitingCount: 0,
  releasedCount: 0,
}

const freePilotEnrollment = {
  status: 'open' as const,
  capacity: 100,
  activeCount: 20,
  remaining: 80,
  foundingLimit: 30,
  foundingCount: 5,
  freePilotActive: true,
  freePilotAdmissions: 20,
  freePilotLimit: 100,
}

describe('Public Footer — Paddle Review Links', () => {
  it('links directly to pricing and all public legal policies', () => {
    const html = renderToStaticMarkup(<PublicFooter />)
    expect(html).toContain('href="/#pricing"')
    expect(html).toContain('href="/terms"')
    expect(html).toContain('href="/privacy"')
    expect(html).toContain('href="/refund"')
    expect(html).toContain('退款政策 / Refund Policy')
  })
})

describe('Landing Page — Trust-first information architecture', () => {
  it('shows the real material before the long personalization explanation', () => {
    const html = renderToStaticMarkup(<LandingPage enrollment={freePilotEnrollment} />)
    const sampleIndex = html.indexOf('id="samples"')
    const personalizationIndex = html.indexOf('id="personalization"')

    expect(html).toContain('landing-section-nav')
    expect(sampleIndex).toBeGreaterThan(-1)
    expect(personalizationIndex).toBeGreaterThan(sampleIndex)
    expect(html).toContain('找出入場條件。')
  })

  it('presents a clearly synthetic sample without claiming real learner output', () => {
    const html = renderToStaticMarkup(<LandingPage />)
    expect(html).toContain('公開合成範例')
    expect(html).toContain('Two Places, One Question')
    expect(html).toContain('href="/sample"')
    expect(html).not.toContain('真實第 3 週範例')
  })

  it('keeps deeper AI and system detail available without forcing it into the primary reading path', () => {
    const html = renderToStaticMarkup(<LandingPage />)
    expect(html).toContain('<details')
    expect(html).toContain('孩子怎麼讀文章、複習錯題、用 AI 練習？')
    expect(html).toContain('想了解這套系統怎麼越用越準、越做越好？')
    expect(html).toContain('你訂閱的不是一份教材，而是一套會陪孩子一起進步的教材系統。')
    expect(html).toContain('孩子越用，教材越懂他')
    expect(html).toContain('教材系統自己也會持續升級')
    expect(html).toContain('AI 進步，教材也跟著進步')
  })
})

describe('Landing Page — Beta trust hierarchy', () => {
  it('shows first-packet pricing even if a stale enrollment response says pilot active', () => {
    const html = renderToStaticMarkup(<LandingPage enrollment={freePilotEnrollment} />)
    expect(html).toContain('第一週免費體驗，喜歡再訂閱，免綁卡、不自動扣款。')
    expect(html).toContain('第二份起需有效訂閱')
    expect(html).toContain('免費取得第一週教材')
    expect(html).not.toContain('hero-beta-badge')
    expect(html).not.toContain('目前每週專屬教材 NT$0')
    expect(html).not.toContain('Beta 階段邊界')
  })

  it('makes clear that Beta does not silently turn profile creation into a paid subscription', () => {
    const html = renderToStaticMarkup(<LandingPage enrollment={freePilotEnrollment} />)
    expect(html).toContain('不會因為你填了孩子資料就自動訂閱或扣款')
    expect(html).toContain('不會自動替你開啟付費訂閱')
  })

  it('keeps pricing separate from the free first packet without Founding 30', () => {
    const html = renderToStaticMarkup(<PricingSection enrollment={freePilotEnrollment} />)
    expect(html).not.toContain('創始 30')
    expect(html).toContain('第二份起需有效訂閱')
    expect(html).toContain('每月最多 4 份')
    expect(html).toContain('NT$990')
    expect(html).not.toContain('繼續使用目前 Beta 免費方案即可')
  })

  it('preserves the core brand double-entendre pun in the hero title', () => {
    const html = renderToStaticMarkup(<LandingPage enrollment={freePilotEnrollment} />)
    expect(html).toContain('<span>每週一份，</span><span><em>只屬</em>於你孩子的</span><span>英文教材。</span>')
  })

  it('clarifies that ChatGPT lacks systemization and content review, leading to unfocused output', () => {
    const html = renderToStaticMarkup(<LandingPage enrollment={freePilotEnrollment} />)
    expect(html).toContain('家長仍需要維護孩子的程度、學校進度、歷次作答與教材安排')
  })
})

describe('Landing Page — First Delivery Timing Disclosure', () => {
  it('states immediate production start without promising an instant finished PDF', () => {
    const page = renderToStaticMarkup(<LandingPage enrollment={confirmedOpenEnrollment} />)
    const pricing = renderToStaticMarkup(<PricingSection enrollment={confirmedOpenEnrollment} />)
    expect(page).toContain('第一週完成後，登入即可閱讀、作答或下載。')
    expect(pricing).toContain('完成孩子資料後，第一份專屬教材會自動排入製作。完成後直接開放下載。')
    expect(page).not.toContain('第一份專屬教材預計隔天開放下載')
    expect(pricing).not.toContain('第一份專屬教材預計隔天開放下載')
  })

  it('includes a capacity-safe first material timing answer in FAQ', () => {
    const deliveryFaq = faqItems.find(([q]) => q === '多久可以拿到第一份教材？')
    expect(deliveryFaq).toBeDefined()
    expect(deliveryFaq?.[1]).toBe('名額開放時，完成孩子資料後，第一份專屬教材會自動排入製作。完成後就能線上作答或下載列印。若目前額滿，會先進入候補且不收費，有名額時再通知你。提交本份作答後，可選填家長回饋，訂閱後再主動申請下一份；每服務月最多 4 份。')
  })

  it('does not make forbidden instantaneous-finish or fixed-hour promises', () => {
    const html = renderToStaticMarkup(<LandingPage />)
    expect(html).not.toContain('立即下載第一份')
    expect(html).not.toContain('馬上拿到')
    expect(html).not.toContain('立刻生成')
    expect(html).not.toContain('24 小時內交付')
    expect(html).not.toContain('24小時內交付')
    expect(html).not.toContain('ChatGPT Scheduled')
    expect(html).not.toContain('finisher')
    expect(html).not.toContain('generation_jobs')
  })
})

describe('Landing Page — Product explanation', () => {
  it('leads with tracking, customization and accumulated learning while keeping the free pilot clear', () => {
    const html = renderToStaticMarkup(<LandingPage enrollment={freePilotEnrollment} />)
    expect(html).toContain('從孩子喜歡的故事開始讀。')
    expect(html).toContain('NT$149')
    expect(html).toContain('調整下一份的單字、文法與閱讀練習')
    expect(html).toContain('第一份完整教材免費，免綁卡、不自動扣款')
    expect(html).toContain('NT$149')
    expect(html).toContain('NT$990')
    expect(html).toContain('省下 45%')
    expect(html).not.toContain('NT$499')
    expect(html).not.toContain('NT$349')
  })
  it('makes clear that interest leads into worthwhile content', () => {
    const html = renderToStaticMarkup(<LandingPage />)
    expect(html).toContain('興趣是入口，孩子也真的會讀到新東西。')
    expect(html).toContain('真實知識與可查證內容')
    expect(html).toContain('科技、AI、運動等快速變動的題材')
    expect(html).toContain('適合時納入近期發展')
    expect(html).not.toContain('temporalMode')
    expect(html).not.toContain('Source -&gt; Fact')
  })

  it('shows the study desk handoff and shared-device and print options', () => {
    const html = renderToStaticMarkup(<LandingPage />)
    expect(html).toContain('id="usage-modes"')
    expect(html).toContain('綁定孩子 LINE')
    expect(html).toContain('我是小孩，要綁定帳號')
    expect(html).toContain('交卷後爸媽立刻收到報告')
    expect(html).toContain('開始作答')
    expect(html).toContain('下載學生教材')
  })

  it('preserves optional printing without physical delivery', () => {
    const faq = faqItems.find(([q]) => q === '可以直接把紙本教材寄到家嗎？')
    expect(faq?.[1]).toContain('目前教材可線上閱讀與作答')
    expect(faq?.[1]).toContain('暫不提供實體郵寄服務')
  })
})

describe('Founder 30 and Service Capacity CTA Rules', () => {
  it('keeps the free Week 1 CTA when normal capacity is open', () => {
    expect(getEnrollmentCta({ ...confirmedOpenEnrollment, foundingCount: 5 }).label).toBe('免費取得第一週教材')
    expect(getEnrollmentCta({ ...confirmedOpenEnrollment, activeCount: 50, remaining: 50, foundingCount: 30 }).label).toBe('免費取得第一週教材')
  })

  it('uses the NT$0 CTA during Beta', () => {
    const cta = getEnrollmentCta(freePilotEnrollment)
    expect(cta.label).toBe('免費取得第一週教材')
    expect(cta.isWaitlist).toBe(false)
    expect(cta.href).toBe('#onboarding')
  })

  it('switches to waitlist only when total capacity is full', () => {
    const cta = getEnrollmentCta({
      status: 'waitlist',
      capacity: 100,
      activeCount: 100,
      remaining: 0,
      foundingLimit: 30,
      foundingCount: 30,
    })
    expect(cta.label).toBe('登記候補')
    expect(cta.isWaitlist).toBe(true)
    expect(cta.href).toBe('/waitlist')
  })

  it('shows clean dual pricing without Founding 30 when capacity is open', () => {
    const html = renderToStaticMarkup(<LandingPage enrollment={confirmedOpenEnrollment} />)
    expect(html).not.toContain('class="founding-offer"')
    expect(html).not.toContain('創始 30')
    expect(html).toContain('NT$149')
    expect(html).toContain('NT$990')
    expect(html).toContain('平均每天不到 3 元')
  })
})

describe('Landing Page — Onboarding & Direct Login', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each(['/', '/dashboard', '/children/new', '/unknown-page'])(
    'renders child-first onboarding without side-by-side login card when LandingPage is shown at %s',
    (pathname) => {
      vi.stubGlobal('window', { location: { pathname, hash: '' }, addEventListener: vi.fn(), removeEventListener: vi.fn() })
      const html = renderToStaticMarkup(<LandingPage enrollment={confirmedOpenEnrollment} />)
      const onboardingIndex = html.indexOf('id="onboarding"')
      expect(onboardingIndex).toBeGreaterThan(-1)
      expect(html).toContain('孩子怎麼稱呼？')
      expect(html).not.toContain('id="login-email"')
      expect(html).toContain('點此登入查看教材 →')
    },
  )

  it('renders direct login when hash targets #login', () => {
    vi.stubGlobal('window', { location: { pathname: '/', hash: '#login' }, addEventListener: vi.fn(), removeEventListener: vi.fn() })
    const html = renderToStaticMarkup(<LandingPage enrollment={confirmedOpenEnrollment} />)
    expect(html).toContain('id="login"')
    expect(html).toContain('id="login-email"')
  })

  it('targets navbar login directly to #login and primary CTA to #onboarding', () => {
    const headerHtml = renderToStaticMarkup(<PublicHeader />)
    expect(headerHtml).toContain('href="/#login"')
    expect(headerHtml).toContain('已有帳號？登入')
    expect(headerHtml).toContain('href="/#onboarding"')
  })

  it('keeps child-first instructions and avoids autofocus jumps', () => {
    const html = renderToStaticMarkup(<LandingPage enrollment={confirmedOpenEnrollment} />)
    expect(html).toContain('填寫一位孩子的學習狀況')
    expect(html).toContain('選擇 LINE、Google 或 Email 登入')
    expect(html).not.toMatch(/現場排版|[69]0 秒完成/)
    expect(html).not.toContain('第一份專屬教材預計隔天開放下載')
    expect(html).not.toContain('從家長 Email 建立帳號')
    expect(html).not.toContain('建立家長帳號或登入')
    expect(html).not.toMatch(/\bautofocus\b/i)
  })

  it('keeps the waitlist + Founding offer truthful after Beta', () => {
    const html = renderToStaticMarkup(<LandingPage enrollment={{
      status: 'waitlist',
      capacity: 100,
      activeCount: 100,
      remaining: 0,
      foundingLimit: 30,
      foundingCount: 11,
      freePilotActive: false,
      freePilotAdmissions: 100,
      freePilotLimit: 100,
    }} />)
    expect(html).not.toContain('創始 30 名限定')
    expect(html).not.toContain('候補不保留創始優惠')
    expect(html).toContain('id="login-email"')
    expect(html).not.toContain('id="onboarding"')
    expect(html).toContain('登記候補')
  })
})

describe('Landing Page — Direct Assessment Positioning & Marketing Boundaries', () => {
  it('renders the dedicated diagnostic selling section and demo result preview', () => {
    const html = renderToStaticMarkup(<LandingPage />)
    expect(html).toContain('id="assessment"')
    expect(html).toContain('href="#assessment"')
    expect(html).toContain('程度診斷')
    expect(html).toContain('不只問程度，讓孩子直接做給系統看。')
    expect(html).toContain('溫和自適應出題')
    expect(html).toContain('三大領域 13 項指標')
    expect(html).toContain('進度隨存，即時投影')
    expect(html).toContain('國一程度診斷能力輪廓')
    expect(html).toContain('單字領域')
    expect(html).toContain('文法領域')
    expect(html).toContain('閱讀領域')
  })

  it('includes updated and new assessment FAQs explaining optionality and 90-day cooldown', () => {
    const q1 = faqItems.find(([q]) => q === '第一週怎麼判斷孩子程度？')
    const q2 = faqItems.find(([q]) => q === '程度診斷一定要做嗎？')
    const q3 = faqItems.find(([q]) => q === '多久可以重新做程度診斷？')

    expect(q1).toBeDefined()
    expect(q1?.[1]).toContain('程度診斷')
    expect(q1?.[1]).toContain('題數會依作答情況調整')
    expect(q2).toBeDefined()
    expect(q2?.[1]).toContain('不用，完全是選用的')
    expect(q2?.[1]).toContain('題數會依作答情況調整')
    expect(q3).toBeDefined()
    expect(q3?.[1]).toContain('90 天')
    expect(q3?.[1]).toContain('不需要依賴頻繁重測')
  })

  it('strictly adheres to marketing boundaries without forbidden ETS-like claims or unsupported duration promises', () => {
    const html = renderToStaticMarkup(<LandingPage />)
    expect(html).not.toContain('精準測出')
    expect(html).not.toContain('標準化測驗')
    expect(html).not.toContain('CEFR')
    expect(html).not.toContain('會考落點預測')
    expect(html).not.toContain('15 分鐘')
    expect(html).not.toContain('10–15 題')
    expect(html).not.toContain('10-15 題')
  })
})
