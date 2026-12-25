import { describe, expect, it } from 'vitest'
import {
  buildExamSprintContext,
  buildSchoolGenerationContext,
  buildSerialContext,
  compactAuthoringContext,
  diffTaipeiCalendarDays,
  getTaipeiTodayIso,
  sanitizeSchoolContext,
} from './authoring-context.js'
import { buildPacketPlanningPrompt } from './packet-planning.js'

describe('M0 + M4 worker schoolContext, examSprint, and serialContext', () => {
  it('computes Asia/Taipei calendar days and 15/14/3/0/-1 transitions accurately', () => {
    // 2026-10-01 23:30 UTC is 2026-10-02 07:30 Asia/Taipei
    const now = new Date('2026-10-01T23:30:00Z')
    expect(getTaipeiTodayIso(now)).toBe('2026-10-02')
    expect(diffTaipeiCalendarDays('2026-10-17', now)).toBe(15)
    expect(diffTaipeiCalendarDays('2026-10-16', now)).toBe(14)
    expect(diffTaipeiCalendarDays('2026-10-05', now)).toBe(3)
    expect(diffTaipeiCalendarDays('2026-10-02', now)).toBe(0)
    expect(diffTaipeiCalendarDays('2026-10-01', now)).toBe(-1)

    expect(buildExamSprintContext({ upcoming_exam_date: '2026-10-17' }, now)).toBeNull()
    expect(buildExamSprintContext({ upcoming_exam_date: '2026-10-16' }, now)?.daysUntilExam).toBe(14)
    expect(buildExamSprintContext({ upcoming_exam_date: '2026-10-02' }, now)?.daysUntilExam).toBe(0)
    expect(buildExamSprintContext({ upcoming_exam_date: '2026-10-01' }, now)).toBeNull()

    const countdownCtx = buildSchoolGenerationContext({
      schoolContext: {
        textbook: { publisher: '康軒', volume: 3, currentUnits: ['U3'] },
        exam: { daysUntil: 99, mode: 'normal', examDate: '2026-10-05', examLabel: '第一次段考', scopeUnits: ['U3'], scopeConfirmed: true },
        learningPriorities: { grammarIds: [], vocabularyIds: [], recentWeaknesses: [], capSkills: [] },
      },
    }, now)
    expect(countdownCtx?.exam.daysUntil).toBe(3)
    expect(countdownCtx?.exam.mode).toBe('final_countdown')
  })

  it('strips school identity and family PII from schoolContext', () => {
    const sanitized = sanitizeSchoolContext({
      schoolId: 'secret-school-uuid',
      schoolName: '新北市立新莊國中',
      officialUrl: 'https://www.hcjh.ntpc.edu.tw',
      childId: 'secret-child-uuid',
      parentId: 'secret-parent-uuid',
      textbook: { publisher: '翰林', volume: 3, currentUnits: ['U3', 'U4'] },
      exam: { daysUntil: 9, mode: 'exam_sprint', examDate: '2026-10-13', examLabel: '第一次段考', scopeUnits: ['U3', 'U4'], scopeConfirmed: true },
      learningPriorities: { grammarIds: ['og-past-continuous'], vocabularyIds: [], recentWeaknesses: [], capSkills: ['sequence_cause_consequence'] },
    })

    const serialized = JSON.stringify(sanitized)
    expect(serialized).not.toContain('secret-school-uuid')
    expect(serialized).not.toContain('新莊國中')
    expect(serialized).not.toContain('hcjh.ntpc.edu.tw')
    expect(serialized).not.toContain('secret-child-uuid')
    expect(serialized).not.toContain('secret-parent-uuid')
    expect(sanitized?.textbook.publisher).toBe('翰林')
    expect(sanitized?.exam.scopeUnits).toEqual(['U3', 'U4'])
  })

  it('pauses serialContext during active examSprint and resumes afterward', () => {
    const child = { reading_mode: 'serial' }
    const rawArc = {
      readingMode: 'serial',
      nextEpisodeNumber: 2,
      arc: { id: 'arc-1', titleZh: '森林謎題', premiseZh: '...', currentEpisode: 1, continuitySummary: [], pendingChoiceId: 'c1', pendingChoiceLabelZh: '探索洞穴' },
    }
    const activeSprint = { mode: 'exam_sprint' as const, daysUntilExam: 7, examDate: '2026-10-13', examLabel: '第一次段考', examScope: 'U1-U2' }

    const paused = buildSerialContext(child, activeSprint, rawArc)
    expect(paused?.examSprintPaused).toBe(true)
    expect(paused?.active).toBe(false)

    const resumed = buildSerialContext(child, null, rawArc)
    expect(resumed?.examSprintPaused).toBe(false)
    expect(resumed?.active).toBe(true)
    expect(resumed?.nextEpisodeNumber).toBe(2)
  })

  it('wires examSprint and sanitized schoolContext into compactAuthoringContext and packet-planning prompt (paired comparison)', () => {
    const baseContext = {
      child: { grade: 8, gradeStage: 'grade_8', textbookVersion: null, preferences: { interests: ['籃球'] } },
      profile: { grade: 8, gradeStage: 'grade_8' },
      learningState: {},
      recentDeliveryMemory: [],
    }

    const withSchoolContext = compactAuthoringContext({
      ...baseContext,
      child: {
        ...baseContext.child,
        textbookVersion: '翰林',
        upcoming_exam_date: getTaipeiTodayIso(new Date(Date.now() + 7 * 86_400_000)),
        upcoming_exam_label: '第二次段考',
        upcoming_exam_scope: 'U3-U4',
      },
      schoolContext: {
        schoolName: '絕密不應外洩國中',
        textbook: { publisher: '翰林', volume: 3, currentUnits: ['U3', 'U4'] },
        exam: {
          daysUntil: 7,
          mode: 'exam_sprint',
          examDate: getTaipeiTodayIso(new Date(Date.now() + 7 * 86_400_000)),
          examLabel: '第二次段考',
          scopeUnits: ['U3', 'U4'],
          scopeConfirmed: true,
        },
        learningPriorities: { grammarIds: ['og-past-continuous'], vocabularyIds: [], recentWeaknesses: [], capSkills: [] },
      },
    })

    const baselinePrompt = buildPacketPlanningPrompt(baseContext, 'Grounding A')
    const schoolPrompt = buildPacketPlanningPrompt(withSchoolContext, 'Grounding A')

    expect(baselinePrompt).not.toContain('School Exam Sprint Priority')
    expect(schoolPrompt).toContain('School Exam Sprint Priority')
    expect(schoolPrompt).toContain('第二次段考')
    expect(schoolPrompt).toContain('U3')
    expect(schoolPrompt).not.toContain('絕密不應外洩國中')
  })
})
