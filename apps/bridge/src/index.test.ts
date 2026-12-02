import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  startBridge: vi.fn(() => Promise.resolve({ close: () => Promise.resolve() })),
  reportStartFailure: vi.fn(),
}))

vi.mock('./start.js', () => ({
  startBridge: mocks.startBridge,
  reportStartFailure: mocks.reportStartFailure,
}))

describe('bridge entry', () => {
  beforeEach(() => {
    vi.resetModules()
    mocks.startBridge.mockReset()
    mocks.reportStartFailure.mockReset()
    mocks.startBridge.mockResolvedValue({ close: () => Promise.resolve() })
  })

  it('starts the bridge', async () => {
    await import('./index.js')
    expect(mocks.startBridge).toHaveBeenCalledOnce()
  })

  it('reports a rejected start', async () => {
    const failure = new Error('listen failed')
    mocks.startBridge.mockRejectedValue(failure)
    await import('./index.js')
    await vi.waitFor(() => {
      expect(mocks.reportStartFailure).toHaveBeenCalledWith(failure)
    })
  })
})
