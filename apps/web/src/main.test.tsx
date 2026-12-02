import { describe, expect, it, vi } from 'vitest'

describe('main', () => {
  it('mounts the app when #root exists', async () => {
    const render = vi.fn()
    const createRoot = vi.fn(() => ({ render }))
    vi.doMock('react-dom/client', () => ({ createRoot }))
    document.body.innerHTML = '<div id="root"></div>'
    await import('./main')
    expect(createRoot).toHaveBeenCalled()
    expect(render).toHaveBeenCalled()
  })

  it('throws when #root is missing', async () => {
    vi.resetModules()
    document.body.innerHTML = ''
    vi.doMock('react-dom/client', () => ({
      createRoot: vi.fn(),
    }))
    await expect(import('./main')).rejects.toThrow('Root element #root not found')
  })
})
