import { EventSchemas } from '@ag-ui/core/schemas'
import { EventType, HttpAgent } from '@ag-ui/client'
import type { Connection } from '@agentic-ui/shared'

export const CONNECTION_TEST_CONNECTED = 'Connected'
export const CONNECTION_TEST_UNREACHABLE =
  'Unreachable. Check the URL and that the agent is running.'
export const CONNECTION_TEST_UNAUTHORIZED = 'Unauthorized (401). Check the development token.'
export const CONNECTION_TEST_NOT_AG_UI = 'That URL is not an AG-UI endpoint.'
export const CONNECTION_TEST_TIMEOUT = 'The connection test timed out.'

const DEFAULT_TIMEOUT_MS = 10_000

type Capture = {
  status: number | null
  contentType: string
  body: string
  timedOut: boolean
  bodyReady: Promise<string> | null
}

export async function testAgentConnection(
  connection: Connection,
  options?: { timeoutMs?: number | undefined },
): Promise<string> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const captured: Capture = {
    status: null,
    contentType: '',
    body: '',
    timedOut: false,
    bodyReady: null,
  }

  const agent = new HttpAgent({
    url: connection.url,
    headers: headersToRecord(connection.headers),
    threadId: crypto.randomUUID(),
    ...(connection.agentId !== undefined ? { agentId: connection.agentId } : {}),
    fetch: async (url, requestInit) => {
      const response = await fetchWithLocalAbort(url, requestInit)
      captured.status = response.status
      captured.contentType = response.headers.get('content-type') ?? ''
      // HttpAgent treats any finished 200 as success, including HTML and JSON.
      // Keep the body so a non-event-stream reply is not reported as Connected.
      captured.bodyReady = response.clone().text()
      return response
    },
  })

  agent.addMessage({
    id: crypto.randomUUID(),
    role: 'user',
    content: 'ping',
  })

  const timer = setTimeout(() => {
    captured.timedOut = true
    agent.abortRun()
  }, timeoutMs)

  try {
    await agent.runAgent({ runId: crypto.randomUUID() })
  } catch {
    // The client error includes a stack. The message shown below does not.
  } finally {
    clearTimeout(timer)
  }

  if (captured.bodyReady !== null) {
    captured.body = await captured.bodyReady
  }

  return classify(captured)
}

// jsdom's AbortSignal is not undici's AbortSignal, so passing it through to fetch throws.
// Listen for abort ourselves and call fetch without that signal.
export function fetchWithLocalAbort(url: string, requestInit: RequestInit): Promise<Response> {
  const { signal, ...rest } = requestInit
  if (signal?.aborted === true) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'))
  }
  const pending = fetch(url, rest)
  if (signal === undefined || signal === null) {
    return pending
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('The operation was aborted.', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    pending.then(
      (response) => {
        signal.removeEventListener('abort', onAbort)
        resolve(response)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort)
        reject(error instanceof Error ? error : new Error('The connection test failed.'))
      },
    )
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

function classify(captured: Capture): string {
  if (captured.status === 401) {
    return CONNECTION_TEST_UNAUTHORIZED
  }
  if (captured.status !== null) {
    return isAgUiEventStream(captured.contentType, captured.body)
      ? CONNECTION_TEST_CONNECTED
      : CONNECTION_TEST_NOT_AG_UI
  }
  if (captured.timedOut) {
    return CONNECTION_TEST_TIMEOUT
  }
  return CONNECTION_TEST_UNREACHABLE
}

function isAgUiEventStream(contentType: string, body: string): boolean {
  if (!contentType.toLowerCase().includes('text/event-stream')) {
    return false
  }
  const dataLine = body
    .replaceAll('\r\n', '\n')
    .split('\n')
    .find((line) => line.startsWith('data:'))
  if (dataLine === undefined) {
    return false
  }
  try {
    const parsed: unknown = JSON.parse(dataLine.slice(5).trimStart())
    const event = EventSchemas.parse(parsed)
    return event.type === EventType.RUN_STARTED
  } catch {
    return false
  }
}
