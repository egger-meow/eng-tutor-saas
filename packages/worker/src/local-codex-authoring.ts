import { spawn } from 'node:child_process'
import { hostname, tmpdir } from 'node:os'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  authorSingleClaim,
  authoringPrompt,
  buildAuthoringPresentation,
  buildIndependentCriticPrompt,
  buildPrivatePlanningCapsule,
  cleanupRuntime,
  contextIdentity,
  defaultRepoRoot,
  extractFailureCode,
  extractTargetIdsForHistory,
  measurePromptInput,
  parseCriticVerdict,
  planningPrompt,
  prepareAuthoringBundleWithPrecedents,
  releaseConfirmedUnsubmitted,
  researchPrompt,
  submitClaimedPackage,
  unwrapRpc,
  validateAuthoredPackage,
  validatePublicResearchBrief,
  type ContextPresentationMetric,
  type CriticVerdict,
  type CriticVerdictFinding,
} from './authoring-pipeline.js'
import type { AuthoringStageExecutor, AuthoringStageRequest, AuthoringStageResponse } from './llm/types.js'
import type { WorkerClient } from './pipeline.js'

export {
  authoringPrompt,
  buildAuthoringPresentation,
  buildIndependentCriticPrompt,
  buildPrivatePlanningCapsule,
  defaultRepoRoot,
  extractTargetIdsForHistory,
  measurePromptInput,
  parseCriticVerdict,
  planningPrompt,
  prepareAuthoringBundleWithPrecedents,
  researchPrompt,
  validateAuthoredPackage,
  validatePublicResearchBrief,
  type CriticVerdict,
  type CriticVerdictFinding,
}

export interface LocalCodexConfig {
  model: string | null
  reasoning: string | null
}

export function resolveLocalCodexConfig(env: NodeJS.ProcessEnv = process.env): LocalCodexConfig {
  const model = env.PAPERBOND_CODEX_MODEL?.trim() || null
  const reasoning = env.PAPERBOND_CODEX_REASONING?.trim() || null
  return { model, reasoning }
}

export function buildCodexExecArgs(config: LocalCodexConfig, extraArgs: string[]): string[] {
  const args = ['exec']
  if (config.model) args.push('--model', config.model)
  if (config.reasoning) args.push('-c', `model_reasoning_effort="${config.reasoning}"`)
  return [...args, ...extraArgs]
}

export const MINIMUM_CODEX_VERSION = '0.144.0'
export const LOCAL_AUTHORING_WORKER_PREFIX = 'local-codex'
const LOCAL_WORKER_ID_PATTERN = /^[a-zA-Z0-9._:-]{1,80}$/u
const PRIVATE_CODEX_CONFIG = 'web_search="disabled"'
const PUBLIC_RESEARCH_CODEX_CONFIG = 'web_search="live"'

export function resolveLocalAuthoringWorkerId(
  explicitWorkerId?: string | null,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const candidate = explicitWorkerId?.trim()
    || env.PAPERBOND_LOCAL_WORKER_ID?.trim()
    || `${LOCAL_AUTHORING_WORKER_PREFIX}-${hostname().toLowerCase().replace(/[^a-z0-9-]/gu, '-')}`
  if (!LOCAL_WORKER_ID_PATTERN.test(candidate)) {
    throw new Error('INVALID_LOCAL_WORKER_ID')
  }
  return candidate
}

export function stableCodexExecutable(environment: NodeJS.ProcessEnv = process.env): string {
  if (process.platform !== 'win32') return 'codex'
  const appData = environment.APPDATA
  if (!appData) throw new Error('STABLE_CODEX_CLI_NOT_FOUND: APPDATA is unavailable')
  return resolve(
    appData,
    'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe',
  )
}

type ClaimBatch = {
  bridgeVersion: string
  claimed: Array<Record<string, unknown>>
  claimedCount: number
  normalCapacity: number | null
  mandatoryCapacityOverride: boolean
  oldestOutstandingDeadline: string | null
}

type ProcessRunner = (file: string, args: string[], options?: { cwd?: string; input?: string }) => Promise<{ stdout: string; stderr: string }>

/** Runtime/authentication paths only. Authoring subprocesses never inherit worker credentials. */
export function codexProcessEnvironment(environment: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const allowed = new Set([
    'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'HOME', 'USERPROFILE',
    'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'TMPDIR', 'CODEX_HOME',
    'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY',
    'SSL_CERT_FILE', 'SSL_CERT_DIR', 'NODE_EXTRA_CA_CERTS', 'LANG', 'LC_ALL', 'TERM',
  ])
  return Object.fromEntries(Object.entries(environment).filter(([key]) => allowed.has(key.toUpperCase())))
}

const runProcess: ProcessRunner = (file, args, options = {}) => new Promise((resolvePromise, reject) => {
  const child = spawn(file, args, { cwd: options.cwd, env: codexProcessEnvironment(), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  let stdout = ''
  let stderr = ''
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', (chunk: string) => { stdout += chunk })
  child.stderr.on('data', (chunk: string) => { stderr += chunk })
  child.on('error', () => reject(new Error('LOCAL_PROCESS_START_FAILED')))
  child.on('close', (code) => {
    if (code === 0) resolvePromise({ stdout, stderr })
    else reject(new Error(`LOCAL_PROCESS_FAILED:${code ?? 'unknown'}`))
  })
  child.stdin.end(options.input ?? '')
})

export type LocalAuthoringSummary = {
  workerId: string
  gitSha: string
  codexVersion: string
  model: string | null
  reasoning: string | null
  claimed: number
  submitted: number
  recovered: number
  failed: number
  mandatoryCapacityOverride: boolean
  oldestOutstandingDeadline: string | null
  jobs: Array<{ jobId: string; status: string; errorCode?: string; contextPresentations?: ContextPresentationMetric[] }>
}

function parseVersion(text: string): [number, number, number] {
  const match = text.match(/(\d+)\.(\d+)\.(\d+)/u)
  if (!match) throw new Error('CODEX_VERSION_UNRECOGNIZED')
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function versionAtLeast(actual: string, minimum: string): boolean {
  const left = parseVersion(actual)
  const right = parseVersion(minimum)
  return left[0] > right[0] || (left[0] === right[0] && (left[1] > right[1] || (left[1] === right[1] && left[2] >= right[2])))
}

export async function verifyCodexCli(run: ProcessRunner = runProcess): Promise<{ version: string; executable: string }> {
  const executable = stableCodexExecutable()
  const versionResult = await run(executable, ['--version'])
  const version = versionResult.stdout.trim()
  if (!versionAtLeast(version, MINIMUM_CODEX_VERSION)) {
    throw new Error(`CODEX_VERSION_UNSUPPORTED: require >= ${MINIMUM_CODEX_VERSION}, found ${version}`)
  }
  const help = await run(executable, ['exec', '--help'])
  for (const flag of ['--ephemeral', '--model', '--config', '--sandbox', '--ignore-user-config', '--skip-git-repo-check', '--output-last-message']) {
    if (!help.stdout.includes(flag)) throw new Error(`CODEX_EXEC_UNSUPPORTED: missing ${flag}`)
  }
  const auth = await run(executable, ['login', 'status'])
  if (!/Logged in using ChatGPT/iu.test(`${auth.stdout}\n${auth.stderr}`)) {
    throw new Error('CODEX_CHATGPT_AUTH_REQUIRED: run codex login and choose ChatGPT; API-key authentication is not accepted')
  }
  return { version, executable }
}

export function createCodexStageExecutor(
  codexExecutable: string,
  execute: ProcessRunner,
  codexConfig: LocalCodexConfig = resolveLocalCodexConfig(),
): AuthoringStageExecutor {
  return {
    modelForStage() {
      return codexConfig.model
    },
    async executeStage(request: AuthoringStageRequest): Promise<AuthoringStageResponse> {
      const startedAt = Date.now()
      const codexFlagConfig = request.webSearch ? PUBLIC_RESEARCH_CODEX_CONFIG : PRIVATE_CODEX_CONFIG
      const round = request.round ?? 0
      const fullInput = request.systemInstruction ? `${request.systemInstruction}\n${request.prompt}` : request.prompt

      if (request.stage === 'topic_screen' || request.stage === 'public_research' || request.stage === 'packet_plan' || request.stage === 'packet_plan_repair') {
        const prefix = request.stage === 'topic_screen'
          ? 'paper-english-private-plan-'
          : request.stage === 'public_research'
            ? 'paper-english-public-research-'
            : 'paper-english-packet-plan-'
        const filename = request.stage === 'topic_screen'
          ? 'research-brief.json'
          : request.stage === 'public_research'
            ? 'grounding.md'
            : `packet-plan-${round}.json`
        const stageDir = await mkdtemp(resolve(tmpdir(), prefix))
        try {
          const outPath = resolve(stageDir, filename)
          const extraArgs = [
            '--ephemeral',
            '--config', codexFlagConfig,
            '--sandbox', 'read-only', '--ignore-user-config', '--ignore-rules',
            ...(request.stage === 'topic_screen' || request.stage === 'public_research' ? ['--skip-git-repo-check'] : []),
            '--color', 'never',
            '--output-last-message', outPath,
            '-',
          ]
          await execute(codexExecutable, buildCodexExecArgs(codexConfig, extraArgs), {
            cwd: stageDir,
            input: fullInput,
          })
          return {
            text: await readFile(outPath, 'utf8'),
            usage: {
              stage: request.stage,
              provider: 'codex',
              model: codexConfig.model ?? 'codex-default',
              thinkingLevel: codexConfig.reasoning,
              latencyMs: Date.now() - startedAt,
            },
          }
        } finally {
          await rm(stageDir, { recursive: true, force: true })
        }
      }

      const outPath = request.stage === 'independent_critic'
        ? resolve(request.jobDir, `critic-${round}.json`)
        : resolve(request.jobDir, `package-${round}.json`)
      await execute(codexExecutable, buildCodexExecArgs(codexConfig, [
        '--ephemeral',
        '--config', codexFlagConfig,
        '--sandbox', 'read-only', '--ignore-user-config', '--ignore-rules', '--color', 'never',
        '--output-last-message', outPath,
        '-',
      ]), {
        cwd: request.repoRoot,
        input: fullInput,
      })
      return {
        text: await readFile(outPath, 'utf8'),
        usage: {
          stage: request.stage,
          provider: 'codex',
          model: codexConfig.model ?? 'codex-default',
          thinkingLevel: codexConfig.reasoning,
          latencyMs: Date.now() - startedAt,
        },
      }
    },
  }
}

export async function runLocalCodexAuthoringBatch(
  client: WorkerClient,
  repoRoot = defaultRepoRoot(),
  run: ProcessRunner = runProcess,
  options: { workerId?: string } = {},
): Promise<LocalAuthoringSummary> {
  const preflight = await verifyCodexCli(run)
  const git = await run('git', ['rev-parse', 'HEAD'], { cwd: repoRoot })
  const gitSha = git.stdout.trim()
  if (!/^[a-f0-9]{40}$/u.test(gitSha)) throw new Error('GIT_SHA_UNAVAILABLE')
  await stat(resolve(repoRoot, 'packages/generator/bundles/production-authoring-bundle.md'))
  const runtimeRoot = resolve(repoRoot, '.runtime/private-generation')
  await cleanupRuntime(runtimeRoot)
  const workerId = resolveLocalAuthoringWorkerId(options.workerId)
  const claim = unwrapRpc(await client.rpc('worker_claim_local_authoring_batch', { worker_id: workerId }), 'claim local authoring batch') as ClaimBatch
  const codexConfig = resolveLocalCodexConfig()
  const executor = createCodexStageExecutor(preflight.executable, run, codexConfig)
  const summary: LocalAuthoringSummary = {
    workerId, gitSha, codexVersion: preflight.version, model: codexConfig.model, reasoning: codexConfig.reasoning,
    claimed: claim.claimed.length, submitted: 0, recovered: 0, failed: 0,
    mandatoryCapacityOverride: claim.mandatoryCapacityOverride,
    oldestOutstandingDeadline: claim.oldestOutstandingDeadline,
    jobs: [],
  }
  for (const context of claim.claimed) {
    const { jobId } = contextIdentity(context)
    const jobDir = resolve(runtimeRoot, jobId)
    const contextPresentations: ContextPresentationMetric[] = []
    try {
      const pkg = await authorSingleClaim({
        repoRoot,
        context,
        executor,
        client,
        workerId,
        sourceRevision: gitSha,
        contextPresentations,
      })
      const submitStatus = await submitClaimedPackage(client, jobId, workerId, pkg)
      if (submitStatus === 'SUBMITTED_RECOVERED') {
        summary.recovered += 1
      } else {
        summary.submitted += 1
      }
      summary.jobs.push({ jobId, status: submitStatus, contextPresentations })
      await rm(jobDir, { recursive: true, force: true })
    } catch (error) {
      const code = extractFailureCode(error, 'LOCAL_AUTHORING_FAILED')
      try { await releaseConfirmedUnsubmitted(client, jobId, workerId, code) } catch {}
      summary.failed += 1
      summary.jobs.push({ jobId, status: 'FAILED_RELEASED', errorCode: code, contextPresentations })
      await rm(jobDir, { recursive: true, force: true })
    }
  }
  return summary
}
