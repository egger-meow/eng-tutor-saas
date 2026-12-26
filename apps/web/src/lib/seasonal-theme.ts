export type SeasonalTheme = 'default' | 'lunar-new-year'

/**
 * Resolves the active seasonal theme without breaking SSR/Vitest.
 * Precedence:
 * 1. Explicit URL query override (`?theme=cny`, `?theme=lunar-new-year`, or `?theme=default`)
 * 2. Build-time environment flag (`VITE_SEASONAL_THEME=lunar-new-year`)
 */
export function getActiveSeasonalTheme(search?: string): SeasonalTheme {
  const rawSearch = search !== undefined
    ? search
    : (typeof window !== 'undefined' ? window.location.search : '')

  if (rawSearch) {
    const params = new URLSearchParams(rawSearch)
    const param = params.get('theme')?.trim().toLowerCase()
    if (param === 'cny' || param === 'lunar-new-year') {
      return 'lunar-new-year'
    }
    if (param === 'default' || param === 'off') {
      return 'default'
    }
  }

  const envTheme = typeof import.meta !== 'undefined'
    ? (import.meta.env?.VITE_SEASONAL_THEME as string | undefined)
    : undefined

  if (envTheme === 'lunar-new-year' || envTheme === 'cny') {
    return 'lunar-new-year'
  }

  return 'default'
}
