import { execFileSync } from 'node:child_process'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
const [base, head = 'HEAD'] = process.argv.slice(2)
if (!base) throw new Error('Expected a base revision')

// Exclude ordinary packets, historical exam data, tests and generated bundles before reading diffs.
const roots = ['apps/web/src', 'packages/generator/src', 'packages/generator/prompts',
  'packages/generator/curriculum', 'packages/worker/src', 'packages/pdf/src', 'supabase/functions',
  'scripts/test-question-tools.mjs']
const files = git('diff', '--name-only', '-z', '--no-renames', '--diff-filter=AM', base, head, '--', ...roots)
  .split('\0').filter(Boolean)

function changed(path) {
  if (/\.(test|spec)\.|\/(__tests__|fixtures|bundles)\//.test(path)) return false
  if (/\/(QuestionRenderer|QuestionTools|question-tools|use-letter-drag|question-renderer|test-question-tools)\.|\/(question[-_]?templates?|response[-_]?layouts?)([./-]|$)/i.test(path)) return true

  // Catch edits inside nested schema declarations even if only a number changed.
  if (path.endsWith('/curriculum-package-schema.ts')) {
    if (!git('ls-tree', '--name-only', base, '--', path)) return true
    const contract = rev => git('show', rev + ':' + path).match(/export const ResponseGridCellSchema[\s\S]*?export const QuestionV25Schema[^\n]*/)?.[0]
    const after = contract(head)
    if (!after || after !== contract(base)) return true
  }
  const patch = git('diff', '--no-renames', '-U0', base, head, '--', path)
  return patch.split('\n').some(line => /^[+-]/.test(line) &&
    /@question-template|response[-_ ]?layout|responseUnitId|itemType|writingLines|question[-_ ]?(template|layout|schema)|SequenceItemSchema|ResponseGridCell|題型模板|作答版型/i.test(line))
}

const hit = files.find(changed)
if (hit) console.error('Question template change:', hit)
console.log('run=' + Boolean(hit))
