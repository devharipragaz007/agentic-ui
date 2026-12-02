import { createServer } from 'node:net'

import type { FastifyInstance } from 'fastify'
import { afterEach, describe, expect, it } from 'vitest'

import { reportStartFailure, startBridge } from './start'

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (address === null || typeof address === 'string') {
        server.close()
        reject(new Error('Could not allocate a port'))
        return
      }
      const { port } = address
      server.close(() => {
        resolve(port)
      })
    })
  })
}

describe('startBridge', () => {
  const previousPort = process.env.BRIDGE_PORT
  const previousHost = process.env.BRIDGE_HOST

  afterEach(() => {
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
    process.exitCode = undefined
  })

  it('listens on the configured host and port', async () => {
    const port = await freePort()
    process.env.BRIDGE_PORT = String(port)
    process.env.BRIDGE_HOST = '127.0.0.1'
    const app = await startBridge()
    await app.close()
  })

  it('uses an injected listener', async () => {
    process.env.BRIDGE_PORT = '8787'
    process.env.BRIDGE_HOST = '127.0.0.1'
    let seenHost = ''
    let seenPort = 0
    const app = await startBridge((instance: FastifyInstance, host: string, port: number) => {
      seenHost = host
      seenPort = port
      return Promise.resolve()
    })
    expect(seenHost).toBe('127.0.0.1')
    expect(seenPort).toBe(8787)
    await app.close()
  })
})

describe('reportStartFailure', () => {
  afterEach(() => {
    process.exitCode = undefined
  })

  it('writes Error messages', () => {
    reportStartFailure(new Error('boom'))
    expect(process.exitCode).toBe(1)
  })

  it('writes a fallback for non-Error failures', () => {
    reportStartFailure('nope')
    expect(process.exitCode).toBe(1)
  })
})
