import { describe, expect, it } from 'vitest'
import {
  buildChildBindLineShareUrl,
  buildChildBindShareText,
  extractSixDigitBindCode,
  generateChildBindCode,
  generateChildLineAccessToken,
  hashChildBindCode,
  hashChildLineAccessToken,
} from './child-line-binding'
import {
  generateChildLineAccessToken as nodeGenerateChildLineAccessToken,
  hashChildLineAccessToken as nodeHashChildLineAccessToken,
} from '../../../packages/worker/src/line-push'

describe('child-line-binding shared helpers', () => {
  it('generates 6-digit bind codes and deterministic SHA-256 hashes', async () => {
    const codes = Array.from({ length: 10 }, () => generateChildBindCode())
    for (const code of codes) {
      expect(code).toMatch(/^\d{6}$/)
    }
    const hashA = await hashChildBindCode('482916')
    const hashB = await hashChildBindCode(' 482916 ')
    expect(hashA).toMatch(/^[0-9a-f]{64}$/)
    expect(hashA).toBe(hashB)
    expect(await hashChildBindCode('482917')).not.toBe(hashA)
  })

  it('extracts 6-digit bind codes including full-width digits and prefixes', () => {
    expect(extractSixDigitBindCode('482916')).toBe('482916')
    expect(extractSixDigitBindCode('482 916')).toBe('482916')
    expect(extractSixDigitBindCode('482-916')).toBe('482916')
    expect(extractSixDigitBindCode('４８２９１６')).toBe('482916')
    expect(extractSixDigitBindCode('綁定碼：482916')).toBe('482916')
    expect(extractSixDigitBindCode('綁定 001234')).toBe('001234')
    expect(extractSixDigitBindCode('12345')).toBeNull()
    expect(extractSixDigitBindCode('1234567')).toBeNull()
    expect(extractSixDigitBindCode('今天要寫什麼')).toBeNull()
  })

  it('matches Node worker HMAC-SHA256 token hashing byte-for-byte', async () => {
    const edgeToken = generateChildLineAccessToken()
    const nodeToken = nodeGenerateChildLineAccessToken()
    expect(edgeToken.length).toBeGreaterThanOrEqual(48)
    expect(nodeToken.length).toBeGreaterThanOrEqual(48)

    expect(await hashChildLineAccessToken(edgeToken)).toBe(nodeHashChildLineAccessToken(edgeToken))
    expect(await hashChildLineAccessToken(nodeToken)).toBe(nodeHashChildLineAccessToken(nodeToken))
  })

  it('builds clear parent-to-child LINE share copy and URL', () => {
    const text = buildChildBindShareText('小明', '482916')
    expect(text).toContain('小明')
    expect(text).toContain('482916')
    expect(text).toContain('我是小孩，要綁定帳號')
    expect(text).toContain('https://line.me/R/ti/p/%40931kxayl')

    const url = buildChildBindLineShareUrl('小明', '482916')
    expect(url.startsWith('https://line.me/R/msg/text/?')).toBe(true)
    expect(decodeURIComponent(url.split('?')[1] ?? '')).toBe(text)
  })
})
