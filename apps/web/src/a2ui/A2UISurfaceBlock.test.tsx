import { render, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { A2UISurfaceBlock } from './A2UISurfaceBlock'

describe('A2UISurfaceBlock', () => {
  it('leaves the host empty when the operations do not create that surface', async () => {
    const { container, unmount } = render(
      <A2UISurfaceBlock
        surfaceId="missing"
        operations={[]}
        busyComponentId={null}
        onAction={() => 'ignored'}
      />,
    )
    await waitFor(() => {
      expect(container.querySelector('[data-scheme]')).toHaveAttribute('data-scheme', 'light')
    })
    expect(container.querySelector('[data-surface-id="missing"]')?.childElementCount).toBe(0)
    unmount()
  })
})
