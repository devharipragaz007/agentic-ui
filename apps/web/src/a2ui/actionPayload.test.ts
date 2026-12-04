import type { ActionPayload } from '@a2ui/web_core'
import { describe, expect, it } from 'vitest'

import {
  STALE_SURFACE_MESSAGE,
  actionForwardedProps,
  actionIsStale,
  buildUserAction,
  createActionRequest,
  formatActionTranscript,
  revisionFor,
  surfaceRevision,
} from './actionPayload'

function payload(overrides: Partial<ActionPayload> = {}): ActionPayload {
  return {
    name: 'submit',
    surfaceId: 'request-form',
    sourceComponentId: 'submit',
    timestamp: '2026-12-04T12:00:00Z',
    context: { name: 'Ada', email: 'ada@example.com' },
    ...overrides,
  }
}

describe('action payload', () => {
  it('builds the user action from the renderer payload', () => {
    const source = payload({ userMessage: '  Submitted contact form  ' })
    const action = buildUserAction(source)
    expect(action).toEqual({
      name: 'submit',
      surfaceId: 'request-form',
      sourceComponentId: 'submit',
      timestamp: '2026-12-04T12:00:00Z',
      context: { name: 'Ada', email: 'ada@example.com' },
      userMessage: 'Submitted contact form',
    })
    source.context.name = 'Grace'
    expect(action.context.name).toBe('Ada')
  })

  it('leaves out a blank user message', () => {
    expect(buildUserAction(payload({ userMessage: '   ' })).userMessage).toBeUndefined()
  })

  it('attaches one idempotency key and keeps it on a retry of the same request', () => {
    const first = createActionRequest(payload())
    const second = createActionRequest(payload())
    expect(first.idempotencyKey).toEqual(expect.any(String))
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey)
    const reused = createActionRequest(payload(), first.idempotencyKey)
    expect(reused.idempotencyKey).toBe(first.idempotencyKey)
    expect(actionForwardedProps(reused)).toEqual({
      a2uiAction: {
        idempotencyKey: first.idempotencyKey,
        userAction: reused.userAction,
      },
    })
  })

  it('treats a replaced or missing surface as stale', () => {
    const shown = surfaceRevision([{ status: 'Preparing' }])
    expect(actionIsStale(shown, shown)).toBe(false)
    expect(actionIsStale(shown, surfaceRevision([{ status: 'Shipped' }]))).toBe(true)
    expect(actionIsStale(shown, null)).toBe(true)
    expect(STALE_SURFACE_MESSAGE).toBe('This screen was updated — please review.')
  })

  it('reads the latest operations for a surface and skips the others', () => {
    const older = [{ status: 'Preparing' }]
    const newer = [{ status: 'Shipped' }]
    expect(
      revisionFor(
        [
          { surfaceId: 'other', operations: [{ status: 'Nope' }] },
          { surfaceId: 'request-form' },
          { surfaceId: 'request-form', operations: older },
          { surfaceId: 'request-form', operations: newer },
        ],
        'request-form',
      ),
    ).toBe(surfaceRevision(newer))
    expect(revisionFor([{ surfaceId: 'request-form' }], 'request-form')).toBeNull()
    expect(revisionFor([], 'request-form')).toBeNull()
  })

  it('formats a short user line, preferring the action user message', () => {
    expect(formatActionTranscript('submit', 'request-form', '  Submitted contact form ')).toBe(
      'Submitted contact form',
    )
    expect(formatActionTranscript('submit', 'request-form')).toBe('Submitted: Request form')
    expect(formatActionTranscript('submit', 'request-form', '   ')).toBe('Submitted: Request form')
    expect(formatActionTranscript('approve', '')).toBe('Approved: screen')
    expect(formatActionTranscript('nudge', 'order-card')).toBe('Nudge: Order card')
    expect(formatActionTranscript('', 'request-form')).toBe('Action: Request form')
  })
})
