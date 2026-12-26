import { expect, it } from 'vitest'
import { cliRows } from './newebpay-cli-rows.mjs'

it('preserves all rows from interactive and agent Supabase CLI output', () => {
  for (const rows of [[], [{ receipts: 0 }], [{ id: 1 }, { id: 2 }]]) {
    for (const output of [rows, { boundary: 'test', rows }]) {
      expect(cliRows('notice\r\n' + JSON.stringify(output, null, 2) + '\r\n', 'probe')).toEqual(rows)
    }
  }
})

it('does not expose private fields in malformed CLI output', () => {
  expect(() => cliRows('[{"notify_key":"private"}', 'probe'))
    .toThrow(/^probe: unexpected Supabase JSON$/)
})
