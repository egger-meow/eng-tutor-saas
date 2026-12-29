import { useEffect, useRef, useState } from 'react'
import { lineOaConfig } from '../../lib/config'
import { faqGroups } from '../../content/landing-faq'
import { DisclosureItem } from '../motion/Disclosure'

export function LandingFaq() {
  const [group, setGroup] = useState(0)
  const [open, setOpen] = useState<number | null>(null)

  const questions = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open === null) return
    const item = questions.current?.querySelector('.faq-item.is-open')
    const panel = item?.querySelector('.faq-answer')
    if (!item || !panel) return
    // Wait for the disclosure to finish expanding. The scroll margin clears the LINE button.
    const observer = new ResizeObserver(() => {
      if (!panel.clientHeight || panel.clientHeight < panel.scrollHeight) return
      observer.disconnect()
      item.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    })
    observer.observe(panel)
    return () => observer.disconnect()
  }, [open])

  return (
    <section className="public-section faq" id="faq" aria-labelledby="faq-heading">
      <div className="section-heading">
        <p className="overline">家長常見問題</p>
        <h2 id="faq-heading">想先了解哪一件事？</h2>
      </div>
      <div className="faq-topics" role="group" aria-label="問題分類">
        {faqGroups.map(({ label }, index) => (
          <button type="button" key={label} aria-pressed={group === index} aria-controls="faq-questions"
            onClick={() => { if (index !== group) { setGroup(index); setOpen(null) } }}>
            {label}
          </button>
        ))}
      </div>
      <div ref={questions} id="faq-questions" role="region" aria-label={faqGroups[group].label}>
        {faqGroups[group].items.map(([question, answer], index) => (
          <DisclosureItem key={question} id={`faq-${group}-${index}`} title={question}
            open={open === index} onToggle={() => setOpen(open === index ? null : index)}
            className="faq-item" triggerClassName="faq-trigger" panelClassName="faq-answer">
            <p>{answer}</p>
          </DisclosureItem>
        ))}
      </div>
      <div className="faq-links">
        <a href={lineOaConfig.addFriendUrl} target="_blank" rel="noreferrer">到 LINE 詢問 ↗</a>
        <a href="/privacy">隱私權政策</a>
        <a href="/refund">退款政策</a>
      </div>
    </section>
  )
}
