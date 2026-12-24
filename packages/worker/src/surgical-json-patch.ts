export type JsonPatchOp = {
  op: 'add' | 'replace' | 'remove'
  path: string
  value?: unknown
}

export type SurgicalPatchEnvelope = {
  mode: 'patch'
  operations: JsonPatchOp[]
}

const IMMUTABLE_PATCH_PATHS = [
  '/metadata/jobId',
  '/metadata/childId',
  '/metadata/inputFingerprint',
  '/metadata/grade',
  '/metadata/gradeStage',
] as const

function isPlainRecord(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function decodePointerTokens(pointer: string): string[] {
  if (typeof pointer !== 'string' || !pointer.startsWith('/')) {
    throw new Error(`SURGICAL_PATCH_INVALID_PATH: '${String(pointer)}' must start with '/'`)
  }
  return pointer
    .slice(1)
    .split('/')
    .map((segment) => segment.replace(/~1/gu, '/').replace(/~0/gu, '~'))
}

function assertMutablePath(pointer: string): void {
  if (
    pointer === '' ||
    pointer === '/' ||
    pointer === '/metadata' ||
    IMMUTABLE_PATCH_PATHS.some((imm) => pointer === imm || pointer.startsWith(`${imm}/`))
  ) {
    throw new Error(`SURGICAL_PATCH_IMMUTABLE_PATH: refusing operation on '${pointer}'`)
  }
}

function parseArrayIndex(token: string, length: number, allowEnd = false): number {
  if (allowEnd && token === '-') return length
  if (!/^(?:0|[1-9]\d*)$/u.test(token)) {
    throw new Error(`SURGICAL_PATCH_INVALID_INDEX: '${token}'`)
  }
  const index = Number(token)
  const max = allowEnd ? length : length - 1
  if (index < 0 || index > max) {
    throw new Error(`SURGICAL_PATCH_INDEX_OUT_OF_RANGE: ${index} (length=${length})`)
  }
  return index
}

function resolveParentContainer(root: Record<string, any>, tokens: string[]): { parent: any; lastToken: string } {
  if (tokens.length === 0) {
    throw new Error('SURGICAL_PATCH_INVALID_PATH: empty pointer')
  }
  let current: any = root
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const token = tokens[i]!
    if (Array.isArray(current)) {
      const idx = parseArrayIndex(token, current.length, false)
      current = current[idx]
    } else if (isPlainRecord(current)) {
      if (!(token in current)) {
        throw new Error(`SURGICAL_PATCH_MISSING_PARENT: missing key '${token}'`)
      }
      current = current[token]
    } else {
      throw new Error(`SURGICAL_PATCH_NON_CONTAINER: cannot traverse through '${token}'`)
    }
  }
  return { parent: current, lastToken: tokens[tokens.length - 1]! }
}

function applySingleOp(root: Record<string, any>, op: JsonPatchOp): void {
  if (!op || typeof op !== 'object') {
    throw new Error('SURGICAL_PATCH_INVALID_OP: expected object')
  }
  if (op.op !== 'add' && op.op !== 'replace' && op.op !== 'remove') {
    throw new Error(`SURGICAL_PATCH_UNSUPPORTED_OP: '${String((op as any).op)}'`)
  }
  assertMutablePath(op.path)
  const tokens = decodePointerTokens(op.path)
  const { parent, lastToken } = resolveParentContainer(root, tokens)

  if (op.op === 'add') {
    if (!('value' in op)) {
      throw new Error(`SURGICAL_PATCH_MISSING_VALUE: add at '${op.path}'`)
    }
    if (Array.isArray(parent)) {
      const idx = parseArrayIndex(lastToken, parent.length, true)
      parent.splice(idx, 0, structuredClone(op.value))
      return
    }
    if (isPlainRecord(parent)) {
      parent[lastToken] = structuredClone(op.value)
      return
    }
    throw new Error(`SURGICAL_PATCH_NON_CONTAINER: cannot add at '${op.path}'`)
  }

  if (op.op === 'replace') {
    if (!('value' in op)) {
      throw new Error(`SURGICAL_PATCH_MISSING_VALUE: replace at '${op.path}'`)
    }
    if (Array.isArray(parent)) {
      const idx = parseArrayIndex(lastToken, parent.length, false)
      parent[idx] = structuredClone(op.value)
      return
    }
    if (isPlainRecord(parent)) {
      if (!(lastToken in parent)) {
        throw new Error(`SURGICAL_PATCH_MISSING_TARGET: replace target '${op.path}' does not exist`)
      }
      parent[lastToken] = structuredClone(op.value)
      return
    }
    throw new Error(`SURGICAL_PATCH_NON_CONTAINER: cannot replace at '${op.path}'`)
  }

  // op === 'remove'
  if (Array.isArray(parent)) {
    const idx = parseArrayIndex(lastToken, parent.length, false)
    parent.splice(idx, 1)
    return
  }
  if (isPlainRecord(parent)) {
    if (!(lastToken in parent)) {
      throw new Error(`SURGICAL_PATCH_MISSING_TARGET: remove target '${op.path}' does not exist`)
    }
    delete parent[lastToken]
    return
  }
  throw new Error(`SURGICAL_PATCH_NON_CONTAINER: cannot remove at '${op.path}'`)
}

export function applySurgicalJsonPatch(
  basePackage: Record<string, unknown>,
  rawResponse: unknown,
): { pkg: unknown; mode: 'patch' | 'full'; appliedOps: number } {
  if (!isPlainRecord(rawResponse)) {
    throw new Error('SURGICAL_PATCH_INVALID_RESPONSE: expected JSON object')
  }

  if (rawResponse.mode === 'patch' && Array.isArray(rawResponse.operations)) {
    const cloned = structuredClone(basePackage) as Record<string, any>
    for (const op of rawResponse.operations as JsonPatchOp[]) {
      applySingleOp(cloned, op)
    }
    return {
      pkg: cloned,
      mode: 'patch',
      appliedOps: rawResponse.operations.length,
    }
  }

  if (isPlainRecord(rawResponse.metadata) && isPlainRecord(rawResponse.studentLesson)) {
    return {
      pkg: rawResponse,
      mode: 'full',
      appliedOps: 0,
    }
  }

  throw new Error('SURGICAL_PATCH_INVALID_RESPONSE: expected {"mode":"patch","operations":[...]} or full CurriculumPackage')
}

export function buildSurgicalRepairDirectives(issue: string): string {
  return [
    'SURGICAL PATCH REPAIR MODE (preferred to avoid rewriting valid sections):',
    'Output ONLY a compact JSON patch object shaped as {"mode":"patch","operations":[{"op":"add|replace|remove","path":"/json/pointer","value":...}]}.',
    'Examples:',
    '- Append a missing CAP plan: {"op":"add","path":"/qualityEvidence/criticalChecks/-","value":{"id":"cap-plan:q7_grammar","passed":true,"evidence":"..."}}',
    '- Replace a question\'s options: {"op":"replace","path":"/studentLesson/practice/0/questions/1/options","value":["...","...","...","..."]}',
    '- Update a grounding claim: {"op":"replace","path":"/grounding/claims/0/text","value":"..."}',
    'NEVER modify /metadata/jobId, /metadata/childId, /metadata/inputFingerprint, /metadata/grade, or /metadata/gradeStage.',
    'Only return a full CurriculumPackage JSON instead of a patch if >40% of the packet must be rewritten.',
    `Failures to repair: ${issue}`,
  ].join('\n')
}
