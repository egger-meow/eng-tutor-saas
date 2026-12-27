import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChildSubscription } from './ChildSubscription'
import { PaymentReview } from './PaymentReview'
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
      priceTwd: 299, provider: 'newebpay', orderId: 'PBfixture',
      currentPeriodEnd: '2099-09-16T00:00:00Z',
      cancelAtPeriodEnd: false,
    }

    const html = renderToStaticMarkup(
      <ChildSubscription child={mockChild} subscription={subscription} onSubscribe={vi.fn()} onCancel={vi.fn()} />
    )

    expect(html).toContain('定期定額')
    expect(html).toContain('目前方案：')
    expect(html).toContain('月繳方案・每月 NT$299')
    expect(html).toContain('使用至：')
    expect(html).toContain('停止後續扣款')
    expect(html).not.toContain('選擇付款週期')
    expect(html).toContain('期滿不自動續約')
  })

  it('2. active + cancelAtPeriodEnd: shows canceled renewal status, no resume button, and explanation that plan can be re-selected upon expiry', () => {
    const subscription: SubscriptionView = {
      id: 'sub-1', childId: 'child-123', status: 'active', planCode: 'standard_monthly', billingInterval: 'month',
      priceTwd: 299, provider: 'newebpay', orderId: 'PBfixture', currentPeriodEnd: '2099-09-16T00:00:00Z', cancelAtPeriodEnd: true,
    }
    const html = renderToStaticMarkup(
      <ChildSubscription child={mockChild} subscription={subscription} onSubscribe={vi.fn()} onCancel={vi.fn()} />
    )
    expect(html).toContain('無後續扣款')
    expect(html).toContain('2099年9月16日 08:00:00（台灣時間）')
    expect(html).not.toContain('停止後續扣款')
    expect(html).not.toContain('恢復自動續訂')
    expect(html).not.toContain('選擇付款週期')
  })

  it('3. canceled status: re-displays the billing interval selector defaulting to annual NT$2,190', () => {
    const subscription: SubscriptionView = {
      id: 'sub-1', childId: 'child-123', status: 'canceled', planCode: 'standard_monthly', billingInterval: 'month',
      priceTwd: 149, currentPeriodEnd: '2026-08-16T00:00:00Z', cancelAtPeriodEnd: false,
    }
    const html = renderToStaticMarkup(
      <ChildSubscription child={mockChild} subscription={subscription} onSubscribe={vi.fn()} onCancel={vi.fn()} />
    )
    expect(html).toContain('訂閱已到期')
    expect(html).toContain('選擇付款週期')
    expect(html).toContain('年繳 NT$2,190')
    expect(html).toContain('約省 39%')
    expect(html).toContain('NT$182.5')
    expect(html).toContain('現省 NT$1,398')
    expect(html).toContain('月繳 NT$299')
    expect(html).toMatch(/checked="" value="annual"/)
    expect(html).not.toContain('創始 30')
  })

  it('4. trialing status: shows first-packet boundary and NT$299 / NT$2,190 plan selector', () => {
    const subscription: SubscriptionView = {
      id: 'sub-1', childId: 'child-123', status: 'trialing', planCode: 'standard_monthly', billingInterval: 'month',
      priceTwd: null, currentPeriodEnd: '2026-08-20T00:00:00Z', cancelAtPeriodEnd: false,
    }
    const html = renderToStaticMarkup(
      <ChildSubscription child={mockChild} subscription={subscription} onSubscribe={vi.fn()} onCancel={vi.fn()} />
    )
    expect(html).toContain('首份教材免費體驗')
    expect(html).toContain('選擇付款週期')
    expect(html).toContain('年繳 NT$2,190')
    expect(html).toContain('月繳 NT$299')
    expect(html).not.toContain('創始 30')
    expect(html).not.toMatch(/NT\$99(?!\d)/)
  })

  it('5. waitlist status = waiting: shows waiting pill, reassurance copy, and disables billing selector', () => {
    const html = renderToStaticMarkup(
      <ChildSubscription
        child={mockChild}
        waitlist={{ id: 'w-1', childId: 'child-123', status: 'waiting', createdAt: '2026-08-20T00:00:00Z', releasedAt: null, convertedAt: null, notes: null }}
        onSubscribe={vi.fn()} onCancel={vi.fn()}
      />
    )
    expect(html).toContain('等候名單中')
    expect(html).toContain('目前不會產生任何費用')
    expect(html).not.toContain('選擇付款週期')
  })

  it('6. waitlist status = released: shows released badge and allows NT$2,190 / NT$299 plan selection', () => {
    const html = renderToStaticMarkup(
      <ChildSubscription
        child={mockChild}
        waitlist={{ id: 'w-1', childId: 'child-123', status: 'released', createdAt: '2026-08-20T00:00:00Z', releasedAt: '2026-08-20T02:00:00Z', convertedAt: null, notes: null }}
        onSubscribe={vi.fn()} onCancel={vi.fn()}
      />
    )
    expect(html).toContain('名額已開放')
    expect(html).toContain('選擇付款週期')
    expect(html).toContain('年繳 NT$2,190')
    expect(html).toContain('月繳 NT$299')
    expect(html).toContain('核對年繳付款明細')
    expect(html).toContain('訂閱包含')
    expect(html).toContain('LINE 學習助理')
    expect(html).toContain('交卷會收到作答摘要')
    expect(html).toContain('隔天複習提醒')
    expect(html).toContain('兩種方案到期皆不自動續約。')
    expect(html).toContain('href="/terms"')
    expect(html).toContain('href="/refund"')
    expect(html).toContain('href="/privacy"')
  })

  it('7. trialing with currentPeriodEnd=null: shows first-packet boundary and paid plans', () => {
    const subscription: SubscriptionView = {
      id: 'sub-beta-1', childId: 'child-123', status: 'trialing', planCode: 'beta_monthly', billingInterval: null,
      priceTwd: null, currentPeriodEnd: null, cancelAtPeriodEnd: false,
    }
    const html = renderToStaticMarkup(
      <ChildSubscription child={mockChild} subscription={subscription} onSubscribe={vi.fn()} onCancel={vi.fn()} />
    )
    expect(html).toContain('首份教材免費體驗')
    expect(html).toContain('目前正在免費體驗第一份專屬教材；第二份起需有效訂閱，可於下方選擇月繳或年繳方案。')
    expect(html).toContain('年繳 NT$2,190')
    expect(html).toContain('月繳 NT$299')
  })

  it('8. PaymentReview renders structured receipt schedule, total, consent box, and secondary back button', () => {
    const html = renderToStaticMarkup(
      <PaymentReview
        name="小明"
        plan="monthly"
        date="2026-12-27"
        onBack={vi.fn()}
        onConfirm={vi.fn()}
      />
    )
    expect(html).toContain('payment-review-grid')
    expect(html).toContain('payment-receipt-card')
    expect(html).toContain('payment-confirm-card')
    expect(html).toContain('小明的月繳方案')
    expect(html).toContain('今天付款')
    expect(html).toContain('第 2 期')
    expect(html).toContain('第 3 期')
    expect(html).toContain('合計 NT$897')
    expect(html).toContain('下載付款明細')
    expect(html).toContain('確認並前往藍新支付 NT$299')
    expect(html).toContain('button button-secondary payment-back-button')
    expect(html).toContain('返回選擇方案')
  })
})

it('offers a new term only in the last 14 days with no future charges', () => {
  const show = (days: number, stopped = true) => renderToStaticMarkup(
    <ChildSubscription child={mockChild} onSubscribe={vi.fn()} onCancel={vi.fn()} subscription={{
      id: 'sub', childId: mockChild.id, status: 'active', provider: 'newebpay', orderId: 'PBfixture',
      planCode: 'standard_monthly', billingInterval: 'month', priceTwd: 299,
      currentPeriodEnd: new Date(Date.now() + days * 86400000).toISOString(), cancelAtPeriodEnd: stopped,
    }} />,
  )
  expect(show(14)).toContain('提前續購')
  expect(show(15)).not.toContain('提前續購')
  expect(show(5, false)).not.toContain('提前續購')
  expect(show(-1)).not.toContain('提前續購')
})

it('keeps the expiry day across the three monthly payments', () => {
  const html = renderToStaticMarkup(<PaymentReview name="測試" plan="monthly" date="2027-04-04"
    start="2027-04-11T01:00:00Z" onBack={vi.fn()} onConfirm={vi.fn()} />)
  for (const day of ['04/11', '05/11', '06/11']) expect(html).toContain('2027/' + day)
  expect(html).not.toContain('今天付款')
  expect(html).toContain('前往藍新預約扣款')
})
