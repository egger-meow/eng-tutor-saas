import { z } from 'zod'
import { getAnonymousId } from './analytics'
import { emptyProfileDraft, type ProfileDraft } from './profile-form'

export type CheckupGradeStage = 'incoming_grade_7' | 'grade_7' | 'grade_8' | 'grade_9'

export const CHECKUP_GRADE_OPTIONS: ReadonlyArray<{
  value: CheckupGradeStage
  label: string
  hint: string
}> = [
  { value: 'incoming_grade_7', label: '小六升國一', hint: '準備銜接國中英文' },
  { value: 'grade_7', label: '國一', hint: '打穩基礎句型與單字' },
  { value: 'grade_8', label: '國二', hint: '練習時態變化與短文' },
  { value: 'grade_9', label: '國三', hint: '對齊會考閱讀與文法' },
]

export const CHECKUP_INTEREST_CHIPS: readonly string[] = [
  '籃球 / NBA',
  '動漫 / 漫畫',
  '電玩 / 科技',
  'K-POP / 音樂',
  '動物 / 科普',
  '旅遊 / 美食',
]

export const CheckupChoiceSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
})

export const CheckupPassageSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(1),
})

export const CheckupClientItemSchema = z.object({
  id: z.string().min(1),
  domain: z.enum(['vocabulary', 'grammar', 'reading']),
  domainLabelZh: z.string().min(1),
  skill: z.string().min(1),
  skillLabelZh: z.string().min(1),
  prompt: z.string().min(1),
  choices: z.array(CheckupChoiceSchema).min(2),
  passage: CheckupPassageSchema.nullable(),
})
export type CheckupClientItem = z.infer<typeof CheckupClientItemSchema>

export const CheckupStartResponseSchema = z.object({
  sessionToken: z.string().min(1),
  gradeStage: z.enum(['incoming_grade_7', 'grade_7', 'grade_8', 'grade_9']),
  totalItems: z.number().int().positive(),
  items: z.array(CheckupClientItemSchema).min(1),
})
export type CheckupStartResponse = z.infer<typeof CheckupStartResponseSchema>

export const CheckupDomainSummarySchema = z.object({
  domain: z.enum(['vocabulary', 'grammar', 'reading']),
  labelZh: z.string().min(1),
  correct: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  skipped: z.number().int().nonnegative(),
  status: z.enum(['secure', 'developing', 'needs_support']),
  statusLabelZh: z.string().min(1),
})

export const CheckupFocusSkillSchema = z.object({
  skill: z.string().min(1),
  skillLabelZh: z.string().min(1),
  domain: z.enum(['vocabulary', 'grammar', 'reading']),
  domainLabelZh: z.string().min(1),
  tipZh: z.string().min(1),
})

export const CheckupItemReviewSchema = z.object({
  itemId: z.string().min(1),
  order: z.number().int().positive(),
  domain: z.enum(['vocabulary', 'grammar', 'reading']),
  domainLabelZh: z.string().min(1),
  skill: z.string().min(1),
  skillLabelZh: z.string().min(1),
  prompt: z.string().min(1),
  choices: z.array(CheckupChoiceSchema),
  selectedChoiceId: z.string().nullable(),
  selectedChoiceText: z.string().nullable(),
  correctChoiceId: z.string().min(1),
  correctChoiceText: z.string().min(1),
  isCorrect: z.boolean(),
  skipped: z.boolean(),
})

export const CheckupResultSummarySchema = z.object({
  gradeStage: z.enum(['incoming_grade_7', 'grade_7', 'grade_8', 'grade_9']),
  gradeStageLabelZh: z.string().min(1),
  totalItems: z.number().int().positive(),
  correctCount: z.number().int().nonnegative(),
  skippedCount: z.number().int().nonnegative(),
  overallHeadlineZh: z.string().min(1),
  overallSummaryZh: z.string().min(1),
  domainSummaries: z.array(CheckupDomainSummarySchema),
  focusSkills: z.array(CheckupFocusSkillSchema),
  itemReviews: z.array(CheckupItemReviewSchema),
  suggestedProfilePatch: z.object({
    grade: z.number().int().min(7).max(9),
    gradeStage: z.enum(['incoming_grade_7', 'grade_7', 'grade_8', 'grade_9']),
    baselineLevel: z.enum(['needs-support', 'developing', 'on-level', 'advanced']),
    vocabularyLevel: z.enum(['needs-support', 'developing', 'on-level', 'advanced']),
    grammarLevel: z.enum(['needs-support', 'developing', 'on-level', 'advanced']),
    readingLevel: z.enum(['needs-support', 'developing', 'on-level', 'advanced']),
    knownWeaknesses: z.string(),
  }),
})
export type CheckupResultSummary = z.infer<typeof CheckupResultSummarySchema>

export type CheckupAnswerInput = {
  itemId: string
  choiceId: string | null
  skipped?: boolean
}

export type PersistedCheckupProgress = {
  sessionToken: string
  gradeStage: CheckupGradeStage
  items: CheckupClientItem[]
  currentIndex: number
  answers: Record<string, CheckupAnswerInput>
  result: CheckupResultSummary | null
}

const STORAGE_KEY = 'paper-english:public-checkup-state'

export function readPersistedCheckup(): PersistedCheckupProgress | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = z.object({
      sessionToken: z.string().min(1),
      gradeStage: CheckupStartResponseSchema.shape.gradeStage,
      items: CheckupStartResponseSchema.shape.items,
      currentIndex: z.number().int().nonnegative(),
      answers: z.record(z.string(), z.object({
        itemId: z.string(), choiceId: z.string().nullable(), skipped: z.boolean().optional(),
      })),
      result: CheckupResultSummarySchema.nullable(),
    }).safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export function savePersistedCheckup(state: PersistedCheckupProgress | null): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return
    if (!state) {
      window.sessionStorage.removeItem(STORAGE_KEY)
      return
    }
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {}
}

function getEndpointUrl(): string {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
  if (!supabaseUrl) {
    throw new Error('server_not_configured')
  }
  return `${supabaseUrl.replace(/\/$/, '')}/functions/v1/public-checkup`
}

function getRequestHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
  }
  const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY
  if (anonKey) {
    headers.apikey = anonKey
  }
  return headers
}

export async function startPublicCheckup(gradeStage: CheckupGradeStage): Promise<CheckupStartResponse> {
  const response = await fetch(getEndpointUrl(), {
    method: 'POST',
    headers: getRequestHeaders(),
    body: JSON.stringify({
      action: 'start',
      gradeStage,
      anonymousId: getAnonymousId(),
    }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'checkup_start_failed')
  }
  return CheckupStartResponseSchema.parse(data)
}

export async function submitPublicCheckup(
  sessionToken: string,
  responses: CheckupAnswerInput[],
): Promise<CheckupResultSummary> {
  const response = await fetch(getEndpointUrl(), {
    method: 'POST',
    headers: getRequestHeaders(),
    body: JSON.stringify({
      action: 'submit',
      sessionToken,
      responses,
    }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'checkup_submit_failed')
  }
  return CheckupResultSummarySchema.parse(data.result)
}

export function buildProfileDraftFromCheckup(
  result: CheckupResultSummary,
  nickname: string,
  selectedInterests: string[],
): ProfileDraft {
  const cleanInterests = Array.from(
    new Set(selectedInterests.map((item) => item.trim()).filter(Boolean)),
  ).slice(0, 6)

  return {
    ...emptyProfileDraft,
    displayName: nickname.trim().slice(0, 80),
    grade: result.suggestedProfilePatch.grade,
    gradeStage: result.suggestedProfilePatch.gradeStage,
    baselineLevel: result.suggestedProfilePatch.baselineLevel,
    vocabularyLevel: result.suggestedProfilePatch.vocabularyLevel,
    grammarLevel: result.suggestedProfilePatch.grammarLevel,
    readingLevel: result.suggestedProfilePatch.readingLevel,
    interests: cleanInterests,
    knownWeaknesses: result.suggestedProfilePatch.knownWeaknesses,
    weeklyMinutes: 90,
  }
}

export function buildCheckupShareUrl(origin?: string): string {
  const base = (
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://paperbond.jjmowlab.com')
  ).replace(/\/$/, '')
  return `${base}/checkup?utm_source=checkup_share&utm_medium=referral`
}

export function buildCheckupShareText(shareUrl: string): string {
  return `一起試試「3 分鐘國中英文弱點體檢」！免登入，做完 8 題就能看看單字、文法和閱讀可以先練哪裡。\n${shareUrl}`
}

export function buildLineShareUrl(text: string): string {
  return `https://line.me/R/msg/text/?${encodeURIComponent(text)}`
}
