import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChildSubscription } from './ChildSubscription'
import type { Child } from '../../lib/children'
import type { SubscriptionView } from '../../lib/subscriptions'

const mockChild: Child = {
  id: 'child-123',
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

describe('ChildSubscription Component', () => {
  it('1. active + !cancelAtPeriodEnd: does NOT show plan switch button, shows cancel button and reassuring copy', () => {
    const subscription: SubscriptionView = {
      id: 'sub-1',
      childId: 'child-123',
      status: 'active',
      planCode: 'standard_monthly',
      billingInterval: 'month',
      priceTwd: 149,
      currentPeriodEnd: '2026-09-16T00:00:00Z',
      cancelAtPeriodEnd: false,
      foundingStatus: 'none',
    }

    const html = renderToStaticMarkup(
      <ChildSubscription child={mockChild} subscription={subscription} onSubscribe={vi.fn()} onCancel={vi.fn()} onResume={vi.fn()} />
    )

    expect(html).toContain('訂閱中')
    expect(html).toContain('目前方案：')
    expect(html).toContain('月繳方案・每月 NT$149')
    expect(html).toContain('本期至：')
    expect(html).toContain('取消續訂')
    expect(html).not.toContain('選擇付款週期')
    expect(html).toContain('如果只是想改付款週期也沒問題。本期結束後，可以重新選擇月繳或年繳方案。')
  })

  it('2. active + cancelAtPeriodEnd: shows canceled renewal status, resume button, and explanation that plan can be re-selected upon expiry', () => {
    const subscription: SubscriptionView = {
      id: 'sub-1', childId: 'child-123', status: 'active', planCode: 'standard_monthly', billingInterval: 'month',
      priceTwd: 149, currentPeriodEnd: '2026-09-16T00:00:00Z', cancelAtPeriodEnd: true, foundingStatus: 'none',
    }
    const html = renderToStaticMarkup(
      <ChildSubscription child={mockChild} subscription={subscription} onSubscribe={vi.fn()} onCancel={vi.fn()} onResume={vi.fn()} />
    )
    expect(html).toContain('已取消自動續訂')
    expect(html).toContain('恢復自動續訂')
    expect(html).not.toContain('選擇付款週期')
  })

  it('3. canceled status: re-displays the billing interval selector defaulting to annual NT$990', () => {
    const subscription: SubscriptionView = {
      id: 'sub-1', childId: 'child-123', status: 'canceled', planCode: 'standard_monthly', billingInterval: 'month',
      priceTwd: 149, currentPeriodEnd: '2026-08-16T00:00:00Z', cancelAtPeriodEnd: false, foundingStatus: 'none',
    }
    const html = renderToStaticMarkup(
      <ChildSubscription child={mockChild} subscription={subscription} onSubscribe={vi.fn()} onCancel={vi.fn()} onResume={vi.fn()} />
    )
    expect(html).toContain('訂閱已到期')
    expect(html).toContain('選擇付款週期')
    expect(html).toContain('年繳 NT$990')
    expect(html).toContain('省下 45%')
    expect(html).toContain('NT$82.5')
    expect(html).toContain('現省 NT$798')
    expect(html).toContain('月繳 NT$149')
    expect(html).toMatch(/checked="" value="annual"/)
    expect(html).not.toContain('創始 30')
  })

  it('4. trialing status: shows first-packet boundary and NT$149 / NT$990 plan selector without Founding 30', () => {
    const subscription: SubscriptionView = {
      id: 'sub-1', childId: 'child-123', status: 'trialing', planCode: 'standard_monthly', billingInterval: 'month',
      priceTwd: null, currentPeriodEnd: '2026-08-20T00:00:00Z', cancelAtPeriodEnd: false, foundingStatus: 'none',
    }
    const html = renderToStaticMarkup(
      <ChildSubscription child={mockChild} subscription={subscription} onSubscribe={vi.fn()} onCancel={vi.fn()} onResume={vi.fn()} />
    )
    expect(html).toContain('首份教材免費體驗')
    expect(html).toContain('選擇付款週期')
    expect(html).toContain('年繳 NT$990')
    expect(html).toContain('月繳 NT$149')
    expect(html).not.toContain('創始 30')
    expect(html).not.toMatch(/NT\$99(?!\d)/)
  })

  it('5. waitlist status = waiting: shows waiting pill, reassurance copy, and disables billing selector', () => {
    const html = renderToStaticMarkup(
      <ChildSubscription
        child={mockChild}
        waitlist={{ id: 'w-1', childId: 'child-123', status: 'waiting', createdAt: '2026-08-20T00:00:00Z', releasedAt: null, convertedAt: null, notes: null }}
        onSubscribe={vi.fn()} onCancel={vi.fn()} onResume={vi.fn()}
      />
    )
    expect(html).toContain('等候名單中')
    expect(html).toContain('目前不會產生任何費用')
    expect(html).not.toContain('選擇付款週期')
  })

  it('6. waitlist status = released: shows released badge and allows NT$990 / NT$149 plan selection', () => {
    const html = renderToStaticMarkup(
      <ChildSubscription
        child={mockChild}
        waitlist={{ id: 'w-1', childId: 'child-123', status: 'released', createdAt: '2026-08-20T00:00:00Z', releasedAt: '2026-08-20T02:00:00Z', convertedAt: null, notes: null }}
        onSubscribe={vi.fn()} onCancel={vi.fn()} onResume={vi.fn()}
      />
    )
    expect(html).toContain('名額已開放')
    expect(html).toContain('選擇付款週期')
    expect(html).toContain('年繳 NT$990')
    expect(html).toContain('月繳 NT$149')
    expect(html).toContain('選擇年繳並開始訂閱')
    expect(html).toContain('訂閱包含')
    expect(html).toContain('方案將自動續訂，到期前可隨時在本頁一鍵取消。')
    expect(html).toContain('href="/terms"')
    expect(html).toContain('href="/refund"')
    expect(html).toContain('href="/privacy"')
  })

  it('7. trialing with currentPeriodEnd=null: shows first-packet boundary and paid plans', () => {
    const subscription: SubscriptionView = {
      id: 'sub-beta-1', childId: 'child-123', status: 'trialing', planCode: 'beta_monthly', billingInterval: null,
      priceTwd: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, foundingStatus: 'none',
    }
    const html = renderToStaticMarkup(
      <ChildSubscription child={mockChild} subscription={subscription} onSubscribe={vi.fn()} onCancel={vi.fn()} onResume={vi.fn()} />
    )
    expect(html).toContain('首份教材免費體驗')
    expect(html).toContain('目前正在免費體驗第一份專屬教材；完成後若想繼續申請第二份起，可於下方選擇月繳或年繳方案。')
    expect(html).toContain('年繳 NT$990')
    expect(html).toContain('月繳 NT$149')
  })
})
