import { afterEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { useResetOnPageReturn } from './use-reset-on-page-return'

function TestHarness({ onReturn }: { onReturn: () => void }) {
  useResetOnPageReturn(onReturn)
  return React.createElement('div', null, 'ok')
}

describe('useResetOnPageReturn', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders safely in SSR without window/document', () => {
    const onReturn = vi.fn()
    const html = renderToStaticMarkup(React.createElement(TestHarness, { onReturn }))
    expect(html).toContain('ok')
    expect(onReturn).not.toHaveBeenCalled()
  })
})
