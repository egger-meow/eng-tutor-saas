import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LandingPage } from './LandingPage'

describe('landing onboarding placement', () => {
  it('shows illustrated materials before the form, with longer practice and explanations after it', () => {
    const html = renderToStaticMarkup(<LandingPage
      enrollment={{ status: 'open', capacity: 100, remaining: 99, activeCount: 1 }}
    />)
    const order = ['hero-title', 'edition', 'highlights', 'reviewer', 'walkthrough', 'onboarding', 'samples', 'assessment', 'personalization']
    let previous = -1
    for (const id of order) {
      const position = html.indexOf(`id="${id}"`)
      expect(position, id).toBeGreaterThan(previous)
      previous = position
    }
    const edition = html.slice(html.indexOf('id="edition"'), html.indexOf('id="highlights"'))
    expect(edition).toContain('class="preview-excerpt"')
    expect(edition).toContain('href="/sample?story=last-shot"')
    expect(edition).toContain('class="button edition-cta" href="/#onboarding"')
  })
})
