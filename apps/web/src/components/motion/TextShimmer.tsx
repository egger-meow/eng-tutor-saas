import type { ReactNode } from 'react'

type TextShimmerProps = {
  children: ReactNode
  className?: string
}

/**
 * Subtle editorial shimmer highlight for featured badges and seasonal kickers.
 * Falls back to static crisp text under prefers-reduced-motion: reduce.
 */
export function TextShimmer({ children, className = '' }: TextShimmerProps) {
  return <span className={`text-shimmer ${className}`.trim()}>{children}</span>
}
