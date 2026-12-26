import { useRef, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'

type SpotlightCardProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode
  spotlightColor?: string
}

/**
 * Editorial paper card with subtle pointer-tracking radial highlight.
 * Automatically disables pointer spotlight when reduced motion is preferred.
 */
export function SpotlightCard({
  children,
  className = '',
  spotlightColor = 'rgba(196, 147, 63, 0.14)',
  onMouseMove,
  style,
  ...props
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()

  function handleMouseMove(event: MouseEvent<HTMLDivElement>) {
    onMouseMove?.(event)
    if (reduceMotion || !cardRef.current) return
    const rect = cardRef.current.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    cardRef.current.style.setProperty('--spot-x', `${x}px`)
    cardRef.current.style.setProperty('--spot-y', `${y}px`)
  }

  return (
    <div
      ref={cardRef}
      className={`spotlight-card ${className}`.trim()}
      style={{
        '--spot-color': spotlightColor,
        ...style,
      } as React.CSSProperties}
      onMouseMove={handleMouseMove}
      {...props}
    >
      {children}
    </div>
  )
}
