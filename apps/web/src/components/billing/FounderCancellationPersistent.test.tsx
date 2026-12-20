import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChildSubscription } from './ChildSubscription'
import type { Child } from '../../lib/children'

const child: Child = {
  id: 'child-sub',
  display_name: '小明',
  grade: 7,
  grade_stage: 'grade_7',
  is_active: true,
  timezone: 'Asia/Taipei',
  delivery_weekday: 1,
  textbook_version: null,
  next_generation_at: null,
  created_at: '2026-08-01T00:00:00Z',
}

describe('Scheduled cancellation and non-auto-renew display', () => {
  it('shows scheduled cancellation state with resume CTA for recurring subscriptions', () => {
    const html = renderToStaticMarkup(
      <ChildSubscription
        child={child}
        subscription={{
          id: 'sub-recurring',
          childId: child.id,
          provider: 'paddle',
          autoRenew: true,
          status: 'active',
          planCode: 'standard_monthly',
          billingInterval: 'month',
          priceTwd: 149,
          currentPeriodEnd: '2026-09-27T00:00:00Z',
          cancelAtPeriodEnd: true,
          foundingStatus: 'none',
        }}
        onSubscribe={vi.fn()}
        onCancel={vi.fn()}
        onResume={vi.fn()}
      />
    )

    expect(html).toContain('已取消自動續訂')
    expect(html).toContain('月繳方案・每月 NT$149')
    expect(html).toContain('恢復自動續訂')
  })

  it('hides cancel/resume auto-renew actions for prepaid non-auto-renew plans', () => {
    const html = renderToStaticMarkup(
      <ChildSubscription
        child={child}
        subscription={{
          id: 'sub-prepaid',
          childId: child.id,
          provider: 'newebpay',
          autoRenew: false,
          status: 'active',
          planCode: 'standard_annual',
          billingInterval: 'year',
          priceTwd: 990,
          currentPeriodEnd: '2027-12-20T00:00:00Z',
          cancelAtPeriodEnd: false,
          foundingStatus: 'none',
        }}
        onSubscribe={vi.fn()}
        onCancel={vi.fn()}
        onResume={vi.fn()}
      />
    )

    expect(html).toContain('已購期方案')
    expect(html).toContain('年繳方案・每年 NT$990')
    expect(html).toContain('不自動續訂')
    expect(html).not.toContain('取消續訂')
    expect(html).not.toContain('恢復自動續訂')
  })
})
