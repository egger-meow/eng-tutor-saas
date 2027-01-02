// Run from the repository root. Only the isolated temporary output is damaged.
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, dirname } from 'node:path'

const root = resolve('output/pdf')
mkdirSync(root,{recursive:true})
const temp = mkdtempSync(resolve(root,'recovery-'))
const slug='g7-standard-steph-curry-arc-v3-r4-m90'
const dir=resolve(temp,'output/pdf/bilingual-r4',slug)
const checkpoint=resolve(dir,'inspection.json')
const inspect=()=>JSON.parse(readFileSync(checkpoint,'utf8'))
const run = status => {
  const log = execFileSync(process.execPath,['--import',import.meta.resolve('tsx'),
    resolve('scripts/prepare-bilingual-editions.mts'),'--render','--slug='+slug],
    {cwd:temp,encoding:'utf8',env:{...process.env,INIT_CWD:process.cwd()}})
  assert.deepEqual(JSON.parse(log.trim().split('\n').at(-1)),{[status]:1})
}
try {
  for(const file of ['docs/golden-week1-r3-tracker.json','pnpm-lock.yaml','packages/worker/src/golden-week1-library.ts',
    'scripts/prepare-bilingual-editions.mts','packages/pdf/src','packages/generator/src']){
    const to=resolve(temp,file)
    mkdirSync(dirname(to),{recursive:true})
    cpSync(file,to,{recursive:true})
  }
  run('rendered')
  const first=inspect()
  const time=statSync(checkpoint).mtimeMs
  run('reused')
  assert.equal(statSync(checkpoint).mtimeMs,time)
  assert.deepEqual(inspect(),first)
  writeFileSync(resolve(dir,'student.pdf'),'truncated')
  run('rendered')
  assert.equal(inspect().contentSha256,first.contentSha256)
  for(const key of Object.keys(first.inspection)){
    if(first.inspection[key]?.pageTexts) assert.deepEqual(inspect().inspection[key].pageTexts,first.inspection[key].pageTexts)
  }
  assert.ok(first.inspection.student.pageTexts.length)
  writeFileSync(checkpoint,'{')
  run('rendered')
  run('reused')
  console.log('PASS repeated run, truncated PDF, interrupted checkpoint and stable page text')
} finally {
  if(dirname(temp)===root) rmSync(temp,{recursive:true,force:true})
}
