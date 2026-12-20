import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { legalConfig } from '../lib/config'
import { LandingPage } from './LandingPage'
import { PricingSection } from '../components/public/PricingSection'
import { TermsPage } from './TermsPage'

const openEnrollment = {
  status: 'open' as const,
  capacity: 100,
  remaining: 50,
  activeCount: 50,
  foundingLimit: 30,
  foundingCount: 0,
  waitingCount: 0,
  releasedCount: 0,
  totalDemand: 50,
}

const currentCopy = () => [
  renderToStaticMarkup(<LandingPage enrollment={openEnrollment} />),
  renderToStaticMarkup(<PricingSection enrollment={openEnrollment} />),
  renderToStaticMarkup(<TermsPage />),
].join('\n')

describe('Pricing v2 canonical public contract', () => {
  it('publishes NT$149/month and NT$990/year without Founding 30 copy', () => {
    const copy = currentCopy()
    expect(copy).toContain('NT$149')
    expect(copy).toContain('NT$990')
    expect(copy).toContain('NT$82.5')
    expect(copy).toContain('省下 45%')
    expect(copy).not.toContain('創始 30')
    expect(copy).not.toContain('Founder 30')
  })

  it('versions only Terms for the pricing v2 and multi-provider contract change', () => {
    expect(legalConfig.termsVersion).toBe('2026-12-20-v1')
    expect(legalConfig.privacyVersion).toBe('2026-08-16-v1')
    expect(legalConfig.termsPublishedAt).toBe('2026-12-20')
    expect(legalConfig.termsEffectiveAt).toBe('2026-12-20')
    const terms = renderToStaticMarkup(<TermsPage />)
    expect(terms).toContain('公告日期：2026 年 12 月 20 日')
    expect(terms).toContain('生效日期：2026 年 12 月 20 日')
    expect(terms).toContain('NT$149')
    expect(terms).toContain('NT$990')
    expect(terms).toContain('NewebPay')
    expect(terms).not.toContain('創始 30')
  })
})
