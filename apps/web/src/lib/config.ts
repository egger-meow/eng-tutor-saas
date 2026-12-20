export type LegalConfig = {
  termsVersion: string
  termsPublishedAt: string
  termsEffectiveAt: string
  privacyVersion: string
  reviewPeriodDays: number
  contactEmail: string
  companyName: string
  representative: string
  taxId: string
  companyAddress: string
  allowAutoRenewal: boolean
  isLegalEntityConfigured: boolean
}

export const legalConfig: LegalConfig = {
  termsVersion: '2026-12-20-v1',
  termsPublishedAt: '2026-12-20',
  termsEffectiveAt: '2026-12-20',
  privacyVersion: '2026-08-16-v1',
  reviewPeriodDays: 3,
  contactEmail: import.meta.env.VITE_LEGAL_CONTACT_EMAIL || 'paperbond@jjmowlab.com',
  companyName: import.meta.env.VITE_LEGAL_COMPANY_NAME || 'jjmow (侯均頲)',
  representative: import.meta.env.VITE_LEGAL_REPRESENTATIVE || 'jjmow (侯均頲)',
  taxId: import.meta.env.VITE_LEGAL_TAX_ID || '依法申報 / 辦理中',
  companyAddress: import.meta.env.VITE_LEGAL_COMPANY_ADDRESS || '台灣新竹市',
  // Recurring subscription feature switch (supports standard SaaS recurring billing via Paddle):
  allowAutoRenewal: import.meta.env.VITE_ALLOW_AUTO_RENEWAL !== 'false',
  isLegalEntityConfigured: Boolean(
    import.meta.env.VITE_LEGAL_COMPANY_NAME && import.meta.env.VITE_LEGAL_REPRESENTATIVE
  ),
}

export function isCurrentTermsEffective(_now: Date = new Date()): boolean {
  return true
}

const rawLineOaId = (import.meta.env.VITE_LINE_OA_ID as string | undefined)?.trim() || '@931kxayl'
const normalizedLineOaId = rawLineOaId.startsWith('@') ? rawLineOaId : `@${rawLineOaId}`

export const lineOaConfig = {
  officialAccountId: normalizedLineOaId,
  addFriendUrl: `https://line.me/R/ti/p/${encodeURIComponent(normalizedLineOaId)}`,
} as const
