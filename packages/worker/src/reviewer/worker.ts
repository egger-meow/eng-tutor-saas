import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseEnv } from 'node:util'
import { liveSettings, runOne } from './live.js'

async function main() {
  const args = process.argv.slice(2).filter(a => a !== '--')
  if (args.length !== 1 || !['--watch', '--drain'].includes(args[0])) throw new Error('MODE_REQUIRED')
  const env = { ...parseEnv(await readFile('.env', 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
    return ''
  })), ...process.env }
  const config = liveSettings(env)
  if (!config) {
    console.log('Reviewer disabled')
    return
  }
  const client = createClient(env.SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const { data, error } = await client.rpc(name, args)
    if (error) throw new Error('REVIEW_RPC_FAILED')
    return data
  }
  const watch = args[0] === '--watch'
  for (let i = 0; watch || i < 10; i++) {
    const state = await runOne(rpc, config)
    if (state === 'idle') {
      if (!watch) return
      await sleep(4000)
    } else {
      console.log('Reviewer', state)
      if (!watch && state === 'failed') process.exitCode = 1
    }
  }
}

main().catch(() => {
  console.error('Reviewer stopped. Check mode, credentials and database connectivity.')
  process.exitCode = 1
})
