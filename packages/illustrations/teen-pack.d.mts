export const teenSubjectIds: string[]
export const teenSubjects: Record<string, { topic: string; name: string; sites: string[]; art: string }>
export function teenOptions(subject: string, venue: string): Record<string, string[]>
export function deckTeen(options?: { subject?: string; venue?: string; seed?: number }): {
  size: number
  at(i: number): Record<'subject' | 'venue' | 'sky' | 'horizon' | 'frame' | 'detail' | 'palette' | 'facing', string>
}
export function renderTeen(
  recipe: Record<'subject' | 'venue' | 'sky' | 'horizon' | 'frame' | 'detail' | 'palette' | 'facing', string>,
  only?: string,
): string
