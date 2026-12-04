import { ConnectionSchema, type Connection } from '@agentic-ui/shared'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import axe from 'axe-core'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import textOnly from '../../../../packages/shared/fixtures/text-only-reply.jsonl?raw'
import agentError from '../../../../packages/shared/fixtures/agent-error.jsonl?raw'
import cardFixture from '../../../../packages/shared/fixtures/a2ui-card.jsonl?raw'
import formFixture from '../../../../packages/shared/fixtures/a2ui-form.jsonl?raw'
import surfaceUpdate from '../../../../packages/shared/fixtures/surface-update.jsonl?raw'

import { ConversationScreen } from './ConversationScreen'
import { AGENT_CONNECTION_LOST, AGENT_RUN_ERROR } from './useAgentRun'

const server = setupServer()
const url = 'http://agent.test/run'

function connection(method: Connection['method'] = 'POST'): Connection {
  return ConnectionSchema.parse({
    id: crypto.randomUUID(),
    name: 'Local',
    type: 'agui-direct',
    url,
    method,
  })
}

function linesOf(jsonl: string): string[] {
  return jsonl.split('\n').filter((line) => line.trim().length > 0)
}

function jsonlToSse(jsonl: string): string {
  return linesOf(jsonl)
    .map((line) => `data: ${line}\n\n`)
    .join('')
}

function delayedSse(jsonl: string, gapMs: number): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const chunks = linesOf(jsonl).map((line) => `data: ${line}\n\n`)
  return new ReadableStream({
    async start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk))
        await new Promise((resolve) => {
          setTimeout(resolve, gapMs)
        })
      }
      controller.close()
    },
  })
}

function sseResponse(body: BodyInit): HttpResponse {
  return new HttpResponse(body, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  })
}

function shadowText(root: ParentNode): string {
  let text = ''
  for (const node of root.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent ?? ''
    } else if (node instanceof Element) {
      if (node.shadowRoot !== null) {
        text += shadowText(node.shadowRoot)
      }
      text += shadowText(node)
    }
  }
  return text
}

function surfaceHost(surfaceId: string): HTMLElement {
  const host = document.querySelector(`[data-surface-id="${surfaceId}"]`)
  if (!(host instanceof HTMLElement)) {
    throw new Error(`Missing surface ${surfaceId}`)
  }
  return host
}

function shadowLabels(root: ParentNode): string[] {
  const labels: string[] = []
  const walk = (node: ParentNode) => {
    for (const label of node.querySelectorAll('label')) {
      labels.push(label.textContent ?? '')
    }
    for (const element of node.querySelectorAll('*')) {
      if (element.shadowRoot !== null) {
        walk(element.shadowRoot)
      }
    }
  }
  walk(root)
  return labels
}

async function expectNoViolations(node: Element) {
  const results = await axe.run(node)
  expect(results.violations).toEqual([])
}

async function sendPrompt(text: string) {
  fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() => {
    expect(screen.getByLabelText('Prompt')).toHaveValue('')
  })
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})

afterEach(() => {
  cleanup()
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

describe('ConversationScreen', () => {
  it('asks for a connection before chatting', () => {
    render(<ConversationScreen connection={null} />)
    expect(screen.getByText('Select a connection to start.')).toBeInTheDocument()
  })

  it('replays the text-only fixture token by token and ends idle', async () => {
    let releaseNext: () => void = () => undefined
    const firstToken = new Promise<void>((resolve) => {
      releaseNext = resolve
    })
    const encoder = new TextEncoder()
    const chunks = linesOf(textOnly).map((line) => `data: ${line}\n\n`)
    server.use(
      http.post(url, () =>
        sseResponse(
          new ReadableStream({
            async start(controller) {
              for (const chunk of chunks.slice(0, 3)) {
                controller.enqueue(encoder.encode(chunk))
              }
              await firstToken
              for (const chunk of chunks.slice(3)) {
                controller.enqueue(encoder.encode(chunk))
              }
              controller.close()
            },
          }),
        ),
      ),
    )
    render(<ConversationScreen connection={connection()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Idle')
    await sendPrompt('Where is my order?')
    await waitFor(() => {
      const assistant = screen
        .getAllByRole('listitem')
        .find((item) => item.getAttribute('data-role') === 'assistant')
      expect(assistant?.querySelector('p')?.textContent).toBe('Your ')
    })
    expect(screen.queryByText('Your order is confirmed.')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Running')
    releaseNext()
    await waitFor(() => {
      expect(screen.getByText('Your order is confirmed.')).toBeInTheDocument()
    })
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Idle')
    })
    expect(screen.getByLabelText('Prompt')).toBeEnabled()
    expect(screen.getByText('You')).toBeInTheDocument()
    expect(screen.getByText('Agent')).toBeInTheDocument()
  })

  it('stops streaming within a second and enables the input', async () => {
    server.use(http.post(url, () => sseResponse(delayedSse(textOnly, 300))))
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Stop this')
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Running')
    })
    const started = Date.now()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.getByLabelText('Prompt')).toBeEnabled()
    expect(Date.now() - started).toBeLessThan(1000)
    expect(screen.getByText('Stopped')).toBeInTheDocument()
    await new Promise((resolve) => {
      setTimeout(resolve, 400)
    })
    expect(screen.queryByText('Your order is confirmed.')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Idle')
  })

  it('sends a follow-up on the same thread and a new conversation on another', async () => {
    const threadIds: string[] = []
    server.use(
      http.post(url, async ({ request }) => {
        const parsed: unknown = await request.json()
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          'threadId' in parsed &&
          typeof parsed.threadId === 'string'
        ) {
          threadIds.push(parsed.threadId)
        }
        return sseResponse(jsonlToSse(textOnly))
      }),
    )
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('First')
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Idle')
    })
    await sendPrompt('Second')
    await waitFor(() => {
      expect(screen.getAllByText('Your order is confirmed.')).toHaveLength(2)
    })
    expect(threadIds).toHaveLength(2)
    expect(threadIds[0]).toBe(threadIds[1])
    fireEvent.click(screen.getByRole('button', { name: 'New conversation' }))
    expect(screen.queryByText('First')).not.toBeInTheDocument()
    await sendPrompt('Third')
    await waitFor(() => {
      expect(threadIds).toHaveLength(3)
    })
    expect(threadIds[2]).not.toBe(threadIds[0])
  })

  it('ignores a duplicated content event in the stream', async () => {
    const lines = linesOf(textOnly)
    const index = lines.findIndex((line) => line.includes('TEXT_MESSAGE_CONTENT'))
    const line = lines[index]
    const duplicated =
      line === undefined ? lines : [...lines.slice(0, index), line, ...lines.slice(index)]
    server.use(http.post(url, () => sseResponse(jsonlToSse(duplicated.join('\n')))))
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Where is my order?')
    await waitFor(() => {
      expect(screen.getByText('Your order is confirmed.')).toBeInTheDocument()
    })
    expect(screen.queryByText('Your Your order is confirmed.')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Idle')
  })

  it('retries a dropped stream without duplicating chunks', async () => {
    let calls = 0
    const encoder = new TextEncoder()
    const partial = linesOf(textOnly).slice(0, 3)
    server.use(
      http.post(url, () => {
        calls += 1
        if (calls === 1) {
          return sseResponse(
            new ReadableStream({
              start(controller) {
                for (const line of partial) {
                  controller.enqueue(encoder.encode(`data: ${line}\n\n`))
                }
                controller.error(new TypeError('Failed to fetch'))
              },
            }),
          )
        }
        return sseResponse(jsonlToSse(textOnly))
      }),
    )
    render(<ConversationScreen connection={connection()} sleep={() => Promise.resolve()} />)
    await sendPrompt('Where is my order?')
    await waitFor(() => {
      expect(screen.getByText('Your order is confirmed.')).toBeInTheDocument()
    })
    expect(screen.getByRole('status')).toHaveTextContent('Idle')
    expect(screen.queryByText('Your Your order is confirmed.')).not.toBeInTheDocument()
    expect(calls).toBeGreaterThan(1)
  })

  it('shows a plain message for the error fixture', async () => {
    server.use(http.post(url, () => sseResponse(jsonlToSse(agentError))))
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Look up the order')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(AGENT_RUN_ERROR)
    expect(alert).toHaveTextContent("The agent couldn't finish. Try again.")
    expect(alert.textContent).not.toContain('Upstream')
    expect(alert.textContent).not.toContain('MODEL_ERROR')
    expect(alert.textContent).not.toContain('at ')
    expect(screen.getByRole('status')).toHaveTextContent('Error')
    expect(screen.getByLabelText('Prompt')).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
  })

  it('offers Retry after the last network attempt and then recovers', async () => {
    let calls = 0
    server.use(
      http.put(url, () => {
        calls += 1
        if (calls < 5) {
          return HttpResponse.error()
        }
        return sseResponse(jsonlToSse(textOnly))
      }),
    )
    render(
      <ConversationScreen connection={connection('PUT')} sleep={vi.fn(() => Promise.resolve())} />,
    )
    await sendPrompt('Again')
    expect(await screen.findByRole('alert')).toHaveTextContent(AGENT_CONNECTION_LOST)
    expect(screen.getByRole('status')).toHaveTextContent('Error')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => {
      expect(screen.getByText('Your order is confirmed.')).toBeInTheDocument()
    })
    expect(screen.getByRole('status')).toHaveTextContent('Idle')
    expect(calls).toBe(5)
  })

  it('shows Working… during a tool call', async () => {
    const events = [
      '{"type":"RUN_STARTED","threadId":"t","runId":"r","protocolVersion":"1.0"}',
      '{"type":"TOOL_CALL_START","toolCallId":"call-1","toolCallName":"lookup"}',
      '{"type":"TOOL_CALL_END","toolCallId":"call-1"}',
      '{"type":"ACTIVITY_SNAPSHOT","messageId":"act-1","activityType":"a2ui-surface","content":{"kind":"surface"}}',
      '{"type":"TEXT_MESSAGE_START","messageId":"msg-1","role":"assistant"}',
      '{"type":"TEXT_MESSAGE_CONTENT","messageId":"msg-1","delta":"Done"}',
      '{"type":"TEXT_MESSAGE_END","messageId":"msg-1"}',
      '{"type":"RUN_FINISHED","threadId":"t","runId":"r"}',
    ]
    server.use(http.post(url, () => sseResponse(delayedSse(events.join('\n'), 30))))
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Look it up')
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Working…')
    })
    await waitFor(() => {
      expect(screen.getByText('Done')).toBeInTheDocument()
    })
    expect(screen.queryByText('[UI content]')).not.toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Idle')
    })
  })

  it('renders the card fixture title and fields, and announces the new surface', async () => {
    server.use(http.post(url, () => sseResponse(jsonlToSse(cardFixture))))
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Where is my order?')
    await waitFor(() => {
      expect(shadowText(surfaceHost('order-card'))).toContain('Order 1042')
      expect(shadowText(surfaceHost('order-card'))).toContain('Preparing')
    })
    expect(
      screen.getAllByRole('listitem').filter((item) => item.dataset.surface === 'order-card'),
    ).toHaveLength(1)
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(
      'New interface: Order 1042',
    )
    expect(shadowText(document.body)).not.toContain('a2ui_operations')
    await expectNoViolations(surfaceHost('order-card'))
    fireEvent.click(screen.getByRole('button', { name: 'New conversation' }))
    expect(document.querySelector('[data-surface-id="order-card"]')).toBeNull()
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('')
  })

  it('renders the form fixture with labelled inputs and focuses the first one', async () => {
    server.use(http.post(url, () => sseResponse(jsonlToSse(formFixture))))
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Contact')
    await waitFor(() => {
      const host = surfaceHost('contact-form')
      const labels = shadowLabels(host)
      expect(labels).toEqual(expect.arrayContaining(['Name', 'Email']))
      const fields = host.querySelectorAll('a2ui-basic-textfield')
      expect(fields.length).toBeGreaterThan(1)
      const active = document.activeElement
      const first = fields[0]
      const focused =
        active === first ||
        (first instanceof HTMLElement &&
          (first.contains(active) || first.shadowRoot?.activeElement === active))
      expect(focused).toBe(true)
      const second = fields[1]
      const secondFocused =
        active === second ||
        (second instanceof HTMLElement &&
          (second.contains(active) || second.shadowRoot?.activeElement === active))
      expect(secondFocused).toBe(false)
    })
    await expectNoViolations(surfaceHost('contact-form'))
  })

  it('updates a surface in place when the fixture sends a second snapshot', async () => {
    const lines = linesOf(surfaceUpdate)
    const first = lines.slice(0, 2)
    const rest = lines.slice(2)
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const encoder = new TextEncoder()
    server.use(
      http.post(url, () =>
        sseResponse(
          new ReadableStream({
            async start(controller) {
              for (const line of first) {
                controller.enqueue(encoder.encode(`data: ${line}\n\n`))
              }
              await gate
              for (const line of rest) {
                controller.enqueue(encoder.encode(`data: ${line}\n\n`))
              }
              controller.close()
            },
          }),
        ),
      ),
    )
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Update the order')
    await waitFor(() => {
      expect(shadowText(surfaceHost('order-card'))).toContain('Preparing')
    })
    expect(
      screen.getAllByRole('listitem').filter((item) => item.dataset.surface === 'order-card'),
    ).toHaveLength(1)
    release()
    await waitFor(() => {
      expect(shadowText(surfaceHost('order-card'))).toContain('Shipped')
    })
    expect(shadowText(surfaceHost('order-card'))).not.toContain('Preparing')
    expect(
      screen.getAllByRole('listitem').filter((item) => item.dataset.surface === 'order-card'),
    ).toHaveLength(1)
    await expectNoViolations(surfaceHost('order-card'))
  })

  it('shows text and a surface in arrival order', async () => {
    const cardLines = linesOf(cardFixture)
    const snapshot = cardLines.find((line) => line.includes('ACTIVITY_SNAPSHOT'))
    const mixed = [
      '{"type":"RUN_STARTED","threadId":"t","runId":"r","protocolVersion":"1.0"}',
      '{"type":"TEXT_MESSAGE_START","messageId":"before","role":"assistant"}',
      '{"type":"TEXT_MESSAGE_CONTENT","messageId":"before","delta":"Before the card."}',
      '{"type":"TEXT_MESSAGE_END","messageId":"before"}',
      snapshot ?? '',
      '{"type":"TEXT_MESSAGE_START","messageId":"after","role":"assistant"}',
      '{"type":"TEXT_MESSAGE_CONTENT","messageId":"after","delta":"After the card."}',
      '{"type":"TEXT_MESSAGE_END","messageId":"after"}',
      '{"type":"RUN_FINISHED","threadId":"t","runId":"r"}',
    ].join('\n')
    server.use(http.post(url, () => sseResponse(jsonlToSse(mixed))))
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Show both')
    await waitFor(() => {
      expect(shadowText(surfaceHost('order-card'))).toContain('Order 1042')
    })
    const items = screen.getAllByRole('listitem')
    const readable = items.map((item) => shadowText(item))
    const before = readable.findIndex((text) => text.includes('Before the card.'))
    const card = readable.findIndex((text) => text.includes('Order 1042'))
    const after = readable.findIndex((text) => text.includes('After the card.'))
    expect(before).toBeGreaterThanOrEqual(0)
    expect(card).toBeGreaterThan(before)
    expect(after).toBeGreaterThan(card)
  })
})
