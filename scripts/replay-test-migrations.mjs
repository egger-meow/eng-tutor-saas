// Replay on a fresh, disposable local stack only. Each file needs one transaction
// (including LOCK TABLE). Exercise release-specific assertions at their actual
// schema checkpoints, before later migrations supersede those contracts.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'

const container = process.env.LOCAL_SUPABASE_TEST_CONTAINER ?? 'supabase_db_eng-tutor-saas'
if (!/^supabase_db_eng-tutor-(saas|desk-audit|billing-ci)$/.test(container)) throw Error('Local stacks only')
const checks = new Map([
  ['20260906093312', 'curriculum_schema_250_bridge.sql'],
  ['20260909181131', 'authoring_bundle_hash_erratum.sql'],
])
const commands = [`do $$ begin if to_regclass('public.profiles') is not null then
  raise exception 'Expected an empty local stack'; end if; end; $$;`, 'set role postgres;']
for (const file of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort()) {
  // The storage service owns storage.objects. Use the local administrator
  // solely for its two policy comments, retaining postgres as schema owner.
  const sql = readFileSync('supabase/migrations/' + file,'utf8').replace(/^\uFEFF/,'')
    .replace(/^comment on policy weekly_materials_owner_select on storage\.objects is\s*'[^']*';/gmi,
      'reset role;\n$&\nset role postgres;')
  commands.push('\\echo ' + file,'begin;',sql,'commit;')
  const check = checks.get(file.slice(0,14))
  if (check) {
    commands.push('\\echo ' + check, readFileSync('supabase/tests/' + check,'utf8'))
    checks.delete(file.slice(0,14))
  }
}
if (checks.size) throw Error('Missing migration checkpoints')
commands.push("notify pgrst, 'reload schema';")
execFileSync('docker', ['exec','-i',container,'psql','-Xq','-v','ON_ERROR_STOP=1','-U','supabase_admin','-d','postgres'],
  // Earlier migrations match pg_get_functiondef against LF-delimited SQL.
  {input:commands.join('\n').replaceAll('\r\n','\n'), stdio:['pipe','inherit','inherit']})
