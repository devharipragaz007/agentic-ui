import { HttpAgent } from '@ag-ui/client'
import type { Connection } from '@agentic-ui/shared'

import { fetchWithLocalAbort } from './browserFetch'

type AgentFetch = (url: string, requestInit: RequestInit) => Promise<Response>

type CreateAgentOptions = {
  threadId: string
  fetch?: AgentFetch | undefined
}

export function createAgent(connection: Connection, options: CreateAgentOptions): HttpAgent {
  const send = options.fetch ?? fetchWithLocalAbort
  return new HttpAgent({
    url: connection.url,
    headers: headersToRecord(connection.headers),
    threadId: options.threadId,
    ...(connection.agentId !== undefined ? { agentId: connection.agentId } : {}),
    fetch: (url, requestInit) => {
      const next: RequestInit = { ...requestInit, method: connection.method }
      if (connection.method === 'GET') {
        delete next.body
      }
      return send(url, next)
    },
  })
}

function headersToRecord(headers: Connection['headers']): Record<string, string> {
  const record: Record<string, string> = {}
  if (headers === undefined) {
    return record
  }
  for (const header of headers) {
    record[header.key] = header.value
  }
  return record
}
