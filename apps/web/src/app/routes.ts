export type RouteName =
  | 'landing'
  | 'about'
  | 'guide'
  | 'sample'
  | 'schools'
  | 'waitlist'
  | 'checkup'
  | 'material'
  | 'study'
  | 'study-material'
  | 'pay'
  | 'authenticated-material'
  | 'dashboard'
  | 'assessment'
  | 'child-new'
  | 'child-overview'
  | 'child-edit'
  | 'child-materials'
  | 'child-assessment'
  | 'feedback'
  | 'parent-guide-feedback'
  | 'billing'
  | 'announcements'
  | 'announcement-detail'
  | 'privacy'
  | 'terms'
  | 'refund'
  | 'auth-callback'

export type Route = {
  name: RouteName
  params: Record<string, string>
  path: string
}

const staticRoutes = new Map<string, RouteName>([
  ['/', 'landing'],
  ['/about', 'about'],
  ['/guide', 'guide'],
  ['/sample', 'sample'],
  ['/schools', 'schools'],
  ['/waitlist', 'waitlist'],
  ['/checkup', 'checkup'],
  ['/material', 'material'],
  ['/study', 'study'],
  ['/pay', 'pay'],
  ['/dashboard', 'dashboard'],
  ['/assessment', 'assessment'],
  ['/announcements', 'announcements'],
  ['/parent-guide-feedback', 'parent-guide-feedback'],
  ['/children', 'child-overview'],
  ['/children/new', 'child-new'],
  ['/billing', 'billing'],
  ['/privacy', 'privacy'],
  ['/terms', 'terms'],
  ['/refund', 'refund'],
  ['/auth/callback', 'auth-callback'],
])

function cleanPath(pathname: string) {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] || '/'
  return withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, '') : withoutQuery
}

export function parseRoute(pathname: string): Route {
  const path = cleanPath(pathname)
  const staticName = staticRoutes.get(path)
  if (staticName) return { name: staticName, params: {}, path }

  const announcementMatch = path.match(/^\/announcements\/([^/]+)$/)
  if (announcementMatch) {
    return { name: 'announcement-detail', params: { id: decodeURIComponent(announcementMatch[1]) }, path }
  }

  const childMatch = path.match(/^\/children\/([^/]+)(?:\/(edit|materials|assessment))?$/)
  if (childMatch) {
    const [, id, childAction] = childMatch
    const name = childAction === 'edit'
      ? 'child-edit'
      : childAction === 'materials'
        ? 'child-materials'
        : childAction === 'assessment'
          ? 'child-assessment'
          : 'child-overview'
    return { name, params: { id: decodeURIComponent(id) }, path }
  }

  const feedbackMatch = path.match(/^\/feedback\/([^/]+)$/)
  if (feedbackMatch) {
    return { name: 'feedback', params: { materialId: decodeURIComponent(feedbackMatch[1]) }, path }
  }

  const materialMatch = path.match(/^\/materials\/([^/]+)$/)
  if (materialMatch) return { name: 'authenticated-material', params: { materialId: decodeURIComponent(materialMatch[1]) }, path }

  const studyMatch = path.match(/^\/study\/([^/]+)$/)
  if (studyMatch) return { name: 'study-material', params: { materialId: decodeURIComponent(studyMatch[1]) }, path }

  return { name: 'landing', params: {}, path: '/' }
}
