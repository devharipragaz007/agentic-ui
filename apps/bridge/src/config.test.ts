import { describe, expect, it } from 'vitest'

import { loadBridgeConfig } from './config'

describe('loadBridgeConfig', () => {
  it('uses defaults when env vars are missing', () => {
    expect(loadBridgeConfig({})).toEqual({ host: '0.0.0.0', port: 8787 })
  })

  it('reads host and port from env', () => {
    expect(
      loadBridgeConfig({
        BRIDGE_HOST: '127.0.0.1',
        BRIDGE_PORT: '9000',
      }),
    ).toEqual({ host: '127.0.0.1', port: 9000 })
  })

  it('throws when port is invalid', () => {
    expect(() => loadBridgeConfig({ BRIDGE_PORT: 'nope' })).toThrow(
      'BRIDGE_PORT must be a positive number',
    )
  })
})
