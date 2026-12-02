import { buildApp } from './app.js'
import { loadBridgeConfig } from './config.js'

async function main() {
  const { host, port } = loadBridgeConfig()
  const app = buildApp()
  await app.listen({ host, port })
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown error'
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
})
