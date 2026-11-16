import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const paths = [
  'apps/web/src/routes/BillingPage.tsx',
  'apps/web/src/components/billing/ChildSubscription.tsx',
] as const

describe('First-packet account copy trust boundary', () => {
  it.each(paths)('%s states the trial boundary without retired free-pilot offers', (path) => {
    const source = readFileSync(resolve(root, path), 'utf8')
    expect(source).toContain('第二份起需')
    expect(source).not.toContain('每週教材 NT$0')
    expect(source).not.toContain('🔥 前 100 位')
    expect(source).not.toContain('前 100 位學員')
  })
})
