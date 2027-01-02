export function buildAuthRedirectUrl(origin: string, params?: Record<string, string>): string {
  const url = new URL('/', `${origin.replace(/\/$/, '')}/`)
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value) {
        url.searchParams.set(key, value)
      }
    }
  }
  return url.toString()
}


// Rebuild only supported parent destinations. Never carry tokens or arbitrary URLs.
export function parentDestination(path: string): string | null {
  if (!/^\/(materials\/[\w-]+|billing)(?:[?#]|$)/.test(path)) return null
  const url = new URL(path, 'https://local.invalid')
  if (url.pathname === '/billing') {
    const child = url.searchParams.get('childId')
    return child && /^[\w-]+$/.test(child) ? `/billing?childId=${child}` : '/billing'
  }
  if (!/^\/materials\/[\w-]+$/.test(url.pathname)) return null
  if (url.searchParams.get('view') === 'preview') return url.pathname + '?view=preview'
  return url.pathname + (url.hash === '#results' || url.hash === '#stage-3' ? url.hash : '')
}
