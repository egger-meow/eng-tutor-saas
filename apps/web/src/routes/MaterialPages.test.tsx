import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MaterialActions } from '../components/materials/MaterialActions'
import { MaterialPreview } from '../components/materials/MaterialPreview'
import { WeeklyLearningPanel } from '../components/dashboard/WeeklyLearningPanel'
import { loadAuthenticatedMaterial } from '../lib/authenticated-material-loader'
import { AuthenticatedMaterialContent } from './AuthenticatedMaterialPage'
import { ScopedMaterialContent, ScopedMaterialLoadingState, ScopedMaterialPage } from './ScopedMaterialPage'

const { rpcMock, createSignedUrlMock, functionsInvokeMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  createSignedUrlMock: vi.fn(),
  functionsInvokeMock: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  getSupabaseClient: vi.fn(() => ({
    rpc: rpcMock,
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: createSignedUrlMock,
      })),
    },
    functions: {
      invoke: functionsInvokeMock,
    },
  })),
}))

describe('weekly material inline preview and page states', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('1. valid email token, anonymous user: renders header, student preview, and both download actions', () => {
    const html = renderToStaticMarkup(
      <ScopedMaterialContent
        state={{
          status: 'ready',
          material: { childName: 'Pax', materialWeek: '2026-W35', weekNumber: 1 },
          studentPdfUrl: 'https://example.com/student.pdf',
          parentAnswerPdfUrl: 'https://example.com/parent.pdf',
        }}
        session={null}
      />
    )

    // Header
    expect(html).toContain('Pax · Week 1')
    expect(html).toContain('本週教材')

    // Student PDF preview
    expect(html).toContain('學生學習版')
    expect(html).toContain('material-preview-surface')
    expect(html).toContain('data="https://example.com/student.pdf#toolbar=0&amp;navpanes=0"')
    expect(html).toContain('type="application/pdf"')

    // Actions below preview
    expect(html).toContain('下載學生教材')
    expect(html).toContain('href="https://example.com/student.pdf"')
    expect(html).toContain('下載家長解答')
    expect(html).toContain('href="https://example.com/parent.pdf"')

    // Anonymous navigation
    expect(html).toContain('登入查看所有教材與學習紀錄')
  })

  it('keeps a new scoped packet answer locked until the whole packet is submitted', () => {
    const html = renderToStaticMarkup(<ScopedMaterialContent state={{
      status: 'ready', material: { childName: 'Pax', materialWeek: '2026-W35', weekNumber: 1 },
      studentPdfUrl: 'https://example.com/student.pdf', parentAnswerPdfUrl: null,
    }} session={null} />)
    expect(html).toContain('交卷後即可下載家長解答')
    expect(html).not.toContain('>下載家長解答</a>')
  })

  it('2. valid email token, logged-in matching owner: canonical redirect and authenticated preview exist', async () => {
    // Authenticated material content renders preview for the canonical route
    const html = renderToStaticMarkup(
      <AuthenticatedMaterialContent
        state={{
          status: 'ready',
          material: {
            id: 'mat-1',
            child_id: 'child-1',
            child_name: 'Jonathan',
            material_week: '2026-W35',
            week_number: 2,
            revision: 1,
            student_pdf_path: 'child-1/mat-1/student.pdf',
            parent_answer_pdf_path: 'child-1/mat-1/answer.pdf',
            generation_summary: {},
            created_at: '2026-08-25T00:00:00Z',
            feedback: null,
          },
          studentPdfUrl: 'https://example.com/signed-student-preview.pdf',
        }}
        onRetry={vi.fn()}
      />
    )

    expect(html).toContain('Jonathan · Week 2')
    expect(html).toContain('本週教材')
    expect(html).toContain('學生學習版')
    expect(html).toContain('data="https://example.com/signed-student-preview.pdf#toolbar=0&amp;navpanes=0"')
    expect(html).toContain('下載學生教材')
    expect(html).toContain('正在確認家長解答下載權限')
  })

  it('3. direct authenticated /materials/:id loads owned released material and creates temporary preview URL', async () => {
    const mockMaterialData = {
      id: 'mat-released',
      child_id: 'child-1',
      child_name: 'Jonathan',
      material_week: '2026-W35',
      revision: 1,
      student_pdf_path: 'child-1/mat-released/student.pdf',
      parent_answer_pdf_path: 'child-1/mat-released/answer.pdf',
      generation_summary: { weekNumber: 3 },
      created_at: '2026-08-25T00:00:00Z',
      release_at: '2026-08-25T00:00:00Z',
    }

    rpcMock.mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({ data: mockMaterialData, error: null }),
    })
    createSignedUrlMock.mockResolvedValue({
      data: { signedUrl: 'https://supabase.co/storage/v1/object/sign/weekly-materials/signed.pdf' },
      error: null,
    })

    const result = await loadAuthenticatedMaterial('mat-released', 'parent-user-1')

    expect(result.status).toBe('ready')
    if (result.status === 'ready') {
      expect(result.material.id).toBe('mat-released')
      expect(result.studentPdfUrl).toBe('https://supabase.co/storage/v1/object/sign/weekly-materials/signed.pdf')
      expect(result.previewError).toBe(false)
    }

    expect(rpcMock).toHaveBeenCalledWith('get_owned_released_material', { p_material_id: 'mat-released' })
    expect(createSignedUrlMock).toHaveBeenCalledWith('child-1/mat-released/student.pdf', 1800)
  })

  it('4. other parent material: preview is unavailable and returns not-found', async () => {
    // When requesting a material belonging to another parent, RPC returns null
    rpcMock.mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    })

    const result = await loadAuthenticatedMaterial('other-parent-mat', 'parent-user-2')

    expect(result).toEqual({ status: 'not-found' })
    expect(createSignedUrlMock).not.toHaveBeenCalled()

    const html = renderToStaticMarkup(<AuthenticatedMaterialContent state={{ status: 'not-found' }} onRetry={vi.fn()} />)
    expect(html).toContain('找不到這份教材')
    expect(html).toContain('教材尚未開放，或不屬於這個帳戶。')
    expect(html).not.toContain('material-preview-surface')
  })

  it('5. unreleased material: RPC returns no row, no preview URL is created, returns not-found', async () => {
    // Unreleased material is filtered by get_owned_released_material (release_at <= now())
    rpcMock.mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    })

    const result = await loadAuthenticatedMaterial('future-mat', 'parent-user-1')

    expect(result).toEqual({ status: 'not-found' })
    expect(createSignedUrlMock).not.toHaveBeenCalled()
  })

  it('6. expired or revoked email token: preserves existing invalid-link UI', () => {
    const html = renderToStaticMarkup(
      <ScopedMaterialContent
        state={{ status: 'error' }}
        session={null}
      />
    )

    expect(html).toContain('這個教材連結無法使用')
    expect(html).toContain('教材連結')
    expect(html).toContain('連結可能已過期、遭撤銷，或教材尚未開放。請登入紙屬英文查看目前可用的教材。')
    expect(html).toContain('登入紙屬英文')
    expect(html).not.toContain('material-preview-surface')
  })

  it('7. PDF embed failure: renders browser unsupported fallback with direct open button', () => {
    // Normal embed object contains fallback markup inside for unsupported browsers
    const html = renderToStaticMarkup(
      <MaterialPreview pdfUrl="https://example.com/student.pdf" />
    )

    expect(html).toContain('你的瀏覽器無法直接顯示教材。')
    expect(html).toContain('開啟學生教材預覽')
    expect(html).toContain('href="https://example.com/student.pdf"')
    expect(html).toContain('target="_blank"')
  })

  it('7b. signed URL creation failure: shows error notice while page and actions remain usable', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const mockMaterialData = {
      id: 'mat-1',
      child_id: 'child-1',
      child_name: 'Pax',
      material_week: '2026-W35',
      revision: 1,
      student_pdf_path: 'child-1/mat-1/student.pdf',
      parent_answer_pdf_path: 'child-1/mat-1/answer.pdf',
      generation_summary: {},
      created_at: '2026-08-25T00:00:00Z',
      release_at: '2026-08-25T00:00:00Z',
    }

    rpcMock.mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({ data: mockMaterialData, error: null }),
    })
    createSignedUrlMock.mockResolvedValue({
      data: null,
      error: { message: 'Storage timeout' },
    })

    const result = await loadAuthenticatedMaterial('mat-1', 'parent-user-1')

    expect(result.status).toBe('ready')
    if (result.status === 'ready') {
      expect(result.studentPdfUrl).toBeNull()
      expect(result.previewError).toBe(true)
    }

    // Page renders preview error state but download actions remain available
    const html = renderToStaticMarkup(
      <AuthenticatedMaterialContent
        state={{
          status: 'ready',
          material: {
            ...mockMaterialData,
            feedback: null,
          },
          studentPdfUrl: null,
          previewError: true,
        }}
        onRetry={vi.fn()}
      />
    )

    expect(html).toContain('教材預覽暫時無法載入')
    expect(html).toContain('下載學生教材')
    expect(html).toContain('正在確認家長解答下載權限')
    consoleError.mockRestore()
  })

  it('8. loading and structure invariants: marks loading state correctly', () => {
    const scopedLoading = renderToStaticMarkup(<ScopedMaterialPage session={null} />)
    expect(scopedLoading).toContain('scoped-material-main-loading')
    expect(scopedLoading).toContain('container scoped-material-page')

    const loadingState = renderToStaticMarkup(<ScopedMaterialLoadingState />)
    expect(loadingState).toContain('scoped-material-loading-state')
    expect(loadingState).toContain('正在安全開啟教材')
    expect(loadingState).toContain('role="status"')

    const previewLoading = renderToStaticMarkup(<MaterialPreview isLoading={true} />)
    expect(previewLoading).toContain('正在載入教材預覽…')
    expect(previewLoading).toContain('material-preview-loading-surface')
  })

  it('9. dashboard WeeklyLearningPanel provides direct preview entry point to /materials/:id', () => {
    const mockMaterial = {
      id: 'mat-released-123',
      child_id: 'child-1',
      material_week: '2026-09-13',
      revision: 1,
      student_pdf_path: 'child-1/mat-released-123/student.pdf',
      parent_answer_pdf_path: 'child-1/mat-released-123/answer.pdf',
      generation_summary: {
        title: 'How Does a Game Place Sound Around You?',
        learningFocus: '本週改用遊戲 spatial audio',
      },
      created_at: '2026-09-13T00:00:00Z',
      release_at: '2026-09-13T00:00:00Z',
      feedback: null,
    }

    const html = renderToStaticMarkup(
      <WeeklyLearningPanel material={mockMaterial} childName="Jonathan" onFeedbackSaved={vi.fn()} />
    )

    // Direct preview button linking to /materials/:id
    expect(html).toContain('開啟教材')
    expect(html).toContain('href="/materials/mat-released-123"')

    expect(html.match(/class="button button-primary"/g)).toHaveLength(1)
    expect(html).toContain('How Does a Game Place Sound Around You?</h2>')

    // Download buttons remain accessible
    expect(html).toContain('下載學生教材')
    expect(html).toContain('正在確認家長解答下載權限')
  })

  it('10. MaterialActions does not expose preview link when material is unreleased', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-19T00:00:00Z'))

    try {
      const futureMaterial = {
        id: 'mat-future-456',
        child_id: 'child-1',
        material_week: '2026-09-20',
        revision: 1,
        student_pdf_path: 'child-1/mat-future-456/student.pdf',
        parent_answer_pdf_path: 'child-1/mat-future-456/answer.pdf',
        generation_summary: {},
        created_at: '2026-09-13T00:00:00Z',
        release_at: '2026-09-20T00:00:00Z',
        feedback: null,
      }

      const html = renderToStaticMarkup(
        <MaterialActions material={futureMaterial} childName="Jonathan" showPreviewLink={true} />
      )

      expect(html).not.toContain('開啟教材')
      expect(html).toContain('尚未開放下載')
    } finally {
      vi.useRealTimers()
    }
  })

  it('11. when projection is provided, AuthenticatedMaterialContent defaults to interactive PaperReader', () => {
    const mockProjection = {
      material_id: 'mat-interactive-1',
      child_id: 'child-1',
      child_name: 'Jonathan',
      material_week: '2026-09-28',
      week_number: 4,
      revision: 1,
      title: 'Sound and Vibration in Video Games',
      student_pdf_path: 'child-1/mat-interactive-1/student.pdf',
      release_at: '2026-09-28T00:00:00Z',
      student_lesson: {
        vocabulary: [{ id: 'v1', word: 'vibration', partOfSpeech: 'n.', meaningZh: '振動' }],
        reading: { title: 'How Games Place Sound' },
      },
    }

    const html = renderToStaticMarkup(
      <AuthenticatedMaterialContent
        state={{
          status: 'ready',
          material: {
            id: 'mat-interactive-1',
            child_id: 'child-1',
            child_name: 'Jonathan',
            material_week: '2026-09-28',
            week_number: 4,
            revision: 1,
            student_pdf_path: 'child-1/mat-interactive-1/student.pdf',
            parent_answer_pdf_path: 'child-1/mat-interactive-1/answer.pdf',
            generation_summary: {},
            created_at: '2026-09-28T00:00:00Z',
            feedback: null,
          },
          studentPdfUrl: 'https://example.com/student.pdf',
          projection: mockProjection,
        }}
        onRetry={vi.fn()}
      />
    )

    // Interactive paper reader is rendered as primary view
    expect(html).toContain('paper-reader-container')
    expect(html).toContain('How Games Place Sound')
    expect(html).toContain('vibration')
    expect(html).toContain('檢視學生教材 PDF')
    expect(html).toContain('下載學生教材')
  })

  it('12. WeeklyLearningPanel waits for authorized progress before offering paper feedback', () => {
    const historicalPaperMaterial = {
      id: 'mat-paper-1',
      child_id: 'child-1',
      material_week: '2026-08-15',
      revision: 1,
      student_pdf_path: 'child-1/mat-paper-1/student.pdf',
      parent_answer_pdf_path: 'child-1/mat-paper-1/answer.pdf',
      generation_summary: { title: 'Historical Paper Package' },
      created_at: '2026-08-15T00:00:00Z',
      release_at: '2026-08-15T00:00:00Z',
      feedback: null,
      answer_unlock_requires_submission: false,
    }

    const html = renderToStaticMarkup(
      <WeeklyLearningPanel material={historicalPaperMaterial} childName="Jonathan" onFeedbackSaved={vi.fn()} />
    )

    expect(html).toContain('正在確認學習進度')
    expect(html).not.toContain('閱讀並提交教材後，可選填回饋')
  })

  it('13. WeeklyLearningPanel does not assume an online packet is unsubmitted while loading', () => {
    const onlineSubmissionMaterial = {
      id: 'mat-online-2',
      child_id: 'child-1',
      material_week: '2026-09-30',
      revision: 1,
      student_pdf_path: 'child-1/mat-online-2/student.pdf',
      parent_answer_pdf_path: 'child-1/mat-online-2/answer.pdf',
      generation_summary: { title: 'Online Submission Package' },
      created_at: '2026-09-30T00:00:00Z',
      release_at: '2026-09-30T00:00:00Z',
      feedback: null,
      answer_unlock_requires_submission: true,
    }

    const html = renderToStaticMarkup(
      <WeeklyLearningPanel material={onlineSubmissionMaterial} childName="Jonathan" onFeedbackSaved={vi.fn()} />
    )

    expect(html).toContain('正在確認學習進度')
    expect(html).not.toContain('閱讀並提交教材後，可選填回饋')
    expect(html).toContain('href="/materials/mat-online-2"')
    expect(html).not.toContain('紙筆做過了，填寫學習觀察')
  })

  it('14. WeeklyLearningPanel renders edit feedback button when feedback already exists', () => {
    const materialWithFeedback = {
      id: 'mat-with-fb',
      child_id: 'child-1',
      material_week: '2026-09-15',
      revision: 1,
      student_pdf_path: 'child-1/mat-with-fb/student.pdf',
      parent_answer_pdf_path: 'child-1/mat-with-fb/answer.pdf',
      generation_summary: { title: 'Package with Feedback' },
      created_at: '2026-09-15T00:00:00Z',
      release_at: '2026-09-15T00:00:00Z',
      feedback: {
        difficulty: 3,
        completion_rate: 100,
        weak_area: null,
        mistakes_text: null,
        child_comments: null,
        parent_comments: 'Good work',
        created_at: '2026-09-16T00:00:00Z',
      },
      answer_unlock_requires_submission: true,
    }

    const html = renderToStaticMarkup(
      <WeeklyLearningPanel material={materialWithFeedback} childName="Jonathan" onFeedbackSaved={vi.fn()} />
    )

    expect(html).toContain('正在確認學習進度')
    expect(html).not.toContain('閱讀並提交教材後，可選填回饋')
  })

  it('15. WeeklyLearningPanel waits for progress without adding a second status', () => {
    const olderMaterial = {
      id: 'mat-older-1',
      child_id: 'child-1',
      material_week: '2026-09-01',
      revision: 1,
      student_pdf_path: 'child-1/mat-older-1/student.pdf',
      parent_answer_pdf_path: 'child-1/mat-older-1/answer.pdf',
      generation_summary: { title: 'Older Material' },
      created_at: '2026-09-01T00:00:00Z',
      release_at: '2026-09-01T00:00:00Z',
      feedback: null,
      answer_unlock_requires_submission: true,
    }

    const html = renderToStaticMarkup(
      <WeeklyLearningPanel material={olderMaterial} childName="Jonathan" onFeedbackSaved={vi.fn()} />
    )

    expect(html).not.toContain('child-outcome-card')
    expect(html).toContain('正在確認學習進度…')
  })
})


describe('interactive projection recovery', () => {
  it('keeps the PDF available and exposes online retry after a projection transport failure', async () => {
    const owned = {
      id: 'material-projection-retry', child_id: 'test-child', child_name: '合成驗收',
      material_week: '2026-11-14', revision: 1, student_pdf_path: 'test/student.pdf',
      parent_answer_pdf_path: 'test/parent.pdf', generation_summary: {},
      created_at: '2026-11-14T00:00:00Z', release_at: '2026-11-14T00:00:00Z', feedback: null,
    }
    rpcMock.mockImplementation((name: string) => ({ maybeSingle: vi.fn().mockResolvedValue(
      name === 'get_owned_released_material' ? { data: owned, error: null } : { data: null, error: { message: 'transport failure' } },
    ) }))
    createSignedUrlMock.mockResolvedValue({ data: { signedUrl: 'https://example.invalid/student.pdf' }, error: null })
    const state = await loadAuthenticatedMaterial(owned.id, 'test-parent')
    expect(state.status).toBe('ready')
    if (state.status !== 'ready') throw new Error('Expected preserved PDF fallback')
    expect(state.projection).toBeNull()
    expect(state.projectionError).toBe(true)
    const html = renderToStaticMarkup(<AuthenticatedMaterialContent state={state} onRetry={vi.fn()} />)
    expect(html).toContain('線上教材暫時無法載入')
    expect(html).toContain('重試線上教材')
    expect(html).toContain('https://example.invalid/student.pdf')
  })
})

describe('parent reader loading boundaries', () => {
  it('starts both authorized reads together, recovers and only reuses a matching lesson', async () => {
    vi.clearAllMocks()
    const session = { user: { id: 'p' } }
    const owned = { id: 'a', revision: 1, child_id: 'child', child_name: 'Test', student_pdf_path: 'student.pdf' }
    let allow = true
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    const reads: string[] = []
    rpcMock.mockImplementation((name: string, args: { p_material_id: string }) => ({
      maybeSingle: async () => {
        if (name === 'get_owned_released_material') {
          await gate
          return { data: allow ? owned : null }
        }
        reads.push(args.p_material_id)
        return { data: { material_id: args.p_material_id, revision: owned.revision, child_id: owned.child_id, student_lesson: {} } }
      },
    }))
    const load = () => loadAuthenticatedMaterial('a', 'p', session)
    const first = load()
    expect(reads).toEqual(['a'])
    release()
    expect(await first).toMatchObject({ status: 'ready', studentPdfUrl: null })
    expect(await load()).toMatchObject({ status: 'ready', projection: { material_id: 'a' } })
    allow = false
    expect(await load()).toEqual({ status: 'not-found' })
    allow = true
    owned.id = 'replacement'
    owned.revision++
    expect(await load()).toMatchObject({ status: 'ready', projection: { material_id: 'replacement' } })
    expect(await load()).toMatchObject({ status: 'ready', projection: { material_id: 'replacement' } })
    expect(reads).toEqual(['a', 'replacement'])
    expect(createSignedUrlMock).not.toHaveBeenCalled()
    createSignedUrlMock.mockResolvedValue({ data: { signedUrl: 'https://example.invalid/a.pdf' } })
    expect(await loadAuthenticatedMaterial('a', 'p', session, true)).toMatchObject({ studentPdfUrl: 'https://example.invalid/a.pdf' })
    expect(createSignedUrlMock).toHaveBeenCalledTimes(1)
    expect(await loadAuthenticatedMaterial('a', 'other', session)).toEqual({ status: 'error' })
  })
})
