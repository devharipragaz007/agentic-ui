import { ConnectionSchema } from '@agentic-ui/shared'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { ConnectionsScreen } from './ConnectionsScreen'
import { CONNECTION_STORAGE_KEY, createConnectionStore } from './connectionStore'

const server = setupServer()
const agentUrl = 'http://agent.test/run'

const runStarted = {
  type: 'RUN_STARTED',
  threadId: 'thread-1',
  runId: 'run-1',
  protocolVersion: '1.0',
}
const runFinished = { type: 'RUN_FINISHED', threadId: 'thread-1', runId: 'run-1' }

function eventStream(): string {
  return `data: ${JSON.stringify(runStarted)}\n\ndata: ${JSON.stringify(runFinished)}\n\n`
}

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem(key: string) {
      return values.get(key) ?? null
    },
    setItem(key: string, value: string) {
      values.set(key, value)
    },
  }
}

function addConnection(name: string, url: string, type: 'agui-direct' | 'bridge' = 'agui-direct') {
  fireEvent.click(screen.getByRole('button', { name: 'Add connection' }))
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } })
  fireEvent.change(screen.getByLabelText('URL'), { target: { value: url } })
  if (type === 'bridge') {
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'bridge' } })
  }
  fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

describe('ConnectionsScreen', () => {
  it('rejects an invalid url inline and does not store it', () => {
    render(<ConnectionsScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Add connection' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Local' } })
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'not-a-url' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid URL')
    expect(screen.getByText('No connections yet.')).toBeInTheDocument()
    expect(localStorage.getItem(CONNECTION_STORAGE_KEY)).toBeNull()
  })

  it('keeps a saved connection selected after the screen is opened again', () => {
    const first = render(<ConnectionsScreen />)
    addConnection('Local', 'http://localhost:8787/agent')
    expect(screen.getByRole('button', { name: 'Select Local' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText('Active')).toBeInTheDocument()
    first.unmount()

    render(<ConnectionsScreen />)
    expect(screen.getByText('Local')).toBeInTheDocument()
    expect(screen.getByText('http://localhost:8787/agent')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Select Local' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('selects, edits, and deletes a connection after confirmation', () => {
    render(<ConnectionsScreen />)
    addConnection('Local', 'http://localhost:8787/agent')
    addConnection('Other', 'http://localhost:9999/agent', 'bridge')
    expect(screen.getByText('Direct')).toBeInTheDocument()
    expect(screen.getByText('Bridge')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Select Other' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Select Other' }))
    expect(screen.getByRole('button', { name: 'Select Other' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Edit Local' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Local')).toBeInTheDocument()
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Edit Local' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    expect(screen.getByText('Renamed')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Delete Renamed' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel delete Renamed' }))
    expect(screen.getByText('Renamed')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Delete Renamed' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete Renamed' }))
    expect(screen.queryByText('Renamed')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Select Other' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('shows Testing and then the probe result', async () => {
    const store = createConnectionStore(memoryStorage())
    store.save(
      ConnectionSchema.parse({
        id: 'conn-1',
        name: 'Local',
        type: 'agui-direct',
        url: agentUrl,
      }),
    )
    let finish: (message: string) => void = () => undefined
    render(
      <ConnectionsScreen
        store={store}
        testConnection={() =>
          new Promise((resolve) => {
            finish = resolve
          })
        }
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Test connection Local' }))
    expect(screen.getByRole('status')).toHaveTextContent('Testing…')
    expect(screen.getByRole('button', { name: 'Test connection Local' })).toBeDisabled()
    finish('Connected')
    expect(await screen.findByRole('status')).toHaveTextContent('Connected')
  })

  it('shows Connected for a reachable AG-UI endpoint', async () => {
    server.use(
      http.post(agentUrl, () => {
        return new HttpResponse(eventStream(), {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        })
      }),
    )
    render(<ConnectionsScreen />)
    addConnection('Local', agentUrl)
    fireEvent.click(screen.getByRole('button', { name: 'Test connection Local' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Connected')
  })

  it('shows a plain 401 message', async () => {
    server.use(http.post(agentUrl, () => new HttpResponse('nope', { status: 401 })))
    render(<ConnectionsScreen />)
    addConnection('Local', agentUrl)
    fireEvent.click(screen.getByRole('button', { name: 'Test connection Local' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Unauthorized (401). Check the development token.',
    )
  })

  it('shows a plain unreachable message when the network fails', async () => {
    server.use(http.post(agentUrl, () => HttpResponse.error()))
    render(<ConnectionsScreen />)
    addConnection('Local', agentUrl)
    fireEvent.click(screen.getByRole('button', { name: 'Test connection Local' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Unreachable. Check the URL and that the agent is running.',
    )
  })

  it('shows a plain message when the response is not AG-UI', async () => {
    server.use(http.post(agentUrl, () => HttpResponse.json({ ok: true })))
    render(<ConnectionsScreen />)
    addConnection('Local', agentUrl)
    fireEvent.click(screen.getByRole('button', { name: 'Test connection Local' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'That URL is not an AG-UI endpoint.',
    )
  })

  it('seeds a default connection from the configured url and leaves an invalid one unset', () => {
    const seeded = render(<ConnectionsScreen defaultAgentUrl="http://localhost:8000/agent" />)
    expect(screen.getByText('Default agent')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Select Default agent' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    seeded.unmount()
    localStorage.clear()

    render(<ConnectionsScreen defaultAgentUrl="not-a-url" />)
    expect(screen.getByText('No connections yet.')).toBeInTheDocument()
    expect(localStorage.getItem(CONNECTION_STORAGE_KEY)).toBeNull()
  })

  it('reports the active connection and an empty list', () => {
    const onActiveChange = vi.fn()
    const empty = render(
      <ConnectionsScreen
        store={createConnectionStore(memoryStorage())}
        onActiveChange={onActiveChange}
      />,
    )
    expect(onActiveChange).toHaveBeenCalledWith(null)
    empty.unmount()

    const store = createConnectionStore(memoryStorage())
    store.save(
      ConnectionSchema.parse({
        id: 'conn-1',
        name: 'Local',
        type: 'agui-direct',
        url: agentUrl,
      }),
    )
    const onActive = vi.fn()
    render(<ConnectionsScreen store={store} onActiveChange={onActive} />)
    expect(onActive).toHaveBeenCalledWith(expect.objectContaining({ id: 'conn-1', method: 'POST' }))
  })

  it('does not replace connections that are already stored', () => {
    localStorage.setItem(CONNECTION_STORAGE_KEY, 'not-json')
    render(<ConnectionsScreen defaultAgentUrl="http://localhost:8000/agent" />)
    expect(screen.queryByText('Default agent')).not.toBeInTheDocument()
    expect(screen.getByText('No connections yet.')).toBeInTheDocument()
  })
})
