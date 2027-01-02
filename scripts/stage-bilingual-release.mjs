// Prepare a local CLI workdir. No database writes. Run from the repository root.
import { execFileSync } from 'node:child_process'
import { existsSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
const git=(...args)=>execFileSync('git',args)
const project='ykzszjrqynrhgdhoeovo'
assert.equal(readFileSync('supabase/.temp/project-ref','utf8').trim(),project)
mkdirSync('.runtime',{recursive:true})
const dir=mkdtempSync(resolve('.runtime','bilingual-release-'))
mkdirSync(resolve(dir,'supabase/migrations'),{recursive:true})
for (const path of ['supabase/config.toml','supabase/templates','supabase/.temp/project-ref','supabase/.temp/pooler-url','supabase/.temp/postgres-version'])
  cpSync(path,resolve(dir,path),{recursive:true})
const ca='supabase/.temp/pgdelta/pgdelta-target-ca.crt'
if (existsSync(ca)) cpSync(ca, resolve(dir,ca))
const target='supabase/migrations/20270101141951_activate_rel_323_bilingual_headings.sql'
const files=git('ls-files','supabase/migrations').toString().trim().split('\n')
assert.equal(files.at(-1),target,'Only run from the committed 3.2.3 activation revision')
assert.equal(git('status','--porcelain','--','supabase/migrations').length,0,'Uncommitted migrations')
for (const path of files) {
  cpSync(path,resolve(dir,path))
}
// Both are ALREADY in production history. Never run them against a fresh database.
for (const name of ['20261231090000_school_directory_and_verification.sql','20261231100000_project_exam_serial_and_school_context.sql']){
  const path='supabase/migrations/'+name
  writeFileSync(resolve(dir,path),"do $$ begin raise exception 'Production history mismatch, abort'; end $$;")
}
console.log(dir)
