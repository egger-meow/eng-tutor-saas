import type { CurriculumPackage, CurriculumQuestion } from '@paper-english/generator'
import { escapeHtml as h } from '../escape-html.js'
import { renderCurriculumHeader } from './header.js'
import { renderCurriculumShell } from './shell.js'
import {
  buildQuestionDisplayLabelMap,
  formatDisplayQuestionLabel,
  renderOrganizerTable,
  renderSequenceLayout,
  type RenderedUnitAnswer,
} from './question-renderer.js'

type AnswerItem = CurriculumPackage['answers'][number]

function extractQuestionMap(pkg: CurriculumPackage): Map<string, CurriculumQuestion> {
  const map = new Map<string, CurriculumQuestion>()
  if (Array.isArray(pkg.studentLesson?.practice)) {
    for (const section of pkg.studentLesson.practice) {
      if (Array.isArray(section?.questions)) {
        for (const q of section.questions) {
          if (q?.id) map.set(q.id, q)
        }
      }
    }
  }
  if (Array.isArray(pkg.studentLesson?.homework?.questions)) {
    for (const q of pkg.studentLesson.homework.questions) {
      if (q?.id) map.set(q.id, q)
    }
  }
  return map
}

function formatQuestionContextPrompt(prompt: string): string {
  const clean = prompt.trim()
  if (clean.length <= 90) return clean
  return `${clean.slice(0, 87).trim()}...`
}

function renderAnswerCard(answer: AnswerItem, question?: CurriculumQuestion, displayLabel?: string): string {
  const alternativesHtml = answer.acceptedAnswers && answer.acceptedAnswers.length > 0
    ? `<div class="answer-alternatives"><strong>也可接受：</strong>${h(answer.acceptedAnswers.join('；'))}</div>`
    : ''

  const misconceptionHtml = answer.likelyMisconceptionZh
    ? `<div class="answer-misconception"><strong>常見誤區：</strong>${h(answer.likelyMisconceptionZh)}</div>`
    : ''

  const followUpHtml = answer.followUpZh
    ? `<div class="small muted" style="margin-top: 1.5mm;"><strong>可引導提問：</strong>${h(answer.followUpZh)}</div>`
    : ''

  const promptContextHtml = question?.prompt
    ? `<span class="answer-question-context">— ${h(formatQuestionContextPrompt(question.prompt))}</span>`
    : ''

  const unitAnswers = 'unitAnswers' in answer && Array.isArray(answer.unitAnswers) ? answer.unitAnswers : undefined

  let structuredDisplayHtml = ''
  if (question?.responseLayout) {
    const unitAnswersMap = new Map<string, RenderedUnitAnswer>()
    if (unitAnswers) {
      for (const ua of unitAnswers) {
        unitAnswersMap.set(ua.unitId, ua)
      }
    }

    if (question.responseLayout.type === 'table' || question.responseLayout.type === 'organizer') {
      structuredDisplayHtml = `<div class="parent-structured-answer-wrapper">
        <div class="parent-structured-title small"><strong>完成對照表：</strong></div>
        ${renderOrganizerTable(question.responseLayout, unitAnswersMap)}
      </div>`
    } else if (question.responseLayout.type === 'sequence') {
      structuredDisplayHtml = `<div class="parent-structured-answer-wrapper">
        <div class="parent-structured-title small"><strong>完成流程：</strong></div>
        ${renderSequenceLayout(question.responseLayout, unitAnswersMap)}
      </div>`
    }
  }

  const unitAnswersHtml = structuredDisplayHtml || (unitAnswers && unitAnswers.length > 0
    ? `<div class="unit-answers-card">
        <div class="unit-answers-title"><strong>分格答案：</strong></div>
        <ul class="unit-answers-list">
          ${unitAnswers.map((u, uIdx) => {
            const expl = u.explanationZh ? ` <span class="small muted">(${h(u.explanationZh)})</span>` : ''
            const variants = u.acceptedAnswers && u.acceptedAnswers.length > 0
              ? ` <span class="small muted">[也可：${h(u.acceptedAnswers.join('；'))}]</span>`
              : ''
            return `<li><strong>[${uIdx + 1}]</strong> ${h(u.answer)}${variants}${expl}</li>`
          }).join('')}
        </ul>
      </div>`
    : '')

  return `<article class="answer-card">
  <div class="answer-header">
    <div class="answer-qid-row">
      <span class="answer-qid">${h(displayLabel ?? formatDisplayQuestionLabel(answer.questionId))}</span>
      ${promptContextHtml}
    </div>
  </div>
  <div class="answer-key"><strong>答案：</strong>${h(answer.answer)}</div>
  ${unitAnswersHtml}
  ${alternativesHtml}
  <div class="answer-reason"><strong>簡短理由：</strong>${h(answer.explanationZh)}</div>
  ${misconceptionHtml}
  ${followUpHtml}
</article>`
}

export function renderCurriculumParentAnswerHtml(pkg: CurriculumPackage): string {
  const summary = pkg.parentSummary
  const questionMap = extractQuestionMap(pkg)

  const observeItemsHtml = summary.observeZh && summary.observeZh.length > 0
    ? `<ul>${summary.observeZh.map((item) => `<li>${h(item)}</li>`).join('')}</ul>`
    : ''

  const personalizationHtml = summary.personalizationZh && summary.personalizationZh.length > 0
    ? `<div class="small muted" style="margin-top: 2mm; border-top: 1px dashed #e7ceb7; padding-top: 1.5mm;">
        <strong>本週調整說明：</strong>${h(summary.personalizationZh.join('；'))}
      </div>`
    : ''

  const sourceCard = (pkg.studentLesson?.reading as { sourceCard?: { publisher?: string; title?: string; dateLabel?: string } | null } | undefined)?.sourceCard
  const groundingSources = 'grounding' in pkg && pkg.grounding && Array.isArray(pkg.grounding.sources)
    ? pkg.grounding.sources
    : []
  const cleanPublishers = [...new Set(groundingSources.map((s) => s.publisher || s.title).filter(Boolean))]
  const sourceSummaryText = sourceCard?.publisher
    ? `${sourceCard.publisher}${sourceCard.title ? ` · ${sourceCard.title}` : ''}${sourceCard.dateLabel ? `（${sourceCard.dateLabel}）` : ''}`
    : cleanPublishers.join('、')
  const sourceAttributionHtml = sourceSummaryText
    ? `<div class="parent-overview-item">
        <strong>本週內容參考：</strong>${h(sourceSummaryText)}
      </div>`
    : ''

  const conversationStarter = 'parentConversationStarterZh' in pkg && typeof pkg.parentConversationStarterZh === 'string'
    ? pkg.parentConversationStarterZh.trim()
    : ''
  const conversationStarterHtml = conversationStarter
    ? `<div class="parent-conversation-starter" style="margin-top: 2mm; padding: 2mm 2.5mm; border-left: 2.5px solid #555; background: #f7f7f7;">
        <strong>餐桌聊一句（不必講課）：</strong>${h(conversationStarter)}
      </div>`
    : ''

  const questionLabels = buildQuestionDisplayLabelMap(pkg)
  const answersHtml = pkg.answers.map((ans, idx) =>
    renderAnswerCard(ans, questionMap.get(ans.questionId), questionLabels.get(ans.questionId) ?? formatDisplayQuestionLabel(ans.questionId, idx)),
  ).join('\n')

  const body = `
${renderCurriculumHeader(pkg, 'parent-answer')}

<section class="parent-guidance-card">
  <div class="parent-guidance-title">30 秒家長速覽卡 · 只需要做一件事</div>
  <p>孩子完成學生教材後，再把這份答案交給他自行核對。您不需要講課，也不需要逐題追問。</p>
  <div class="parent-overview-grid">
    <p><strong>本週學習重點：</strong>${h(summary.focusZh)}</p>
    <p class="small"><strong>預計總時間：</strong>${pkg.learningPlan.estimatedMinutes} 分鐘</p>
    ${sourceAttributionHtml}
    ${summary.observeZh && summary.observeZh.length > 0 ? `<div><strong>觀察重點：</strong></div>${observeItemsHtml}` : ''}
    <p class="small"><strong>完成度確認：</strong>${h(summary.completionCheckZh)}</p>
    ${personalizationHtml}
  </div>
  ${conversationStarterHtml}
</section>

<section class="answers-section">
  <h2>答案與解析</h2>
  <div class="answers-list">
    ${answersHtml}
  </div>
</section>

<section class="parent-guidance-card" style="margin-top: 6mm;">
  <div class="parent-guidance-title">遇到不懂時</div>
  <p>請孩子先找出錯在哪裡；仍不懂時，再拍下題目請 AI 解釋原因並另出一題。詳細方法請看網站的學習指南。</p>
</section>
`

  return renderCurriculumShell(`${pkg.metadata.title} - Parent Answers`, body)
}
