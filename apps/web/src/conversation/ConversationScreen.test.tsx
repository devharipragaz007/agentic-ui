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

function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const parsed: unknown = await request.json()
  if (!isJsonRecord(parsed)) {
    throw new Error('Expected a JSON object')
  }
  return parsed
}

function userActionOf(body: Record<string, unknown> | undefined): {
  key: string
  action: Record<string, unknown>
} {
  const forwarded = body?.forwardedProps
  if (!isJsonRecord(forwarded)) {
    throw new Error('Missing forwardedProps')
  }
  const envelope = forwarded.a2uiAction
  if (!isJsonRecord(envelope)) {
    throw new Error('Missing a2uiAction')
  }
  const key = envelope.idempotencyKey
  const action = envelope.userAction
  if (typeof key !== 'string' || !isJsonRecord(action)) {
    throw new Error('Missing action')
  }
  return { key, action }
}

function textReply(text: string): string {
  return [
    '{"type":"RUN_STARTED","threadId":"t","runId":"r2","protocolVersion":"1.0"}',
    '{"type":"TEXT_MESSAGE_START","messageId":"echo","role":"assistant"}',
    `{"type":"TEXT_MESSAGE_CONTENT","messageId":"echo","delta":${JSON.stringify(text)}}`,
    '{"type":"TEXT_MESSAGE_END","messageId":"echo"}',
    '{"type":"RUN_FINISHED","threadId":"t","runId":"r2"}',
  ].join('\n')
}

function buttonRun(actionName: string, label: string): string {
  const operations = [
    {
      version: '1.0',
      createSurface: {
        surfaceId: 'request-form',
        catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
      },
    },
    {
      version: '1.0',
      updateComponents: {
        surfaceId: 'request-form',
        components: [
          { id: 'root', component: 'Column', children: ['title', 'go'] },
          { id: 'title', component: 'Text', text: 'Request form' },
          {
            id: 'go',
            component: 'Button',
            child: 'goLabel',
            action: { event: { name: actionName } },
          },
          { id: 'goLabel', component: 'Text', text: label },
        ],
      },
    },
  ]
  return [
    '{"type":"RUN_STARTED","threadId":"t","runId":"r","protocolVersion":"1.0"}',
    JSON.stringify({
      type: 'ACTIVITY_SNAPSHOT',
      messageId: 'a2ui-surface-request-form',
      activityType: 'a2ui-surface',
      replace: true,
      content: { a2ui_operations: operations },
    }),
    '{"type":"RUN_FINISHED","threadId":"t","runId":"r"}',
  ].join('\n')
}

function shadowButtons(root: ParentNode): HTMLButtonElement[] {
  const buttons: HTMLButtonElement[] = []
  const walk = (node: ParentNode) => {
    for (const button of node.querySelectorAll('button')) {
      if (button instanceof HTMLButtonElement) {
        buttons.push(button)
      }
    }
    for (const element of node.querySelectorAll('*')) {
      if (element.shadowRoot !== null) {
        walk(element.shadowRoot)
      }
    }
  }
  walk(root)
  return buttons
}

function labeledInput(root: ParentNode, label: string): HTMLInputElement {
  const walk = (node: ParentNode): HTMLInputElement | null => {
    for (const lab of node.querySelectorAll('label')) {
      if (lab.textContent !== label) {
        continue
      }
      const owner = lab.parentElement ?? node
      const input = owner.querySelector('input')
      if (input instanceof HTMLInputElement) {
        return input
      }
    }
    for (const element of node.querySelectorAll('*')) {
      if (element.shadowRoot === null) {
        continue
      }
      const nested = walk(element.shadowRoot)
      if (nested !== null) {
        return nested
      }
    }
    return null
  }
  const input = walk(root)
  if (input === null) {
    throw new Error(`Missing input ${label}`)
  }
  return input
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

  it('sends one form submission with the field values and shows the reply', async () => {
    const bodies: Record<string, unknown>[] = []
    server.use(
      http.post(url, async ({ request }) => {
        bodies.push(await readJson(request))
        if (bodies.length === 1) {
          return sseResponse(jsonlToSse(formFixture))
        }
        return sseResponse(jsonlToSse(textReply('Got Ada')))
      }),
    )
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Contact')
    const host = await waitFor(() => surfaceHost('contact-form'))
    const name = await waitFor(() => labeledInput(host, 'Name'))
    const email = await waitFor(() => labeledInput(host, 'Email'))
    fireEvent.input(name, { target: { value: 'Ada' } })
    fireEvent.input(email, { target: { value: 'ada@example.com' } })
    const submit = shadowButtons(host)[0]
    if (submit === undefined) {
      throw new Error('Missing submit')
    }
    fireEvent.click(submit)
    expect(await screen.findByRole('dialog')).toHaveTextContent('Submitted contact form')
    expect(bodies).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => {
      expect(screen.getByText('Got Ada')).toBeInTheDocument()
    })
    expect(screen.getByText('Submitted contact form')).toBeInTheDocument()
    expect(bodies).toHaveLength(2)
    expect(bodies[0]?.threadId).toBe(bodies[1]?.threadId)
    const sent = userActionOf(bodies[1])
    expect(sent.action).toMatchObject({
      name: 'submit_contact',
      surfaceId: 'contact-form',
      sourceComponentId: 'submit',
      context: { name: 'Ada', email: 'ada@example.com' },
    })
    expect(sent.key).toEqual(expect.any(String))
    expect(JSON.stringify(bodies[1]?.messages)).not.toContain('A2UI user action')
  })

  it('sends one action when a button is clicked twice', async () => {
    const bodies: Record<string, unknown>[] = []
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const encoder = new TextEncoder()
    server.use(
      http.post(url, async ({ request }) => {
        bodies.push(await readJson(request))
        if (bodies.length === 1) {
          return sseResponse(jsonlToSse(buttonRun('refresh', 'Refresh')))
        }
        return sseResponse(
          new ReadableStream({
            async start(controller) {
              await gate
              controller.enqueue(encoder.encode(jsonlToSse(textReply('Refreshed the form.'))))
              controller.close()
            },
          }),
        )
      }),
    )
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Show the form')
    const button = await waitFor(() => {
      const found = shadowButtons(surfaceHost('request-form'))[0]
      if (found === undefined) {
        throw new Error('Missing refresh')
      }
      return found
    })
    fireEvent.click(button)
    fireEvent.click(button)
    await waitFor(() => {
      expect(bodies).toHaveLength(2)
    })
    expect(shadowButtons(surfaceHost('request-form'))[0]).toBeDisabled()
    expect(screen.getByText('Refreshed: Request form')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    release()
    await waitFor(() => {
      expect(screen.getByText('Refreshed the form.')).toBeInTheDocument()
    })
    expect(bodies).toHaveLength(2)
  })

  it('reuses the idempotency key when an action is retried', async () => {
    let calls = 0
    const keys: string[] = []
    server.use(
      http.post(url, async ({ request }) => {
        calls += 1
        const body = await readJson(request)
        if (calls === 1) {
          return sseResponse(jsonlToSse(buttonRun('refresh', 'Refresh')))
        }
        keys.push(userActionOf(body).key)
        if (calls === 2) {
          return HttpResponse.error()
        }
        return sseResponse(jsonlToSse(textReply('Saved')))
      }),
    )
    render(<ConversationScreen connection={connection()} sleep={() => Promise.resolve()} />)
    await sendPrompt('Show the form')
    const button = await waitFor(() => {
      const found = shadowButtons(surfaceHost('request-form'))[0]
      if (found === undefined) {
        throw new Error('Missing refresh')
      }
      return found
    })
    fireEvent.click(button)
    await waitFor(() => {
      expect(screen.getByText('Saved')).toBeInTheDocument()
    })
    expect(keys).toEqual([keys[0], keys[0]])
    expect(keys[0]).toEqual(expect.any(String))
    expect(screen.getAllByText('Refreshed: Request form')).toHaveLength(1)
  })

  it('asks before a consequential action and sends nothing when cancelled', async () => {
    const bodies: Record<string, unknown>[] = []
    server.use(
      http.post(url, async ({ request }) => {
        bodies.push(await readJson(request))
        if (bodies.length === 1) {
          return sseResponse(jsonlToSse(buttonRun('submit', 'Submit')))
        }
        return sseResponse(jsonlToSse(textReply('Sent')))
      }),
    )
    render(<ConversationScreen connection={connection()} />)
    await sendPrompt('Show the form')
    const button = await waitFor(() => {
      const found = shadowButtons(surfaceHost('request-form'))[0]
      if (found === undefined) {
        throw new Error('Missing submit')
      }
      return found
    })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(await screen.findByRole('dialog')).toHaveTextContent('Submitted: Request form')
    expect(bodies).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(bodies).toHaveLength(1)
    expect(shadowButtons(surfaceHost('request-form'))[0]).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'New conversation' }))
    expect(screen.queryByText('Submitted: Request form')).not.toBeInTheDocument()
    expect(bodies).toHaveLength(1)
  })
})
