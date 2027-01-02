// Short-lived display hint for the dashboard transition. No history or browser storage.
let heading: { id: string; title: string } | undefined

export function rememberHeading(id: string, title?: string | null) {
  if (!title) return
  const hint = { id, title }
  heading = hint
  setTimeout(() => { if (heading === hint) heading = undefined }, 1000)
}

export function pendingHeading(id: string) {
  return heading?.id === id ? heading.title : undefined
}
