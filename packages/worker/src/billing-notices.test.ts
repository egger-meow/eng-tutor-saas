import { afterEach, expect, it, vi } from 'vitest'
import { dispatchBillingNotices, noticeText } from './billing-notices.js'

const row = { id: 'receipt', child: 'kid', name: '<img>', days: 7, expiry: '2027/03/02 12:30',
  email: 'parent@example.invalid', line: null, lessons: 3, reviews: 1 }

afterEach(() => { vi.unstubAllGlobals() })

it('reports actual submissions only on D-7 and escapes the child name in email', async () => {
  const rpc = vi.fn().mockResolvedValueOnce({ data: row }).mockResolvedValue({ data: null })
  const send = vi.fn().mockResolvedValue({})
  expect(await dispatchBillingNotices({ rpc }, { send }, 'sender', undefined, 2)).toEqual({ sent: 1, failed: 0 })
  const html = send.mock.calls[0][0].html
  expect(html).toContain('&lt;img&gt;')
  expect(html).toContain('3 份主課、1 份複習')
  expect(html).toContain('href="https://paperbond.jjmowlab.com/billing?childId=kid"')
  expect(noticeText({ ...row, days: -7 })).not.toContain('主課')
  expect(rpc).toHaveBeenCalledWith('finish_billing_notice', { p_id: row.id, p_sent: true })
})

it('sends solely to the parent binding, never emails after an uncertain LINE response', async () => {
  const rpc = vi.fn().mockResolvedValueOnce({ data: { ...row, line: 'parent' } }).mockResolvedValue({ data: null })
  const send = vi.fn()
  const push = vi.fn().mockRejectedValue(new Error('timeout'))
  vi.stubGlobal('fetch', push)
  expect(await dispatchBillingNotices({ rpc }, { send }, 'sender', 'synthetic', 5)).toEqual({ sent: 0, failed: 1 })
  expect(JSON.parse(push.mock.calls[0][1].body).to).toBe('parent')
  expect(send).not.toHaveBeenCalled()
  expect(rpc).toHaveBeenCalledWith('finish_billing_notice', { p_id: row.id, p_sent: false })
})
