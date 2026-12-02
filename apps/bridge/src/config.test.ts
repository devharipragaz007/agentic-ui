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

  it('throws when port is not a number', () => {
    expect(() => loadBridgeConfig({ BRIDGE_PORT: 'nope' })).toThrow(
      'BRIDGE_PORT must be a positive number',
    )
  })

  it('throws when port is not positive', () => {
    expect(() => loadBridgeConfig({ BRIDGE_PORT: '0' })).toThrow(
      'BRIDGE_PORT must be a positive number',
    )
    expect(() => loadBridgeConfig({ BRIDGE_PORT: '-1' })).toThrow(
      'BRIDGE_PORT must be a positive number',
    )
  })

  it('reads process.env when no env is passed', () => {
    const previousPort = process.env.BRIDGE_PORT
    const previousHost = process.env.BRIDGE_HOST
    delete process.env.BRIDGE_PORT
    delete process.env.BRIDGE_HOST
    expect(loadBridgeConfig()).toEqual({ host: '0.0.0.0', port: 8787 })
    if (previousPort === undefined) {
      delete process.env.BRIDGE_PORT
    } else {
      process.env.BRIDGE_PORT = previousPort
    }
    if (previousHost === undefined) {
      delete process.env.BRIDGE_HOST
    } else {
      process.env.BRIDGE_HOST = previousHost
    }
  })
})
