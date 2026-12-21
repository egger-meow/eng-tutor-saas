type Illustration = Record<'version' | 'subject' | 'venue' | 'sky' | 'horizon' | 'frame' | 'detail' | 'palette' | 'facing', string>
export const VALID_ILLUSTRATION_SUBJECTS: Record<string, string[]>
export const catalogV11: Array<{ id: string; name: string; sites: string[]; tags: string[] }>
export function validateAuthorIllustrationChoice(
  choice: unknown,
  options?: { includeTeenPack?: boolean },
): { valid: boolean; reason?: string }
export function renderAuthorIllustrationCatalog(): string
export function selectIllustration(pkg: {
  metadata: { rendererVersion?: string; schemaVersion: string; jobId: string; weekNumber: number }
  studentLesson: {
    reading: {
      title: string
      contextZh: string
      illustration?: { subject: string; venue?: string; mood?: string; captionZh?: string } | null
    }
  }
}): Illustration | null
export function illustrationUrl(recipe: unknown): string | null
