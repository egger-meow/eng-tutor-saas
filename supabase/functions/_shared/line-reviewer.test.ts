import { afterEach, expect, it, vi } from 'vitest'
import { sendLineCompletionReportForChild } from './line-completion-report'

afterEach(() => vi.unstubAllGlobals())

it.each(['ready', 'unavailable', 'scheduled'])('keeps one parent completion push when review is %s', async state => {
  vi.stubGlobal('Deno', { env: { get: (name: string) => name === 'LINE_MSG_CHANNEL_ACCESS_TOKEN' ? 'mock' : undefined } })
  const push = vi.fn().mockResolvedValue(new Response('{}'))
  vi.stubGlobal('fetch', push)
  const rows: Record<string, unknown> = {
    materials: { id: 'packet', child_id: 'child', children: { parent_id: 'parent', display_name: '合成學生' },
      generation_summary: { parentConversationStarterZh: '預設話題' } },
    parent_line_bindings: { line_user_id: 'mock', is_friend: true, nudge_opt_out: true },
    student_material_submissions: { submitted_at: new Date().toISOString(), results: [] },
  }
  const rpc = vi.fn(() => ({ abortSignal() {
    if (state === 'unavailable') throw Error('timeout')
    return { data: state === 'ready' ? { text: '家長專屬建議' } : { pending: true, live: false } }
  } }))
  const admin = {
    rpc,
    from(table: string) {
      return { select() { return this }, eq() { return this }, maybeSingle: () => ({ data: rows[table] }) }
    },
  }
  await sendLineCompletionReportForChild(admin as never, { parentId: 'parent', childId: 'child', materialId: 'packet' })
  expect(rpc).toHaveBeenCalledWith('read_submission_review', { p_material_id: 'packet', p_child_id: 'child', p_line: true })
  expect(push).toHaveBeenCalledTimes(1)
  const request = push.mock.calls[0][1]
  expect(request.headers['X-Line-Retry-Key']).toBe('packet')
  expect(request.body).toContain(state === 'ready' ? '家長專屬建議' : '預設話題')
})
