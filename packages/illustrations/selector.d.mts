type Illustration = Record<'version' | 'subject' | 'venue' | 'sky' | 'horizon' | 'frame' | 'detail' | 'palette' | 'facing', string>
export const catalogV11: Array<{ id: string; name: string; sites: string[]; tags: string[] }>
export function selectIllustration(pkg: {
  metadata: { rendererVersion?: string; schemaVersion: string; jobId: string; weekNumber: number }
  studentLesson: { reading: { title: string; contextZh: string } }
}): Illustration | null
export function illustrationUrl(recipe: unknown): string | null
