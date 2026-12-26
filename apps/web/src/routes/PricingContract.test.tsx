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
  waitingCount: 0,
  releasedCount: 0,
  totalDemand: 50,
}

const currentCopy = () => [
  renderToStaticMarkup(<LandingPage enrollment={openEnrollment} />),
  renderToStaticMarkup(<PricingSection enrollment={openEnrollment} />),
  renderToStaticMarkup(<TermsPage />),
].join('\n')

describe('Pricing v3 canonical public contract', () => {
  it('publishes NT$299/month and NT$2,190/year copy', () => {
    const copy = currentCopy()
    expect(copy).toContain('NT$299')
    expect(copy).toContain('NT$2,190')
    expect(copy).toContain('NT$182.5')
    expect(copy).toContain('約省 39%')
    expect(copy).not.toContain('創始 30')
    expect(copy).toContain('每月 NT$299，共 3 期，合計 NT$897')
    expect(copy).toContain('不自動續約')
  })

  it('versions both policies with the fixed term contract', () => {
    expect(legalConfig.termsVersion).toBe('2026-12-26-v1')
    expect(legalConfig.privacyVersion).toBe('2026-12-26-v1')
    expect(legalConfig.termsPublishedAt).toBe('2026-12-26')
    expect(legalConfig.termsEffectiveAt).toBe('2026-12-26')
    const terms = renderToStaticMarkup(<TermsPage />)
    expect(terms).toContain('公告日期：2026 年 12 月 26 日')
    expect(terms).toContain('生效日期：2026 年 12 月 26 日')
    expect(terms).toContain('NT$299')
    expect(terms).toContain('NT$2,190')
    expect(terms).toContain('NewebPay')
    expect(terms).not.toContain('創始 30')
  })
})
