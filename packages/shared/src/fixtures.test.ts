import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { EventSchemas } from '@ag-ui/core/schemas'
import { describe, expect, it } from 'vitest'

const fixturesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures')

const FIXTURES = [
  'agent-error.jsonl',
  'a2ui-card.jsonl',
  'a2ui-form.jsonl',
  'surface-update.jsonl',
  'text-only-reply.jsonl',
] as const

function parseJsonLine(line: string): unknown {
  return JSON.parse(line) as unknown
}

function eventsIn(name: string): unknown[] {
  const raw = readFileSync(path.join(fixturesDir, name), 'utf8')
  const lines = raw.split('\n').filter((line) => line.trim().length > 0)
  expect(lines.length).toBeGreaterThan(0)
  return lines.map((line) => EventSchemas.parse(parseJsonLine(line)))
}

function eventType(event: unknown): string {
  if (
    typeof event === 'object' &&
    event !== null &&
    'type' in event &&
    typeof event.type === 'string'
  ) {
    return event.type
  }
  throw new Error('parsed event has no type')
}

function operationsOf(event: unknown): unknown[] | undefined {
  if (typeof event !== 'object' || event === null) {
    return undefined
  }
  if (!('type' in event) || event.type !== 'ACTIVITY_SNAPSHOT') {
    return undefined
  }
  if (!('activityType' in event) || event.activityType !== 'a2ui-surface') {
    return undefined
  }
  if (!('content' in event) || typeof event.content !== 'object' || event.content === null) {
    return undefined
  }
  if (!('a2ui_operations' in event.content)) {
    return undefined
  }
  return toUnknownList(event.content.a2ui_operations)
}

function toUnknownList(value: unknown): unknown[] | undefined {
  if (!Array.isArray(value)) {
    return undefined
  }
  const items: unknown[] = []
  for (const item of value) {
    items.push(item as unknown)
  }
  return items
}

describe('AG-UI fixtures', () => {
  it('ships the five recorded streams and names each one in the README', () => {
    const names = readdirSync(fixturesDir)
      .filter((name) => name.endsWith('.jsonl'))
      .sort()
    expect(names).toEqual([...FIXTURES].sort())
    const readme = readFileSync(path.join(fixturesDir, 'README.md'), 'utf8')
    for (const name of FIXTURES) {
      expect(readme).toContain(name)
    }
  })

  it.each(FIXTURES)('parses every line of %s with @ag-ui/core', (name) => {
    const events = eventsIn(name)
    expect(events.every((event) => eventType(event).length > 0)).toBe(true)
  })

  it('streams a text-only reply as content deltas', () => {
    const types = eventsIn('text-only-reply.jsonl').map(eventType)
    expect(types).toEqual([
      'RUN_STARTED',
      'TEXT_MESSAGE_START',
      'TEXT_MESSAGE_CONTENT',
      'TEXT_MESSAGE_CONTENT',
      'TEXT_MESSAGE_END',
      'RUN_FINISHED',
    ])
  })

  it('carries the order card inside an a2ui-surface snapshot', () => {
    const events = eventsIn('a2ui-card.jsonl')
    const snapshots = events
      .map(operationsOf)
      .filter((operations): operations is unknown[] => operations !== undefined)
    expect(snapshots).toHaveLength(1)
    expect(JSON.stringify(snapshots[0])).toContain('"component":"Card"')
    expect(events.map(eventType)).toContain('TOOL_CALL_RESULT')
  })

  it('carries the contact form inside an a2ui-surface snapshot', () => {
    const snapshots = eventsIn('a2ui-form.jsonl')
      .map(operationsOf)
      .filter((operations): operations is unknown[] => operations !== undefined)
    expect(snapshots).toHaveLength(1)
    const encoded = JSON.stringify(snapshots[0])
    expect(encoded).toContain('"component":"TextField"')
    expect(encoded).toContain('"name":"submit_contact"')
  })

  it('updates one surface with a second replace snapshot', () => {
    const snapshots = eventsIn('surface-update.jsonl').filter(
      (event) => operationsOf(event) !== undefined,
    )
    expect(snapshots).toHaveLength(2)
    const messageIds = snapshots.map((event) => {
      if (typeof event === 'object' && event !== null && 'messageId' in event) {
        return event.messageId
      }
      return undefined
    })
    expect(messageIds[0]).toBe(messageIds[1])
    expect(JSON.stringify(operationsOf(snapshots[0]))).toContain('Preparing')
    expect(JSON.stringify(operationsOf(snapshots[1]))).toContain('Shipped')
  })

  it('ends the error stream with RUN_ERROR and no RUN_FINISHED', () => {
    const types = eventsIn('agent-error.jsonl').map(eventType)
    expect(types).toContain('RUN_ERROR')
    expect(types).not.toContain('RUN_FINISHED')
  })
})
