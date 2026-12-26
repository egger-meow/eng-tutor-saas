import type { Route } from '../../app/routes'
import type { SeasonalTheme } from '../../lib/seasonal-theme'

type RouteName = Route['name']

const EXCLUDED_ROUTES = new Set<RouteName>([
  'study',
  'study-material',
  'material',
  'authenticated-material',
  'pay',
  'auth-callback',
])

type LunarNewYearDecorProps = {
  theme: SeasonalTheme
  routeName: RouteName
}

/**
 * Pure visual Lunar New Year accent (no unapproved marketing copy).
 * Excluded on study/reading surfaces so student focus is never disrupted.
 */
export function LunarNewYearDecor({ theme, routeName }: LunarNewYearDecorProps) {
  if (theme !== 'lunar-new-year' || EXCLUDED_ROUTES.has(routeName)) {
    return null
  }

  return <div className="cny-top-hairline" aria-hidden="true" />
}
