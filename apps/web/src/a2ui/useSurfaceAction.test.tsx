import type { ActionPayload } from '@a2ui/web_core'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { A2UISurfaceBlock } from './A2UISurfaceBlock'
import { ActionConfirm } from './ActionConfirm'
import { ActionNotice } from './ActionNotice'
import { STALE_SURFACE_MESSAGE, surfaceRevision, type ActionRequest } from './actionPayload'
import { useSurfaceAction } from './useSurfaceAction'

const catalogId = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json'

function source(name: string, userMessage?: string): ActionPayload {
  const payload: ActionPayload = {
    name,
    surfaceId: 'request-form',
    sourceComponentId: 'go',
    timestamp: '2026-12-04T12:00:00Z',
    context: { name: 'Ada' },
  }
  if (userMessage !== undefined) {
    payload.userMessage = userMessage
  }
  return payload
}

function operationsOf(text: string) {
  return [
    {
      version: '1.0',
      createSurface: { surfaceId: 'request-form', catalogId },
    },
    {
      version: '1.0',
      updateComponents: {
        surfaceId: 'request-form',
        components: [
          { id: 'root', component: 'Column', children: ['title', 'go'] },
          { id: 'title', component: 'Text', text },
          {
            id: 'go',
            component: 'Button',
            child: 'goLabel',
            action: { event: { name: 'delete_row' } },
          },
          { id: 'goLabel', component: 'Text', text: 'Delete' },
        ],
      },
    },
  ]
}

function messagesFor(operations: readonly Record<string, unknown>[]) {
  return [{ surfaceId: 'request-form', operations }]
}

describe('useSurfaceAction', () => {
  it('ignores confirm and cancel before an action, and a click while a run is going', () => {
    const sendAction = vi.fn(() => Promise.resolve())
    const idle = renderHook(() =>
      useSurfaceAction({
        messages: messagesFor([{ version: '1' }]),
        status: 'idle',
        sendAction,
      }),
    )
    act(() => {
      idle.result.current.confirm()
      idle.result.current.cancel()
    })
    expect(sendAction).not.toHaveBeenCalled()
    const running = renderHook(() =>
      useSurfaceAction({
        messages: messagesFor([{ version: '1' }]),
        status: 'running',
        sendAction,
      }),
    )
    act(() => {
      expect(
        running.result.current.onAction({
          payload: source('refresh'),
          revision: surfaceRevision([{ version: '1' }]),
        }),
      ).toBe('ignored')
    })
    expect(sendAction).not.toHaveBeenCalled()
  })

  it('sends one non-consequential action and ignores a second click until it finishes', async () => {
    let resolveSend: () => void = () => undefined
    const sendAction = vi.fn<(request: ActionRequest, transcript: string) => Promise<void>>(
      () =>
        new Promise<void>((resolve) => {
          resolveSend = resolve
        }),
    )
    const revision = surfaceRevision([{ version: '1' }])
    const { result } = renderHook(() =>
      useSurfaceAction({
        messages: messagesFor([{ version: '1' }]),
        status: 'idle',
        sendAction,
      }),
    )
    act(() => {
      expect(result.current.onAction({ payload: source('refresh'), revision })).toBe('sent')
      expect(result.current.onAction({ payload: source('refresh'), revision })).toBe('ignored')
    })
    expect(sendAction).toHaveBeenCalledTimes(1)
    const request = sendAction.mock.calls[0]?.[0]
    expect(request?.userAction.context).toEqual({ name: 'Ada' })
    expect(request?.idempotencyKey).toEqual(expect.any(String))
    expect(sendAction.mock.calls[0]?.[1]).toBe('Refreshed: Request form')
    await act(async () => {
      resolveSend()
      await sendAction.mock.results[0]?.value
    })
    await waitFor(() => {
      expect(result.current.busyComponentId).toBeNull()
    })
  })

  it('holds a consequential action until confirm, and cancel sends nothing', async () => {
    const sendAction = vi.fn(() => Promise.resolve())
    const revision = surfaceRevision([{ version: '1' }])
    const { result } = renderHook(() =>
      useSurfaceAction({
        messages: messagesFor([{ version: '1' }]),
        status: 'idle',
        sendAction,
      }),
    )
    act(() => {
      expect(result.current.onAction({ payload: source('submit'), revision })).toBe('confirm')
    })
    expect(sendAction).not.toHaveBeenCalled()
    expect(result.current.pending?.transcript).toBe('Submitted: Request form')
    act(() => {
      result.current.cancel()
    })
    expect(result.current.pending).toBeNull()
    expect(sendAction).not.toHaveBeenCalled()
    act(() => {
      result.current.onAction({ payload: source('pay'), revision })
    })
    act(() => {
      result.current.confirm()
    })
    await waitFor(() => {
      expect(sendAction).toHaveBeenCalledTimes(1)
      expect(result.current.busyComponentId).toBeNull()
    })
  })

  it('blocks a stale click and a confirm after the surface changes', () => {
    const sendAction = vi.fn(() => Promise.resolve())
    const shown = [{ version: '1' }]
    const { result, rerender } = renderHook(
      ({ operations }: { operations: Record<string, unknown>[] }) =>
        useSurfaceAction({
          messages: messagesFor(operations),
          status: 'idle',
          sendAction,
        }),
      { initialProps: { operations: shown } },
    )
    act(() => {
      expect(
        result.current.onAction({
          payload: source('refresh'),
          revision: surfaceRevision([{ version: 'old' }]),
        }),
      ).toBe('stale')
    })
    expect(result.current.notice).toBe(STALE_SURFACE_MESSAGE)
    expect(sendAction).not.toHaveBeenCalled()
    act(() => {
      result.current.onAction({
        payload: source('delete'),
        revision: surfaceRevision(shown),
      })
    })
    rerender({ operations: [{ version: '2' }] })
    act(() => {
      result.current.confirm()
    })
    expect(result.current.notice).toBe(STALE_SURFACE_MESSAGE)
    expect(result.current.pending).toBeNull()
    expect(sendAction).not.toHaveBeenCalled()
  })

  it('releases the control when sending fails', async () => {
    const sendAction = vi.fn(() => Promise.reject(new Error('down')))
    const revision = surfaceRevision([{ version: '1' }])
    const { result } = renderHook(() =>
      useSurfaceAction({
        messages: messagesFor([{ version: '1' }]),
        status: 'idle',
        sendAction,
      }),
    )
    act(() => {
      result.current.onAction({ payload: source('refresh'), revision })
    })
    await waitFor(() => {
      expect(result.current.busyComponentId).toBeNull()
    })
  })

  it('drops a pending confirm when the conversation is cleared', async () => {
    const sendAction = vi.fn(() => Promise.resolve())
    const shown = [{ version: '1' }]
    const { result, rerender } = renderHook(
      ({
        messages,
      }: {
        messages: { surfaceId: string; operations: readonly Record<string, unknown>[] }[]
      }) =>
        useSurfaceAction({
          messages,
          status: 'idle',
          sendAction,
        }),
      { initialProps: { messages: messagesFor(shown) } },
    )
    act(() => {
      result.current.onAction({ payload: source('submit'), revision: surfaceRevision(shown) })
    })
    expect(result.current.pending).not.toBeNull()
    expect(result.current.notice).toBeNull()
    rerender({ messages: [] })
    await waitFor(() => {
      expect(result.current.pending).toBeNull()
      expect(result.current.busyComponentId).toBeNull()
      expect(result.current.notice).toBeNull()
    })
  })
})

describe('surface action flow', () => {
  it('shows the review message when a confirm outlives the surface it came from', async () => {
    const sendAction = vi.fn<(request: ActionRequest, transcript: string) => Promise<void>>(() =>
      Promise.resolve(),
    )
    function Harness() {
      const [operations, setOperations] = useState(operationsOf('Delete me'))
      const action = useSurfaceAction({
        messages: [{ surfaceId: 'request-form', operations }],
        status: 'idle',
        sendAction,
      })
      return (
        <div>
          <button
            type="button"
            onClick={() => {
              setOperations(operationsOf('Gone'))
            }}
          >
            Replace surface
          </button>
          <ActionNotice notice={action.notice} />
          {action.pending !== null ? (
            <ActionConfirm
              transcript={action.pending.transcript}
              onConfirm={() => {
                action.confirm()
              }}
              onCancel={() => {
                action.cancel()
              }}
            />
          ) : null}
          <A2UISurfaceBlock
            surfaceId="request-form"
            operations={operations}
            busyComponentId={action.busyComponentId}
            onAction={action.onAction}
          />
        </div>
      )
    }
    render(<Harness />)
    const button = await waitFor(() => {
      const host = document.querySelector('[data-surface-id="request-form"]')
      const found = host?.querySelector('a2ui-basic-button')?.querySelector('button')
      if (!(found instanceof HTMLButtonElement)) {
        throw new Error('Missing delete button')
      }
      return found
    })
    fireEvent.click(button)
    expect(await screen.findByRole('dialog')).toHaveTextContent('Deleted: Request form')
    expect(sendAction).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Replace surface' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(STALE_SURFACE_MESSAGE)
    expect(sendAction).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
