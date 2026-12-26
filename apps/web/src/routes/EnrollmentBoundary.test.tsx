import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { LandingPage } from './LandingPage'
import { PricingSection } from '../components/public/PricingSection'
import { getEnrollmentCta, type EnrollmentState } from '../lib/enrollment'

const base = {
  status: 'open' as const,
  capacity: 100,
  activeCount: 0,
  remaining: 100,
  waitingCount: 0,
  releasedCount: 0,
}

describe('public enrollment boundary matrix', () => {
  it('open capacity: shows NT$299/NT$2,190 dual plan', () => {
    const enrollment: EnrollmentState = { ...base, activeCount: 12, remaining: 88 }
    const html = renderToStaticMarkup(<LandingPage enrollment={enrollment} />)
    const pricing = renderToStaticMarkup(<PricingSection enrollment={enrollment} />)

    expect(html).not.toContain('創始 30')
    expect(html).not.toContain('class="founding-offer"')
    expect(pricing).toContain('NT$299')
    expect(pricing).toContain('NT$2,190')
    expect(pricing).toContain('約省 39%')
    expect(pricing).toContain('NT$182.5')
    expect(pricing).not.toContain('12 / 100')
    expect(html).not.toContain('登記候補')
  })

  it('30-99: open capacity still hides X/100 counter and keeps standard offer clean', () => {
    const enrollment: EnrollmentState = { ...base, activeCount: 40, remaining: 60 }
    const landing = renderToStaticMarkup(<LandingPage enrollment={enrollment} />)
    const pricing = renderToStaticMarkup(<PricingSection enrollment={enrollment} />)

    expect(landing).toContain('免費取得第一週教材')
    expect(landing).not.toContain('class="founding-offer"')
    expect(pricing).not.toContain('40 / 100')
    expect(pricing).toContain('NT$299')
    expect(pricing).toContain('NT$2,190')
  })

  it('100+: capacity full shows waitlist UI and hides direct delivery promises', () => {
    const enrollment: EnrollmentState = { ...base, activeCount: 100, remaining: 0 }
    const landing = renderToStaticMarkup(<LandingPage enrollment={enrollment} />)
    const pricing = renderToStaticMarkup(<PricingSection enrollment={enrollment} />)

    expect(landing).toContain('登記候補')
    expect(landing).not.toContain('class="founding-offer"')
    expect(landing).not.toContain('<p class="hero-delivery-note">完成孩子資料後，第一份專屬教材會自動排入製作。完成後直接開放下載。</p>')
    expect(pricing).toContain('目前名額已滿')
    expect(pricing).not.toContain('<p class="pricing-delivery-note">完成孩子資料後，第一份專屬教材會自動排入製作。完成後直接開放下載。</p>')
  })

  it('keeps the initial loading state neutral until enrollment authority responds', () => {
    const cta = getEnrollmentCta(null)
    const landing = renderToStaticMarkup(<LandingPage enrollment={null} />)
    const pricing = renderToStaticMarkup(<PricingSection enrollment={null} />)

    expect(cta.label).toBe('確認目前名額…')
    expect(cta.isWaitlist).toBe(false)
    expect(landing).toContain('正在確認目前名額與方案…')
    expect(pricing).not.toContain('目前名額已滿')
  })
})
