import type { AgentSubscriber } from '@ag-ui/client'
import type { Connection } from '@agentic-ui/shared'
import { useEffect, useRef, useState } from 'react'

import {
  actionForwardedProps,
  type ActionForwardedProps,
  type ActionRequest,
} from '../a2ui/actionPayload'
import {
  A2UIMessageRouter,
  type A2uiOperation,
  type RoutedSurface,
} from '../a2ui/A2UIMessageRouter'
import { createAgent } from '../connections/createAgent'

export const AGENT_RUN_ERROR = "The agent couldn't finish. Try again."
export const AGENT_CONNECTION_LOST = 'Connection lost — Retry'

const RETRY_LIMIT = 3

type Turn = {
  content: string
  forwardedProps?: ActionForwardedProps
  replay: boolean
}

export type AgentRunStatus = 'idle' | 'running' | 'error'

export type TranscriptMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  stopped: boolean
  surfaceId?: string
  operations?: A2uiOperation[]
}

export type RetrySleep = (milliseconds: number, signal: AbortSignal) => Promise<void>

type UseAgentRunOptions = {
  sleep?: RetrySleep | undefined
}

type KeyedEvent = {
  type: string
  messageId?: string
  delta?: string
  toolCallId?: string
  content?: unknown
}

const threads = new Map<string, string>()

export function threadIdFor(connectionId: string): string {
  const existing = threads.get(connectionId)
  if (existing !== undefined) {
    return existing
  }
  const created = crypto.randomUUID()
  threads.set(connectionId, created)
  return created
}

export function resetThread(connectionId: string): string {
  const created = crypto.randomUUID()
  threads.set(connectionId, created)
  return created
}

export function waitForRetry(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, milliseconds)
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

function delayForAttempt(attempt: number): number {
  if (attempt === 0) {
    return 1000
  }
  if (attempt === 1) {
    return 2000
  }
  return 4000
}

function eventKey(event: KeyedEvent): string {
  const parts = [event.type, event.messageId ?? '', event.delta ?? '', event.toolCallId ?? '']
  // Two surface snapshots share a messageId. The content distinguishes an update
  // from a duplicate of the same snapshot.
  if (event.type === 'ACTIVITY_SNAPSHOT') {
    parts.push(JSON.stringify(event.content ?? null))
  }
  return JSON.stringify(parts)
}

export function applyRoutedSurfaces(
  messages: readonly TranscriptMessage[],
  surfaces: readonly RoutedSurface[],
): TranscriptMessage[] {
  const byId = new Map(surfaces.map((surface) => [surface.surfaceId, surface]))
  const next: TranscriptMessage[] = []
  const seen = new Set<string>()
  for (const message of messages) {
    if (message.surfaceId === undefined) {
      next.push(message)
      continue
    }
    const surface = byId.get(message.surfaceId)
    if (surface === undefined) {
      continue
    }
    seen.add(message.surfaceId)
    next.push({
      id: message.id,
      role: 'assistant',
      content: '',
      stopped: message.stopped,
      surfaceId: surface.surfaceId,
      operations: surface.operations,
    })
  }
  for (const surface of surfaces) {
    if (seen.has(surface.surfaceId)) {
      continue
    }
    next.push({
      id: `surface:${surface.surfaceId}`,
      role: 'assistant',
      content: '',
      stopped: false,
      surfaceId: surface.surfaceId,
      operations: surface.operations,
    })
  }
  return next
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  )
}

function markStopped(current: TranscriptMessage[]): TranscriptMessage[] {
  const index = current.reduce(
    (found, message, messageIndex) => (message.role === 'assistant' ? messageIndex : found),
    -1,
  )
  if (index === -1) {
    return [...current, { id: crypto.randomUUID(), role: 'assistant', content: '', stopped: true }]
  }
  return current.map((item, itemIndex) => (itemIndex === index ? { ...item, stopped: true } : item))
}

export function useAgentRun(connection: Connection | null, options?: UseAgentRunOptions) {
  const sleep = options?.sleep ?? waitForRetry
  const connectionRef = useRef(connection)
  connectionRef.current = connection
  const connectionId = connection?.id ?? null
  const [messages, setMessages] = useState<TranscriptMessage[]>([])
  const [status, setStatus] = useState<AgentRunStatus>('idle')
  const [working, setWorking] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [threadId, setThreadId] = useState<string | null>(() =>
    connectionId === null ? null : threadIdFor(connectionId),
  )
  const messagesRef = useRef<TranscriptMessage[]>([])
  const statusRef = useRef<AgentRunStatus>('idle')
  const seenRef = useRef(new Set<string>())
  const toolsRef = useRef(0)
  const runTokenRef = useRef(0)
  const agentRef = useRef<ReturnType<typeof createAgent> | null>(null)
  const retryAbortRef = useRef<AbortController | null>(null)
  const lastTurnRef = useRef<Turn | null>(null)
  const seenConnectionId = useRef(connectionId)
  const routerRef = useRef(new A2UIMessageRouter())

  function replaceMessages(next: TranscriptMessage[]) {
    messagesRef.current = next
    setMessages(next)
  }

  function settle(nextStatus: AgentRunStatus, message: string | null) {
    toolsRef.current = 0
    setWorking(false)
    statusRef.current = nextStatus
    setStatus(nextStatus)
    setErrorMessage(message)
  }

  useEffect(() => {
    if (seenConnectionId.current === connectionId) {
      return
    }
    seenConnectionId.current = connectionId
    runTokenRef.current += 1
    agentRef.current?.abortRun()
    retryAbortRef.current?.abort()
    seenRef.current = new Set()
    lastTurnRef.current = null
    routerRef.current.reset()
    replaceMessages([])
    settle('idle', null)
    setThreadId(connectionId === null ? null : threadIdFor(connectionId))
  }, [connectionId])

  function accept(token: number, event: KeyedEvent): boolean {
    if (runTokenRef.current !== token) {
      return false
    }
    const key = eventKey(event)
    if (seenRef.current.has(key)) {
      return false
    }
    seenRef.current.add(key)
    return true
  }

  function transcriptId(token: number, messageId: string): string {
    return `${String(token)}:${messageId}`
  }

  function ensureAssistant(token: number, messageId: string) {
    const id = transcriptId(token, messageId)
    if (messagesRef.current.some((message) => message.id === id)) {
      return
    }
    replaceMessages([
      ...messagesRef.current,
      { id, role: 'assistant', content: '', stopped: false },
    ])
  }

  function appendDelta(token: number, messageId: string, delta: string) {
    const id = transcriptId(token, messageId)
    const current = messagesRef.current
    const index = current.findIndex((message) => message.id === id)
    if (index === -1) {
      replaceMessages([...current, { id, role: 'assistant', content: delta, stopped: false }])
      return
    }
    replaceMessages(
      current.map((message, messageIndex) =>
        messageIndex === index ? { ...message, content: message.content + delta } : message,
      ),
    )
  }

  function changeTools(delta: number) {
    toolsRef.current = Math.max(0, toolsRef.current + delta)
    setWorking(toolsRef.current > 0)
  }

  function subscriber(token: number, runError: { current: boolean }): AgentSubscriber {
    return {
      onTextMessageStartEvent({ event }) {
        if (!accept(token, event)) {
          return
        }
        ensureAssistant(token, event.messageId)
      },
      onTextMessageContentEvent({ event }) {
        // Append the delta ourselves. The client's buffer already includes a
        // duplicate chunk, so using it would show the text twice after a retry.
        if (!accept(token, event)) {
          return
        }
        appendDelta(token, event.messageId, event.delta)
      },
      onToolCallStartEvent({ event }) {
        if (!accept(token, event)) {
          return
        }
        changeTools(1)
      },
      onToolCallEndEvent({ event }) {
        if (!accept(token, event)) {
          return
        }
        changeTools(-1)
      },
      onActivitySnapshotEvent({ event }) {
        if (!accept(token, event)) {
          return
        }
        const routed = routerRef.current.ingest(event)
        if (routed === null) {
          return
        }
        replaceMessages(applyRoutedSurfaces(messagesRef.current, routed))
      },
      onRunErrorEvent({ event }) {
        if (!accept(token, event)) {
          return
        }
        runError.current = true
      },
    }
  }

  function stale(token: number): boolean {
    return runTokenRef.current !== token
  }

  async function startTurn(turn: Turn): Promise<void> {
    const active = connectionRef.current
    const trimmed = turn.content.trim()
    if (active === null || trimmed.length === 0 || statusRef.current === 'running') {
      return
    }
    const token = runTokenRef.current + 1
    runTokenRef.current = token
    seenRef.current = new Set()
    if (!turn.replay) {
      const userMessage: TranscriptMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: trimmed,
        stopped: false,
      }
      replaceMessages([...messagesRef.current, userMessage])
    }
    const stored: Turn = { content: trimmed, replay: false }
    if (turn.forwardedProps !== undefined) {
      stored.forwardedProps = turn.forwardedProps
    }
    lastTurnRef.current = stored
    const retryAbort = new AbortController()
    retryAbortRef.current = retryAbort
    statusRef.current = 'running'
    setStatus('running')
    setErrorMessage(null)

    for (let attempt = 0; attempt < RETRY_LIMIT + 1; attempt += 1) {
      toolsRef.current = 0
      setWorking(false)
      const currentThread = threadIdFor(active.id)
      setThreadId(currentThread)
      const agent = createAgent(active, { threadId: currentThread })
      agentRef.current = agent
      for (const message of messagesRef.current) {
        if (message.surfaceId !== undefined) {
          continue
        }
        if (message.role === 'assistant') {
          agent.addMessage({
            id: message.id,
            role: 'assistant',
            content: message.content,
          })
        } else {
          agent.addMessage({
            id: message.id,
            role: 'user',
            content: message.content,
          })
        }
      }
      const runError = { current: false }
      try {
        await agent.runAgent(
          turn.forwardedProps === undefined
            ? { runId: crypto.randomUUID() }
            : { runId: crypto.randomUUID(), forwardedProps: turn.forwardedProps },
          subscriber(token, runError),
        )
        if (stale(token)) {
          return
        }
        if (runError.current) {
          settle('error', AGENT_RUN_ERROR)
          return
        }
        settle('idle', null)
        return
      } catch (error: unknown) {
        if (stale(token)) {
          return
        }
        if (isAbortError(error)) {
          settle('idle', null)
          return
        }
        if (runError.current) {
          settle('error', AGENT_RUN_ERROR)
          return
        }
        if (attempt < RETRY_LIMIT) {
          await sleep(delayForAttempt(attempt), retryAbort.signal)
          if (stale(token)) {
            return
          }
        }
      }
    }
    settle('error', AGENT_CONNECTION_LOST)
  }

  function stop() {
    runTokenRef.current += 1
    retryAbortRef.current?.abort()
    agentRef.current?.abortRun()
    replaceMessages(markStopped(messagesRef.current))
    settle('idle', null)
  }

  function newConversation() {
    const active = connectionRef.current
    if (active === null) {
      return
    }
    runTokenRef.current += 1
    retryAbortRef.current?.abort()
    agentRef.current?.abortRun()
    seenRef.current = new Set()
    lastTurnRef.current = null
    routerRef.current.reset()
    replaceMessages([])
    const next = resetThread(active.id)
    setThreadId(next)
    settle('idle', null)
  }

  function send(text: string): Promise<void> {
    return startTurn({ content: text, replay: false })
  }

  function sendAction(request: ActionRequest, transcript: string): Promise<void> {
    return startTurn({
      content: transcript,
      forwardedProps: actionForwardedProps(request),
      replay: false,
    })
  }

  function retry() {
    const last = lastTurnRef.current
    if (last === null) {
      return
    }
    const turn: Turn = {
      content: last.content,
      replay: last.forwardedProps !== undefined,
    }
    if (last.forwardedProps !== undefined) {
      turn.forwardedProps = last.forwardedProps
    }
    void startTurn(turn)
  }

  return {
    messages,
    status,
    working,
    errorMessage,
    threadId,
    send,
    sendAction,
    stop,
    newConversation,
    retry,
  }
}
