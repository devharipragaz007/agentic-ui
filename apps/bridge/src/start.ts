import type { FastifyInstance } from 'fastify'

import { buildApp } from './app.js'
import { loadBridgeConfig } from './config.js'

type Listen = (app: FastifyInstance, host: string, port: number) => Promise<unknown>

const defaultListen: Listen = (app, host, port) => app.listen({ host, port })

export async function startBridge(listen: Listen = defaultListen): Promise<FastifyInstance> {
  const { host, port } = loadBridgeConfig()
  const app = buildApp()
  await listen(app, host, port)
  return app
}

export function reportStartFailure(error: unknown): void {
  const message = error instanceof Error ? error.message : 'Unknown error'
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
}
