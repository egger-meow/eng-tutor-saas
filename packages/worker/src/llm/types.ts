export type LlmProviderName = 'gemini' | 'openai'

export type AuthoringStageName =
  | 'topic_screen'
  | 'public_research'
  | 'packet_plan'
  | 'packet_plan_repair'
  | 'author'
  | 'author_repair'
  | 'independent_critic'

export type AuthoringRoleName =
  | 'planner'
  | 'research'
  | 'author'
  | 'critic'
  | 'repair'
  | 'vision'

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh'

export type LlmCallRequest = {
  stage: AuthoringStageName
  model: string
  prompt: string
  systemInstruction?: string
  webSearch: boolean
  expectJson: boolean
  thinkingLevel: ThinkingLevel
  maxOutputTokens: number
  timeoutMs: number
  maxRetries: number
}

export type AuthoringStageUsage = {
  stage: AuthoringStageName
  provider: LlmProviderName | 'codex'
  model: string
  thinkingLevel?: ThinkingLevel | string | null
  promptTokens?: number
  cachedPromptTokens?: number
  outputTokens?: number
  thoughtsTokens?: number
  toolUsePromptTokens?: number
  totalTokens?: number
  tokenCostUsd?: number
  groundingCostUsd?: number
  estimatedCostUsd?: number
  groundingQueries?: number
  latencyMs?: number
}

export type AuthoringStageResponse = {
  text: string
  usage?: AuthoringStageUsage
  groundingSources?: Array<{ uri: string; title?: string }>
}

export interface LlmProvider {
  readonly name: LlmProviderName
  generate(request: LlmCallRequest): Promise<AuthoringStageResponse>
}

export type AuthoringStageRequest = {
  stage: AuthoringStageName
  prompt: string
  systemInstruction?: string
  webSearch: boolean
  expectJson: boolean
  jobDir: string
  repoRoot: string
  round?: number
}

export interface AuthoringStageExecutor {
  readonly supportsPatchRepair?: boolean
  modelForStage(stage: AuthoringStageName): string | null
  executeStage(request: AuthoringStageRequest): Promise<AuthoringStageResponse>
}

export type JobUsageSummary = {
  calls: AuthoringStageUsage[]
  repairRounds: number
  groundingQueries: number
  totalPromptTokens: number
  totalCachedPromptTokens: number
  totalOutputTokens: number
  totalThoughtsTokens: number
  totalTokens: number
  tokenCostUsd: number
  groundingCostUsd: number
  totalEstimatedCostUsd: number
  estimatedCostUsd: number
  totalLatencyMs: number
}
