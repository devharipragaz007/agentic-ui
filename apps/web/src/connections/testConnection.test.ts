import { ConnectionSchema, type Connection } from '@agentic-ui/shared'
import { http, HttpResponse, delay } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  CONNECTION_TEST_CONNECTED,
  CONNECTION_TEST_NOT_AG_UI,
  CONNECTION_TEST_TIMEOUT,
  CONNECTION_TEST_UNAUTHORIZED,
  CONNECTION_TEST_UNREACHABLE,
  fetchWithLocalAbort,
  testAgentConnection,
} from './testConnection'

const server = setupServer()
const url = 'http://agent.test/run'

const runStarted = {
  type: 'RUN_STARTED',
  threadId: 'thread-1',
  runId: 'run-1',
  protocolVersion: '1.0',
}
const runFinished = { type: 'RUN_FINISHED', threadId: 'thread-1', runId: 'run-1' }

function sse(events: unknown[]): string {
  return events.map((event) => `data: ${JSON.stringify(event)}`).join('\n\n') + '\n\n'
}

function connection(overrides: Partial<Connection> = {}): Connection {
  return ConnectionSchema.parse({
    id: 'conn-1',
    name: 'Local',
    type: 'agui-direct',
    url,
    ...overrides,
  })
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

describe('testAgentConnection', () => {
  it('sends a minimal AG-UI run and reports Connected', async () => {
    let method = ''
    let accept = ''
    let body = ''
    server.use(
      http.post(url, async ({ request }) => {
        method = request.method
        accept = request.headers.get('accept') ?? ''
        body = await request.text()
        return new HttpResponse(sse([runStarted, runFinished]), {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        })
      }),
    )

    const message = await testAgentConnection(connection())
    const parsed: unknown = JSON.parse(body)
    expect(message).toBe(CONNECTION_TEST_CONNECTED)
    expect(message).toBe('Connected')
    expect(method).toBe('POST')
    expect(accept).toContain('text/event-stream')
    expect(parsed).toMatchObject({
      messages: [{ role: 'user', content: 'ping' }],
    })
  })

  it('calls the method saved on the connection', async () => {
    let method = ''
    let body = ''
    server.use(
      http.put(url, async ({ request }) => {
        method = request.method
        body = await request.text()
        return new HttpResponse(sse([runStarted, runFinished]), {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        })
      }),
    )
    const message = await testAgentConnection(connection({ method: 'PUT' }))
    const parsed: unknown = JSON.parse(body)
    expect(message).toBe('Connected')
    expect(method).toBe('PUT')
    expect(parsed).toMatchObject({ messages: [{ role: 'user', content: 'ping' }] })
  })

  it('calls GET without a request body', async () => {
    let method = ''
    server.use(
      http.get(url, ({ request }) => {
        method = request.method
        return new HttpResponse(sse([runStarted, runFinished]), {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        })
      }),
    )
    const message = await testAgentConnection(connection({ method: 'GET' }))
    expect(message).toBe('Connected')
    expect(method).toBe('GET')
  })

  it('forwards headers and still connects when an agent id is set', async () => {
    let authorization = ''
    let tenant = ''
    server.use(
      http.post(url, ({ request }) => {
        authorization = request.headers.get('authorization') ?? ''
        tenant = request.headers.get('x-tenant') ?? ''
        return new HttpResponse(sse([runStarted, runFinished]), {
          status: 200,
          headers: { 'Content-Type': 'Text/Event-Stream' },
        })
      }),
    )

    const message = await testAgentConnection(
      connection({
        agentId: 'planner',
        headers: [
          { key: 'Authorization', value: 'Bearer dev' },
          { key: 'X-Tenant', value: 'local' },
        ],
      }),
    )
    expect(message).toBe('Connected')
    expect(authorization).toBe('Bearer dev')
    expect(tenant).toBe('local')
  })

  it('reports 401 without the response body or a stack', async () => {
    server.use(
      http.post(url, () => {
        const response = new Response('Error: secret\n    at Agent.run', { status: 401 })
        response.headers.delete('content-type')
        return response
      }),
    )
    const message = await testAgentConnection(connection())
    expect(message).toBe(CONNECTION_TEST_UNAUTHORIZED)
    expect(message).toBe('Unauthorized (401). Check the development token.')
    expect(message).not.toContain('secret')
    expect(message).not.toContain('at Agent.run')
  })

  it('reports a network failure as unreachable', async () => {
    server.use(http.post(url, () => HttpResponse.error()))
    const message = await testAgentConnection(connection())
    expect(message).toBe(CONNECTION_TEST_UNREACHABLE)
    expect(message).toBe('Unreachable. Check the URL and that the agent is running.')
    expect(message).not.toContain('TypeError')
  })

  it('reports a non-AG-UI response', async () => {
    server.use(http.post(url, () => HttpResponse.json({ ok: true })))
    const message = await testAgentConnection(connection())
    expect(message).toBe(CONNECTION_TEST_NOT_AG_UI)
    expect(message).toBe('That URL is not an AG-UI endpoint.')
  })

  it('reports an event stream that does not start a run as not AG-UI', async () => {
    server.use(
      http.post(url, () => {
        return new HttpResponse(
          sse([{ type: 'TEXT_MESSAGE_START', messageId: 'msg-1', role: 'assistant' }]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        )
      }),
    )
    expect(await testAgentConnection(connection())).toBe('That URL is not an AG-UI endpoint.')
  })

  it('reports an empty event stream as not AG-UI', async () => {
    server.use(
      http.post(url, () => {
        return new HttpResponse(': keep-alive\n\n', {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        })
      }),
    )
    expect(await testAgentConnection(connection())).toBe('That URL is not an AG-UI endpoint.')
  })

  it('reports a data frame that is not JSON as not AG-UI', async () => {
    server.use(
      http.post(url, () => {
        return new HttpResponse('data: not-json\n\n', {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        })
      }),
    )
    expect(await testAgentConnection(connection())).toBe('That URL is not an AG-UI endpoint.')
  })

  it('reports a JSON data frame that is not an AG-UI event as not AG-UI', async () => {
    server.use(
      http.post(url, () => {
        return new HttpResponse('data: {"hello":1}\n\n', {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        })
      }),
    )
    expect(await testAgentConnection(connection())).toBe('That URL is not an AG-UI endpoint.')
  })

  it('calls fetch when no abort signal is provided', async () => {
    server.use(http.post(url, () => HttpResponse.text('ok')))
    const missing = await fetchWithLocalAbort(url, { method: 'POST' })
    expect(missing.status).toBe(200)
    const explicitNull = await fetchWithLocalAbort(url, { method: 'POST', signal: null })
    expect(explicitNull.status).toBe(200)
  })

  it('wraps a non-error fetch rejection', async () => {
    const original = globalThis.fetch
    globalThis.fetch = () => {
      const thenable = {
        then(resolve: (value: Response) => void, reject: (reason: unknown) => void) {
          reject(resolve.name)
        },
      }
      return thenable as unknown as Promise<Response>
    }
    try {
      await expect(
        fetchWithLocalAbort(url, { method: 'POST', signal: new AbortController().signal }),
      ).rejects.toThrow('The connection test failed.')
    } finally {
      globalThis.fetch = original
    }
  })

  it('cancels an open body when the signal aborts after the response', async () => {
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('hello'))
      },
    })
    server.use(http.post(url, () => new HttpResponse(stream)))
    const controller = new AbortController()
    const response = await fetchWithLocalAbort(url, { method: 'POST', signal: controller.signal })
    const body = response.body
    if (body === null) {
      throw new Error('expected a body')
    }
    const cancel = vi.spyOn(body, 'cancel')
    controller.abort()
    expect(cancel).toHaveBeenCalledOnce()
  })

  it('ignores abort after a response that has no body', async () => {
    server.use(http.post(url, () => new HttpResponse(null, { status: 204 })))
    const controller = new AbortController()
    const response = await fetchWithLocalAbort(url, { method: 'POST', signal: controller.signal })
    controller.abort()
    expect(response.body).toBeNull()
  })

  it('rejects before fetching when the signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      fetchWithLocalAbort(url, { method: 'POST', signal: controller.signal }),
    ).rejects.toThrow('The operation was aborted.')
  })

  it('reports a timed-out run', async () => {
    server.use(
      http.post(url, async () => {
        await delay(5_000)
        return new HttpResponse('late', { status: 200 })
      }),
    )
    const message = await testAgentConnection(connection(), { timeoutMs: 30 })
    expect(message).toBe(CONNECTION_TEST_TIMEOUT)
    expect(message).toBe('The connection test timed out.')
  })
})
