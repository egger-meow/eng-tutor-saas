import { useId, useState, type ReactNode } from 'react'

/** Keep contents mounted so closing a panel never discards an in-progress edit. */
export function Reveal({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  return <div className="interaction-reveal" data-open={open} aria-hidden={!open} inert={!open}>
    <div className="interaction-reveal-clip"><div id={id}>{children}</div></div>
  </div>
}

export type DisclosureProps = {
  title: string
  hint?: string
  children: ReactNode
  className?: string
  triggerClassName?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  closedLabel?: string
  openLabel?: string
}

export function Disclosure({
  title,
  hint,
  children,
  className = '',
  triggerClassName = '',
  open: controlledOpen,
  onOpenChange,
  closedLabel = '展開',
  openLabel = '收起',
}: DisclosureProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isOpen = controlledOpen ?? internalOpen
  const id = useId()

  function handleToggle() {
    const next = !isOpen
    if (controlledOpen === undefined) {
      setInternalOpen(next)
    }
    onOpenChange?.(next)
  }

  return <div className={`learning-disclosure ${className}`.trim()} data-open={isOpen}>
    <button
      type="button"
      className={`learning-disclosure-trigger ${triggerClassName}`.trim()}
      aria-expanded={isOpen}
      aria-controls={id}
      onClick={handleToggle}
    >
      <span className="learning-disclosure-label"><span>{title}</span>{hint && <span className="learning-disclosure-hint">{hint}</span>}</span>
      <span className="learning-disclosure-state" aria-hidden="true">{isOpen ? openLabel : closedLabel}<svg viewBox="0 0 20 20" width="20" height="20"><path d="m5 7 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
    </button>
    <Reveal open={isOpen} id={id}><div className="learning-disclosure-content">{children}</div></Reveal>
  </div>
}
