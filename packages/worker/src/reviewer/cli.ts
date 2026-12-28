import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { buildPacketPlanningPrompt } from '../packet-planning.js'
import { afterSubmission } from './job.js'
import { openAiReviewer, settings } from './review.js'
import { sampleOutput, synthetic } from './sample.js'

async function main() {
  const args = process.argv.slice(2).filter(arg => arg !== '--')
  if (args.some(arg => !['--offline', '--fresh'].includes(arg))) {
    throw new Error('USAGE')
  }
  const offline = args.includes('--offline')
  const env = offline ? {} : parseEnv(await readFile('.env', 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
    return ''
  }))
  const config = settings(offline ? { REVIEWER_API_KEY: 'offline' } : { ...env, ...process.env })
  if (!config) {
    console.log('Reviewer 未啟用。請在根目錄 .env 填入 REVIEWER_API_KEY 並確認未設 REVIEWER_ENABLED=false。離線預覽用 pnpm reviewer:test --offline')
    return
  }
  const mock: typeof fetch = async () => Response.json({
    output: [{ content: [{ type: 'output_text', text: JSON.stringify(sampleOutput) }] }],
  })
  const provider = offline ? 'offline' : config.provider
  const evidence = structuredClone(synthetic)
  if (args.includes('--fresh')) {
    const id = 'demo-' + crypto.randomUUID()
    evidence.recentSubmissions[0].materialId = id
    for (const item of evidence.items) item.materialId = id
  }
  console.log('模擬交卷已完成。', offline ? '離線範例，未呼叫 API。' : provider + ' / ' + config.model)
  const job = await afterSubmission(evidence, {
    directory: '.runtime/reviewer', model: config.model, provider,
    generate: openAiReviewer(config, offline ? mock : fetch),
  })
  if (job.status !== 'completed') {
    console.error('分析未完成。', job.status === 'failed' ? job.code : job.status)
    process.exitCode = 1
    return
  }
  const { childZh, parentZh, quality, reviewerGuidance, ...usage } = job.result
  const prompt = buildPacketPlanningPrompt({
    learningMemory: { studentPerformanceEvidence: evidence, reviewerGuidance },
  }, '')
  if (!prompt.includes('reviewerGuidance')) throw new Error('PLANNER_PREVIEW')
  console.log(job.cached ? '使用上次結果，這次未呼叫 API。' : '分析完成。', job.path)
  console.log('\n孩子回饋\n' + childZh + '\n\n家長回饋\n' + parentZh)
  console.log('\n作答觀察', quality, '\n下週 Planner 收到的建議\n' + JSON.stringify(reviewerGuidance, null, 2))
  if (!offline) console.log('\n本份分析紀錄', JSON.stringify(usage, null, 2))
}

main().catch(error => {
  console.error(error instanceof Error && error.message === 'UNSUPPORTED_REVIEWER_PROVIDER'
    ? 'REVIEWER_PROVIDER 目前僅支援 openai。' : '請檢查 .env 和指令 pnpm reviewer:test [--offline] [--fresh]')
  process.exitCode = 1
})
