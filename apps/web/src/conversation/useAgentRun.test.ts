import { ConnectionSchema, type Connection } from '@agentic-ui/shared'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createActionRequest, type ActionRequest } from '../a2ui/actionPayload'
import {
  AGENT_CONNECTION_LOST,
  AGENT_RUN_ERROR,
  applyRoutedSurfaces,
  useAgentRun,
  waitForRetry,
  type RetrySleep,
  type TranscriptMessage,
} from './useAgentRun'

type MockAgent = {
  url: string
  threadId: string | undefined
  headers: Record<string, string>
  agentId: string | undefined
  messages: { id: string; role: string; content?: string }[]
  abort: () => void
}

type Subscriber = Record<string, (params: never) => void>

const control = vi.hoisted(() => {
  const state: {
    agents: MockAgent[]
    run: (agent: MockAgent, subscriber?: Subscriber, parameters?: unknown) => Promise<void>
  } = {
    agents: [],
    run: () => Promise.resolve(),
  }
  return state
})

vi.mock('@ag-ui/client', () => {
  class HttpAgent {
    url: string
    threadId: string | undefined
    headers: Record<string, string>
    agentId: string | undefined
    messages: { id: string; role: string; content?: string }[] = []
    abort = () => undefined
    constructor(config: {
      url: string
      threadId?: string
      headers?: Record<string, string>
      agentId?: string
    }) {
      this.url = config.url
      this.threadId = config.threadId
      this.headers = config.headers ?? {}
      this.agentId = config.agentId
      control.agents.push(this)
    }
    addMessage(message: { id: string; role: string; content?: string }) {
      this.messages.push(message)
    }
    abortRun() {
      this.abort()
    }
    runAgent(parameters: unknown, subscriber?: Subscriber) {
      return control.run(this, subscriber, parameters)
    }
  }
  return { HttpAgent, EventType: { RUN_STARTED: 'RUN_STARTED' } }
})

function actionRequest(): ActionRequest {
  return createActionRequest(
    {
      name: 'submit',
      surfaceId: 'request-form',
      sourceComponentId: 'submit',
      timestamp: '2026-12-04T12:00:00Z',
      context: { name: 'Ada' },
    },
    '11111111-1111-4111-8111-111111111111',
  )
}

function idempotencyKeyOf(parameters: unknown): string {
  if (typeof parameters !== 'object' || parameters === null) {
    throw new Error('Missing run parameters')
  }
  const forwarded: unknown = Reflect.get(parameters, 'forwardedProps')
  if (typeof forwarded !== 'object' || forwarded === null) {
    throw new Error('Missing forwardedProps')
  }
  const envelope: unknown = Reflect.get(forwarded, 'a2uiAction')
  if (typeof envelope !== 'object' || envelope === null) {
    throw new Error('Missing a2uiAction')
  }
  const key: unknown = Reflect.get(envelope, 'idempotencyKey')
  if (typeof key !== 'string') {
    throw new Error('Missing idempotency key')
  }
  return key
}

function connection(overrides: Partial<Connection> = {}): Connection {
  return ConnectionSchema.parse({
    id: crypto.randomUUID(),
    name: 'Local',
    type: 'agui-direct',
    url: 'http://agent.test/run',
    ...overrides,
  })
}

function emit(subscriber: Subscriber | undefined, name: string, event: Record<string, unknown>) {
  subscriber?.[name]?.({ event } as never)
}

function renderAgent(options?: {
  sleep?: (milliseconds: number, signal: AbortSignal) => Promise<void>
}) {
  const current = connection()
  return renderHook(() => useAgentRun(current, options))
}

afterEach(() => {
  control.agents = []
  control.run = () => Promise.resolve()
})

describe('waitForRetry', () => {
  it('resolves when the timer fires', async () => {
    const controller = new AbortController()
    const started = Date.now()
    await waitForRetry(15, controller.signal)
    expect(Date.now() - started).toBeGreaterThanOrEqual(10)
    expect(controller.signal.aborted).toBe(false)
  })

  it('resolves immediately when the signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    await waitForRetry(1000, controller.signal)
    expect(controller.signal.aborted).toBe(true)
  })

  it('resolves early when the signal aborts while waiting', async () => {
    const controller = new AbortController()
    const pending = waitForRetry(10_000, controller.signal)
    controller.abort()
    await pending
    expect(controller.signal.aborted).toBe(true)
  })
})

describe('useAgentRun', () => {
  it('streams text onto the assistant message and returns to idle', async () => {
    control.run = (_agent, subscriber) => {
      emit(subscriber, 'onTextMessageStartEvent', {
        type: 'TEXT_MESSAGE_START',
        messageId: 'msg-1',
      })
      emit(subscriber, 'onTextMessageContentEvent', {
        type: 'TEXT_MESSAGE_CONTENT',
        messageId: 'msg-1',
        delta: 'Your ',
      })
      emit(subscriber, 'onTextMessageContentEvent', {
        type: 'TEXT_MESSAGE_CONTENT',
        messageId: 'msg-1',
        delta: 'order is confirmed.',
      })
      return Promise.resolve()
    }
    const { result } = renderAgent()
    expect(result.current.threadId).toEqual(expect.any(String))
    await act(async () => {
      await result.current.send('  hello  ')
    })
    expect(result.current.status).toBe('idle')
    expect(result.current.messages.map((message) => message.content)).toEqual([
      'hello',
      'Your order is confirmed.',
    ])
    expect(control.agents[0]?.messages.map((message) => message.role)).toEqual(['user'])
  })

  it('appends a content event that arrives before its start', async () => {
    control.run = (_agent, subscriber) => {
      emit(subscriber, 'onTextMessageContentEvent', {
        type: 'TEXT_MESSAGE_CONTENT',
        messageId: 'msg-1',
        delta: 'Hi',
      })
      return Promise.resolve()
    }
    const { result } = renderAgent()
    await act(async () => {
      await result.current.send('hello')
    })
    expect(result.current.messages[1]?.content).toBe('Hi')
  })

  it('ignores duplicate events and does not invent a surface', async () => {
    const content = { type: 'TEXT_MESSAGE_CONTENT', messageId: 'msg-1', delta: 'Hi' }
    const start = { type: 'TEXT_MESSAGE_START', messageId: 'msg-1' }
    const toolStart = { type: 'TOOL_CALL_START', toolCallId: 'call-1', toolCallName: 'lookup' }
    const toolEnd = { type: 'TOOL_CALL_END', toolCallId: 'call-1' }
    const snapshot = {
      type: 'ACTIVITY_SNAPSHOT',
      messageId: 'act-1',
      activityType: 'a2ui-surface',
    }
    const delta = { type: 'ACTIVITY_DELTA', messageId: 'act-1', activityType: 'a2ui-surface' }
    const failure = {
      type: 'RUN_ERROR',
      message: 'Upstream model request failed',
      code: 'MODEL_ERROR',
    }
    control.run = (_agent, subscriber) => {
      emit(subscriber, 'onToolCallEndEvent', toolEnd)
      emit(subscriber, 'onToolCallStartEvent', toolStart)
      emit(subscriber, 'onToolCallStartEvent', toolStart)
      emit(subscriber, 'onToolCallEndEvent', toolEnd)
      emit(subscriber, 'onToolCallEndEvent', toolEnd)
      emit(subscriber, 'onTextMessageContentEvent', content)
      emit(subscriber, 'onTextMessageStartEvent', start)
      emit(subscriber, 'onTextMessageStartEvent', start)
      emit(subscriber, 'onTextMessageContentEvent', content)
      emit(subscriber, 'onActivitySnapshotEvent', snapshot)
      emit(subscriber, 'onActivityDeltaEvent', delta)
      emit(subscriber, 'onActivitySnapshotEvent', snapshot)
      emit(subscriber, 'onActivityDeltaEvent', delta)
      emit(subscriber, 'onRunErrorEvent', failure)
      emit(subscriber, 'onRunErrorEvent', failure)
      return Promise.resolve()
    }
    const { result } = renderAgent()
    await act(async () => {
      await result.current.send('hello')
    })
    const assistant = result.current.messages.filter((message) => message.role === 'assistant')
    expect(assistant.map((message) => message.content)).toEqual(['Hi'])
    expect(assistant.some((message) => message.surfaceId !== undefined)).toBe(false)
    expect(result.current.errorMessage).toBe(AGENT_RUN_ERROR)
    expect(result.current.errorMessage).not.toContain('Upstream')
    expect(result.current.errorMessage).not.toContain('MODEL_ERROR')
    expect(result.current.status).toBe('error')
  })

  it('shows Working… while a tool call is open', async () => {
    let release: () => void = () => undefined
    control.run = (_agent, subscriber) =>
      new Promise((resolve) => {
        emit(subscriber, 'onToolCallStartEvent', {
          type: 'TOOL_CALL_START',
          toolCallId: 'call-1',
          toolCallName: 'lookup',
        })
        release = () => {
          emit(subscriber, 'onToolCallEndEvent', { type: 'TOOL_CALL_END', toolCallId: 'call-1' })
          resolve()
        }
      })
    const { result } = renderAgent()
    const pending = result.current.send('hello')
    await waitFor(() => {
      expect(result.current.working).toBe(true)
      expect(result.current.status).toBe('running')
    })
    await act(async () => {
      release()
      await pending
    })
    expect(result.current.working).toBe(false)
    expect(result.current.status).toBe('idle')
  })

  it('keeps the same thread for a follow-up and includes the assistant reply', async () => {
    control.run = (_agent, subscriber) => {
      emit(subscriber, 'onTextMessageContentEvent', {
        type: 'TEXT_MESSAGE_CONTENT',
        messageId: 'msg-1',
        delta: 'First',
      })
      return Promise.resolve()
    }
    const { result } = renderAgent()
    await act(async () => {
      await result.current.send('one')
    })
    const threadId = result.current.threadId
    control.run = (_agent, subscriber) => {
      emit(subscriber, 'onTextMessageContentEvent', {
        type: 'TEXT_MESSAGE_CONTENT',
        messageId: 'msg-2',
        delta: 'Second',
      })
      return Promise.resolve()
    }
    await act(async () => {
      await result.current.send('two')
    })
    expect(result.current.threadId).toBe(threadId)
    expect(control.agents[1]?.threadId).toBe(threadId)
    expect(control.agents[1]?.messages.map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'user',
    ])
  })

  it('starts a new thread and clears the transcript', async () => {
    control.run = () => Promise.resolve()
    const { result } = renderAgent()
    await act(async () => {
      await result.current.send('hello')
    })
    const previous = result.current.threadId
    act(() => {
      result.current.newConversation()
    })
    expect(result.current.messages).toEqual([])
    expect(result.current.threadId).not.toBe(previous)
    await act(async () => {
      await result.current.send('again')
    })
    expect(control.agents[1]?.threadId).toBe(result.current.threadId)
  })

  it('stops a running reply and ignores events that arrive afterwards', async () => {
    let subscriber: Subscriber | undefined
    let resolveRun: () => void = () => undefined
    control.run = (agent, next) =>
      new Promise((resolve) => {
        subscriber = next
        agent.abort = () => {
          resolve()
        }
        emit(next, 'onTextMessageContentEvent', {
          type: 'TEXT_MESSAGE_CONTENT',
          messageId: 'msg-1',
          delta: 'Partial',
        })
        resolveRun = () => {
          resolve()
        }
      })
    const { result } = renderAgent()
    const pending = result.current.send('hello')
    await waitFor(() => {
      expect(result.current.messages[1]?.content).toBe('Partial')
    })
    act(() => {
      result.current.stop()
    })
    emit(subscriber, 'onTextMessageContentEvent', {
      type: 'TEXT_MESSAGE_CONTENT',
      messageId: 'msg-1',
      delta: ' more',
    })
    await act(async () => {
      resolveRun()
      await pending
    })
    expect(result.current.status).toBe('idle')
    expect(result.current.messages[1]?.content).toBe('Partial')
    expect(result.current.messages[1]?.stopped).toBe(true)
    expect(result.current.messages[0]?.stopped).toBe(false)
  })

  it('marks a stopped reply when no assistant text has arrived', async () => {
    let resolveRun: () => void = () => undefined
    control.run = (agent) =>
      new Promise((_resolve, reject) => {
        agent.abort = () => {
          reject(new TypeError('Failed to fetch'))
        }
        resolveRun = () => {
          reject(new TypeError('Failed to fetch'))
        }
      })
    const { result } = renderAgent()
    const pending = result.current.send('hello')
    await waitFor(() => {
      expect(result.current.status).toBe('running')
    })
    act(() => {
      result.current.stop()
    })
    await act(async () => {
      resolveRun()
      await pending
    })
    expect(result.current.messages[1]?.stopped).toBe(true)
    expect(result.current.messages[1]?.content).toBe('')
  })

  it('stops before a run without an agent to abort', () => {
    const { result } = renderAgent()
    act(() => {
      result.current.stop()
      result.current.newConversation()
    })
    expect(result.current.status).toBe('idle')
    expect(result.current.messages).toEqual([])
  })

  it('does not send an empty prompt or a second prompt while running', async () => {
    let resolveRun: () => void = () => undefined
    control.run = () =>
      new Promise((resolve) => {
        resolveRun = () => {
          resolve()
        }
      })
    const { result } = renderAgent()
    await act(async () => {
      await result.current.send('   ')
    })
    expect(control.agents).toHaveLength(0)
    const pending = result.current.send('hello')
    await waitFor(() => {
      expect(result.current.status).toBe('running')
    })
    await act(async () => {
      await result.current.send('again')
    })
    expect(control.agents).toHaveLength(1)
    await act(async () => {
      resolveRun()
      await pending
    })
  })

  it('retries a network failure with backoff and then reports the connection lost', async () => {
    const sleep = vi.fn<RetrySleep>(() => Promise.resolve())
    control.run = () => Promise.reject(new TypeError('Failed to fetch'))
    const { result } = renderAgent({ sleep })
    await act(async () => {
      await result.current.send('hello')
    })
    expect(control.agents).toHaveLength(4)
    expect(sleep.mock.calls.map((call) => call[0])).toEqual([1000, 2000, 4000])
    expect(result.current.status).toBe('error')
    expect(result.current.errorMessage).toBe(AGENT_CONNECTION_LOST)
  })

  it('retries a non-error rejection the same way', async () => {
    const sleep = vi.fn(() => Promise.resolve())
    // Some adapters reject with a non-Error. That must still count as a dropped connection.
    control.run = () => Promise.reject(0) // eslint-disable-line @typescript-eslint/prefer-promise-reject-errors -- non-Error rejection
    const { result } = renderAgent({ sleep })
    await act(async () => {
      await result.current.send('hello')
    })
    expect(control.agents).toHaveLength(4)
    expect(result.current.errorMessage).toBe(AGENT_CONNECTION_LOST)
  })

  it('does not retry an abort or a run that already failed', async () => {
    const sleep = vi.fn(() => Promise.resolve())
    control.run = () => Promise.reject(new DOMException('The operation was aborted.', 'AbortError'))
    const aborted = renderAgent({ sleep })
    await act(async () => {
      await aborted.result.current.send('hello')
    })
    expect(aborted.result.current.status).toBe('idle')
    expect(aborted.result.current.errorMessage).toBeNull()
    expect(sleep).not.toHaveBeenCalled()
    expect(control.agents).toHaveLength(1)
    aborted.unmount()
    control.agents = []
    sleep.mockClear()

    control.run = (_agent, subscriber) => {
      emit(subscriber, 'onRunErrorEvent', {
        type: 'RUN_ERROR',
        message: 'Upstream model request failed\n    at Agent.run',
        code: 'MODEL_ERROR',
      })
      return Promise.reject(new Error('Upstream model request failed\n    at Agent.run'))
    }
    const failed = renderAgent({ sleep })
    await act(async () => {
      await failed.result.current.send('hello')
    })
    expect(sleep).not.toHaveBeenCalled()
    expect(control.agents).toHaveLength(1)
    expect(failed.result.current.errorMessage).toBe(AGENT_RUN_ERROR)
    expect(failed.result.current.errorMessage).not.toContain('at Agent.run')
  })

  it('stops during the backoff and does not try again', async () => {
    const current = connection()
    const hook = renderHook(() =>
      useAgentRun(current, {
        sleep: () => {
          hook.result.current.stop()
          return Promise.resolve()
        },
      }),
    )
    control.run = () => Promise.reject(new TypeError('Failed to fetch'))
    await act(async () => {
      await hook.result.current.send('hello')
    })
    expect(control.agents).toHaveLength(1)
    expect(hook.result.current.status).toBe('idle')
  })

  it('retries the last prompt after the connection is lost', async () => {
    const sleep = vi.fn(() => Promise.resolve())
    let calls = 0
    control.run = (_agent, subscriber) => {
      calls += 1
      if (calls < 5) {
        return Promise.reject(new TypeError('Failed to fetch'))
      }
      emit(subscriber, 'onTextMessageContentEvent', {
        type: 'TEXT_MESSAGE_CONTENT',
        messageId: 'msg-1',
        delta: 'Back',
      })
      return Promise.resolve()
    }
    const { result } = renderAgent({ sleep })
    act(() => {
      result.current.retry()
    })
    expect(control.agents).toHaveLength(0)
    await act(async () => {
      await result.current.send('hello')
    })
    expect(result.current.errorMessage).toBe(AGENT_CONNECTION_LOST)
    act(() => {
      result.current.retry()
    })
    await waitFor(() => {
      expect(result.current.status).toBe('idle')
    })
    expect(result.current.messages.map((message) => message.content)).toContain('Back')
  })

  it('passes headers and an agent id through to the client', async () => {
    control.run = () => Promise.resolve()
    const current = connection({
      agentId: 'planner',
      headers: [{ key: 'Authorization', value: 'Bearer dev' }],
    })
    const { result } = renderHook(() => useAgentRun(current))
    await act(async () => {
      await result.current.send('hello')
    })
    expect(control.agents[0]?.agentId).toBe('planner')
    expect(control.agents[0]?.headers).toEqual({ Authorization: 'Bearer dev' })
  })

  it('clears the transcript when the active connection changes', async () => {
    let resolveRun: () => void = () => undefined
    control.run = (agent) =>
      new Promise((resolve) => {
        agent.abort = () => {
          resolve()
        }
        resolveRun = () => {
          resolve()
        }
      })
    const first = connection()
    const initial: { current: Connection | null } = { current: first }
    const { result, rerender } = renderHook(
      ({ current }: { current: Connection | null }) => useAgentRun(current),
      { initialProps: initial },
    )
    const pending = result.current.send('hello')
    await waitFor(() => {
      expect(result.current.status).toBe('running')
    })
    const second = connection()
    rerender({ current: second })
    await act(async () => {
      resolveRun()
      await pending
    })
    await waitFor(() => {
      expect(result.current.messages).toEqual([])
    })
    expect(result.current.threadId).not.toBeNull()
    expect(result.current.threadId).not.toBe(control.agents[0]?.threadId)
    rerender({ current: null })
    await waitFor(() => {
      expect(result.current.threadId).toBeNull()
    })
    await act(async () => {
      result.current.newConversation()
      await result.current.send('hello')
    })
    expect(result.current.messages).toEqual([])
  })

  it('keeps one surface block and updates it when the snapshot changes', async () => {
    control.run = (_agent, subscriber) => {
      emit(subscriber, 'onTextMessageContentEvent', {
        type: 'TEXT_MESSAGE_CONTENT',
        messageId: 'msg-1',
        delta: 'Before',
      })
      emit(subscriber, 'onActivitySnapshotEvent', surfaceEvent('order-card', 'Preparing'))
      emit(subscriber, 'onActivitySnapshotEvent', surfaceEvent('order-card', 'Preparing'))
      emit(subscriber, 'onActivitySnapshotEvent', surfaceEvent('order-card', 'Shipped'))
      emit(subscriber, 'onTextMessageContentEvent', {
        type: 'TEXT_MESSAGE_CONTENT',
        messageId: 'msg-2',
        delta: 'After',
      })
      return Promise.resolve()
    }
    const { result } = renderAgent()
    await act(async () => {
      await result.current.send('where')
    })
    const surfaces = result.current.messages.filter((message) => message.surfaceId !== undefined)
    expect(surfaces).toHaveLength(1)
    expect(surfaces[0]?.surfaceId).toBe('order-card')
    expect(JSON.stringify(surfaces[0]?.operations)).toContain('Shipped')
    expect(JSON.stringify(surfaces[0]?.operations)).not.toContain('Preparing')
    expect(result.current.messages.map((message) => message.content)).toEqual([
      'where',
      'Before',
      '',
      'After',
    ])
  })

  it('does not send surface blocks back to the agent and drops them for a new conversation', async () => {
    let calls = 0
    control.run = (_agent, subscriber) => {
      calls += 1
      emit(
        subscriber,
        'onActivitySnapshotEvent',
        surfaceEvent(calls === 1 ? 'order-card' : 'next-card', calls === 1 ? 'Preparing' : 'Next'),
      )
      return Promise.resolve()
    }
    const { result } = renderAgent()
    await act(async () => {
      await result.current.send('first')
    })
    await act(async () => {
      await result.current.send('second')
    })
    const replayed = control.agents[1]?.messages ?? []
    expect(replayed.map((message) => message.content)).toEqual(['first', 'second'])
    expect(replayed.some((message) => message.content === '')).toBe(false)
    act(() => {
      result.current.newConversation()
    })
    expect(result.current.messages).toEqual([])
    await act(async () => {
      await result.current.send('third')
    })
    expect(result.current.messages.filter((message) => message.surfaceId !== undefined)).toEqual([
      expect.objectContaining({ surfaceId: 'next-card' }),
    ])
  })

  it('sends an action on the same thread and reuses its idempotency key on retry', async () => {
    const keys: string[] = []
    const sleep = vi.fn<RetrySleep>(() => Promise.resolve())
    control.run = (_agent, subscriber, parameters) => {
      keys.push(idempotencyKeyOf(parameters))
      if (keys.length === 1) {
        return Promise.reject(new TypeError('Failed to fetch'))
      }
      emit(subscriber, 'onTextMessageContentEvent', {
        type: 'TEXT_MESSAGE_CONTENT',
        messageId: 'msg-1',
        delta: 'Saved',
      })
      return Promise.resolve()
    }
    const { result } = renderAgent({ sleep })
    const request = actionRequest()
    await act(async () => {
      await result.current.sendAction(request, 'Submitted: Request form')
    })
    expect(keys).toEqual([request.idempotencyKey, request.idempotencyKey])
    expect(result.current.threadId).toBe(control.agents[0]?.threadId)
    expect(control.agents[1]?.threadId).toBe(control.agents[0]?.threadId)
    expect(control.agents[1]?.messages.map((message) => message.content)).toEqual([
      'Submitted: Request form',
    ])
    expect(result.current.messages.filter((message) => message.role === 'user')).toHaveLength(1)
    expect(result.current.messages.map((message) => message.content)).toContain('Saved')
    expect(JSON.stringify(control.agents[1]?.messages)).not.toContain('A2UI user action')
  })

  it('retries a failed action with the same key and does not repeat the user line', async () => {
    let calls = 0
    const keys: string[] = []
    const sleep = vi.fn<RetrySleep>(() => Promise.resolve())
    control.run = (_agent, subscriber, parameters) => {
      calls += 1
      keys.push(idempotencyKeyOf(parameters))
      if (calls < 5) {
        return Promise.reject(new TypeError('Failed to fetch'))
      }
      emit(subscriber, 'onTextMessageContentEvent', {
        type: 'TEXT_MESSAGE_CONTENT',
        messageId: 'msg-1',
        delta: 'Back',
      })
      return Promise.resolve()
    }
    const { result } = renderAgent({ sleep })
    const request = actionRequest()
    await act(async () => {
      await result.current.sendAction(request, 'Submitted: Request form')
    })
    expect(result.current.errorMessage).toBe(AGENT_CONNECTION_LOST)
    act(() => {
      result.current.retry()
    })
    await waitFor(() => {
      expect(result.current.status).toBe('idle')
    })
    expect(keys.every((key) => key === request.idempotencyKey)).toBe(true)
    expect(result.current.messages.filter((message) => message.role === 'user')).toHaveLength(1)
    expect(result.current.messages.map((message) => message.content)).toContain('Back')
  })

  it('does not send an action while a run is already in progress', async () => {
    let resolveRun: () => void = () => undefined
    control.run = () =>
      new Promise((resolve) => {
        resolveRun = () => {
          resolve()
        }
      })
    const { result } = renderAgent()
    let pending: Promise<void> = Promise.resolve()
    act(() => {
      pending = result.current.send('hello')
    })
    await waitFor(() => {
      expect(result.current.status).toBe('running')
    })
    await act(async () => {
      await result.current.sendAction(actionRequest(), 'Submitted: Request form')
    })
    expect(control.agents).toHaveLength(1)
    await act(async () => {
      resolveRun()
      await pending
    })
  })

  it('ignores an action with no text', async () => {
    const { result } = renderAgent()
    await act(async () => {
      await result.current.sendAction(actionRequest(), '   ')
    })
    expect(control.agents).toHaveLength(0)
    expect(result.current.messages).toEqual([])
  })
})

function surfaceEvent(surfaceId: string, text: string) {
  return {
    type: 'ACTIVITY_SNAPSHOT',
    messageId: 'a2ui-surface-call_order_card',
    activityType: 'a2ui-surface',
    content: {
      a2ui_operations: [
        {
          version: '1.0',
          createSurface: {
            surfaceId,
            catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
          },
        },
        {
          version: '1.0',
          updateComponents: {
            surfaceId,
            components: [{ id: 'title', component: 'Text', text }],
          },
        },
      ],
    },
  }
}

describe('applyRoutedSurfaces', () => {
  it('updates a surface in place, drops one that left, and keeps stopped text', () => {
    const text: TranscriptMessage = {
      id: 'text-1',
      role: 'assistant',
      content: 'Before',
      stopped: true,
    }
    const kept: TranscriptMessage = {
      id: 'surface:order-card',
      role: 'assistant',
      content: '',
      stopped: true,
      surfaceId: 'order-card',
      operations: [{ version: '1.0' }],
    }
    const gone: TranscriptMessage = {
      id: 'surface:old',
      role: 'assistant',
      content: '',
      stopped: false,
      surfaceId: 'old',
      operations: [],
    }
    const next = applyRoutedSurfaces(
      [text, kept, gone],
      [{ surfaceId: 'order-card', operations: [{ version: '1.0', status: 'Shipped' }] }],
    )
    expect(next.map((message) => message.id)).toEqual(['text-1', 'surface:order-card'])
    expect(next[0]?.stopped).toBe(true)
    expect(next[1]?.stopped).toBe(true)
    expect(next[1]?.operations).toEqual([{ version: '1.0', status: 'Shipped' }])
  })
})
