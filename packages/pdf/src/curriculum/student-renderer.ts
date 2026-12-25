import { illustrationUrl, selectIllustration } from '../../../illustrations/selector.mjs'
import type { CurriculumPackage } from '@paper-english/generator'
import { escapeHtml as h } from '../escape-html.js'
import { renderCurriculumHeader } from './header.js'
import { renderCurriculumShell } from './shell.js'
import { renderReadingSection } from './reading-renderer.js'
import { renderVocabularySection } from './vocabulary-renderer.js'
import { renderInstructionSection } from './instruction-renderer.js'
import { renderPracticeStages, renderSelfCheckSection, renderHomeworkSection } from './practice-renderer.js'
import { buildQuestionDisplayLabelMap } from './question-renderer.js'
import { renderAdaptiveExtension } from './adaptive-extension-renderer.js'
import { renderOpeningActivity } from './opening-renderer.js'

export function renderCurriculumStudentHtml(pkg: CurriculumPackage): string {
  const lesson = pkg.studentLesson

  const goalsHtml = lesson.opening.goalsZh && lesson.opening.goalsZh.length > 0
    ? `<ul class="goals-list">${lesson.opening.goalsZh.map((goal) => `<li>${h(goal)}</li>`).join('')}</ul>`
    : ''

  const orientationHtml = `<section class="orientation-card">
  <div class="kicker">這週要帶走的能力</div>
  ${goalsHtml}
  <p>${h(lesson.opening.howToUseZh)}</p>
  <div class="guide-tip">
    <span class="guide-step"><span class="guide-step-num">1</span> 先自己讀</span>
    <span class="guide-step"><span class="guide-step-num">2</span> 圈起生字</span>
    <span class="guide-step"><span class="guide-step-num">3</span> 獨立作答</span>
    <span class="guide-step"><span class="guide-step-num">4</span> 訂正思考</span>
    <span class="guide-step"><span class="guide-step-num">5</span> AI輔助解惑</span>
  </div>
</section>`

  const warmupHtml = renderOpeningActivity(lesson.opening)

  const targetPatterns = Array.isArray(lesson.instruction)
    ? lesson.instruction.flatMap((i) => ('patterns' in i && Array.isArray(i.patterns) ? i.patterns : []))
    : []
  const readingHtml = renderReadingSection(lesson.reading, lesson.vocabulary, targetPatterns, illustrationUrl(selectIllustration(pkg)))
  const vocabHtml = renderVocabularySection(lesson.vocabulary)
  const instructionHtml = renderInstructionSection(lesson.instruction)
  const questionLabels = buildQuestionDisplayLabelMap(pkg)
  const practiceHtml = renderPracticeStages(lesson.practice, questionLabels)
  const selfCheckHtml = renderSelfCheckSection(lesson.selfCheckZh)
  const homeworkHtml = renderHomeworkSection(lesson.homework, questionLabels)

  const adaptiveExtension = lesson.adaptiveExtension
  const afterReadingExtensionHtml =
    adaptiveExtension && adaptiveExtension.placement === 'after-reading'
      ? renderAdaptiveExtension(adaptiveExtension)
      : ''
  const afterPracticeExtensionHtml =
    adaptiveExtension && adaptiveExtension.placement === 'after-practice'
      ? renderAdaptiveExtension(adaptiveExtension)
      : ''

  const serialEpisode = (lesson as { serialEpisode?: {
    arcTitleZh: string
    episodeNumber: 1 | 2 | 3
    totalEpisodes: 3
    recapZh?: string
    cliffhangerZh?: string
    finaleNoteZh?: string
  } }).serialEpisode
  const serialBannerHtml = serialEpisode
    ? `<section class="orientation-card" style="border-left:4px solid #c96c43;background:#fbf7ee;margin-bottom:10px;padding:10px 14px;">
  <div class="kicker" style="color:#a44e2b;">連載 EP.0${serialEpisode.episodeNumber} / 0${serialEpisode.totalEpisodes} · ${h(serialEpisode.arcTitleZh)}</div>
  ${serialEpisode.recapZh ? `<p style="margin:4px 0 0;font-size:12px;"><strong>前情提要：</strong>${h(serialEpisode.recapZh)}</p>` : ''}
</section>`
    : ''
  const serialFooterHtml = serialEpisode && (serialEpisode.cliffhangerZh || serialEpisode.finaleNoteZh)
    ? `<section class="orientation-card" style="border:1px dashed #c96c43;background:#fffdf7;margin:8px 0 12px;padding:10px 14px;page-break-inside:avoid;">
  <div class="kicker" style="color:#a44e2b;">${serialEpisode.episodeNumber === 3 ? '三集連載完結' : '下一集預告'}</div>
  <p style="margin:4px 0 0;font-size:12px;">${h(serialEpisode.episodeNumber === 3 ? (serialEpisode.finaleNoteZh ?? '') : (serialEpisode.cliffhangerZh ?? ''))}</p>
  ${serialEpisode.episodeNumber < 3 ? '<p style="margin:4px 0 0;font-size:11px;color:#5b6760;">完成本週作答並提交後，可在線上選擇下一集的探索路線。</p>' : ''}
</section>`
    : ''

  const body = `
${renderCurriculumHeader(pkg, 'student')}
${orientationHtml}
${serialBannerHtml}
${warmupHtml}
${readingHtml}
${serialFooterHtml}
${afterReadingExtensionHtml}
${vocabHtml}
${instructionHtml}
${practiceHtml}
${afterPracticeExtensionHtml}
${selfCheckHtml}
${homeworkHtml}
`

  return renderCurriculumShell(`${pkg.metadata.title} - Student`, body)
}
