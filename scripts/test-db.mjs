import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const container = process.env.LOCAL_SUPABASE_TEST_CONTAINER ?? 'supabase_db_eng-tutor-saas'
if (!/^supabase_db_eng-tutor-(saas|robustness-replay|desk-audit|billing-ci)$/.test(container)) throw new Error('Only approved local test containers are supported')

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

run('docker', ['cp', resolve('supabase/tests/material-pdf.sql'), `${container}:/tmp/eng-tutor-material-pdf.sql`])
run('docker', ['exec', container, 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres', '-f', '/tmp/eng-tutor-material-pdf.sql'])

for (const file of ['fixed-term-billing.sql', 'first-packet-trial.sql', 'golden-week1-instant-library.sql', 'followup-week-and-retry-cap.sql', 'test-mode-lifecycle.sql', 'internal-test-next-material.sql', 'robustness-followup.sql', 'smoke.sql', 'p2-robustness-repairs.sql', 'diversity-format-memory.sql', 'diversity-release-compatibility.sql', 'prompt-patch-release-compatibility.sql', 'illustration-release.sql', 'assessment-foundation.sql', 'assessment-conformance.sql', 'assessment-curated-rpcs.sql', 'assessment-projection.sql', 'assessment-generation-context.sql', 'assessment-retake-lifecycle.sql', 'assessment-single-active-and-concurrency.sql', 'authoring-unsubmitted-leases.sql', 'authoring-batch-cap.sql', 'student-material-projection.sql', 'material-learning-navigation.sql', 'parent-material-evidence-summary.sql', 'material-learning-checkins.sql', 'line-auth-and-messaging.sql', 'goal35_serial_mini_series.sql', 'material-pdf-production-readback.sql', 'student-performance-production-readback.sql', 'child-study-desk.sql']) {
  const source = resolve('supabase/tests', file)
  const destination = `/tmp/eng-tutor-${file}`
  run('docker', ['cp', source, `${container}:${destination}`])
  run('docker', ['exec', container, 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres', '-f', destination])
}

const tap = spawnSync('docker', ['exec', '-i', container, 'psql', '-XAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], {
  encoding: 'utf8', input: readFileSync('supabase/tests/public-checkup.sql', 'utf8'),
})
if (tap.error) throw tap.error
process.stdout.write(tap.stdout)
process.stderr.write(tap.stderr)
if (tap.status !== 0 || /^not ok/m.test(tap.stdout) || !/^1\.\.6$/m.test(tap.stdout) || tap.stdout.match(/^ok /gm)?.length !== 6) {
  throw Error('Public checkup pgTAP tests failed')
}
