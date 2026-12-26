import { stripVTControlCharacters } from 'node:util'

// Interactive Supabase CLI returns a bare array. Agent sessions wrap it in { rows }.
export function cliRows(output, operation) {
  const clean = stripVTControlCharacters(output).trim()
  const start = clean.search(/^[ \t]*[\[{]/m)
  const end = Math.max(clean.lastIndexOf('}'), clean.lastIndexOf(']'))
  let result
  try {
    result = JSON.parse(clean.slice(start, end + 1))
  } catch { /* Never expose provider references in JSON parse errors. */ }
  const rows = Array.isArray(result) ? result : result?.rows
  if (!Array.isArray(rows)) throw new Error(operation + ': unexpected Supabase JSON')
  return rows
}
