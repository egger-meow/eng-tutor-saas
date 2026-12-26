type BorderBeamProps = {
  className?: string
}

/**
 * Pure-CSS subtle warm-gold/forest light trace border accent for featured cards.
 * Automatically hidden under prefers-reduced-motion: reduce.
 */
export function BorderBeam({ className = '' }: BorderBeamProps) {
  return <span className={`border-beam ${className}`.trim()} aria-hidden="true" />
}
