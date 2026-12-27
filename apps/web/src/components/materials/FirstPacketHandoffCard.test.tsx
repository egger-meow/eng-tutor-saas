import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { FirstPacketHandoffCard } from './FirstPacketHandoffCard'
import {
  STUDY_DESK_SHARED_MODE_KEY,
  STUDY_DESK_SHARED_TOKEN_KEY,
  STUDY_DESK_TOKEN_KEY,
  captureStudyDeskToken,
  exitSharedDeviceDeskMode,
  isSharedDeviceDeskMode,
} from '../../lib/study-desk-api'

describe('FirstPacketHandoffCard & shared-device token isolation', () => {
  it('renders 3-choice handoff actions for the parent', () => {
    const html = renderToStaticMarkup(
      <FirstPacketHandoffCard
        childName="小宇"
        title="Minecraft 紅石邏輯"
        material={{
          id: 'mat-1',
          child_id: 'child-1',
          material_week: '2026-W52',
          week_number: 1,
          revision: 1,
          generation_summary: {},
          answer_unlock_requires_submission: true,
          student_pdf_path: 'p/s.pdf',
          parent_answer_pdf_path: '',
          release_at: '2026-12-26T00:00:00Z',
          created_at: '2026-12-26T00:00:00Z',
          feedback: null,
        }}
      />,
    )

    expect(html).toContain('小宇 可免登入開啟書桌')
    expect(html).toContain('分享書桌連結給孩子')
    expect(html).toContain('在這台裝置開始')
    expect(html).toContain('家長開啟教材')
    expect(html).toContain('不用加 LINE 好友')
    expect(html).not.toContain('下載列印')
  })

  it('isolates shared_device desk tokens in sessionStorage without polluting localStorage', () => {
    const localMap = new Map<string, string>()
    const sessionMap = new Map<string, string>()
    const makeStorage = (map: Map<string, string>) => ({
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, v) },
      removeItem: (k: string) => { map.delete(k) },
    })

    const replaceState = vi.fn()
    vi.stubGlobal('window', {
      location: { href: 'https://paperbond.jjmowlab.com/study/mat-1?t=shared_tok_abc&mode=shared_device' },
      history: { replaceState },
      localStorage: makeStorage(localMap),
      sessionStorage: makeStorage(sessionMap),
    })

    try {
      const captured = captureStudyDeskToken()
      expect(captured).toBe('shared_tok_abc')
      expect(isSharedDeviceDeskMode()).toBe(true)
      expect(sessionMap.get(STUDY_DESK_SHARED_TOKEN_KEY)).toBe('shared_tok_abc')
      expect(sessionMap.get(STUDY_DESK_SHARED_MODE_KEY)).toBe('1')
      expect(localMap.get(STUDY_DESK_TOKEN_KEY)).toBeUndefined()
      expect(replaceState).toHaveBeenCalledWith({}, '', '/study/mat-1')

      exitSharedDeviceDeskMode()
      expect(isSharedDeviceDeskMode()).toBe(false)
      expect(sessionMap.get(STUDY_DESK_SHARED_TOKEN_KEY)).toBeUndefined()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
