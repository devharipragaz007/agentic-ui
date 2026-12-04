import { ConnectionSchema, type Connection } from '@agentic-ui/shared'
import { describe, expect, it } from 'vitest'

import {
  CONNECTION_STORAGE_KEY,
  createConnectionStore,
  type ConnectionStorage,
} from './connectionStore'

function memoryStorage(initial?: string): ConnectionStorage & { raw(): string | null } {
  const values = new Map<string, string>()
  if (initial !== undefined) {
    values.set(CONNECTION_STORAGE_KEY, initial)
  }
  return {
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      values.set(key, value)
    },
    raw() {
      return values.get(CONNECTION_STORAGE_KEY) ?? null
    },
  }
}

function connection(overrides: Partial<Connection> = {}): Connection {
  return ConnectionSchema.parse({
    id: 'conn-1',
    name: 'Local',
    type: 'agui-direct',
    url: 'http://localhost:8787/agent',
    ...overrides,
  })
}

describe('connectionStore', () => {
  it('loads an empty state when nothing has been stored', () => {
    const store = createConnectionStore(memoryStorage())
    expect(store.load()).toEqual({ connections: [], activeId: null })
  })

  it('saves a connection and selects it when nothing is active', () => {
    const storage = memoryStorage()
    const store = createConnectionStore(storage)
    const saved = store.save(connection())
    expect(saved).toEqual({ connections: [connection()], activeId: 'conn-1' })
    expect(store.load()).toEqual(saved)
    expect(storage.raw()).toContain('conn-1')
  })

  it('keeps the active connection when another is added and replaces one on edit', () => {
    const store = createConnectionStore(memoryStorage())
    store.save(connection())
    const second = connection({ id: 'conn-2', name: 'Other', url: 'http://localhost:9999/agent' })
    expect(store.save(second).activeId).toBe('conn-1')
    const edited = connection({ id: 'conn-2', name: 'Renamed', url: 'http://localhost:9999/agent' })
    const state = store.save(edited)
    expect(state.connections.map((item) => item.name)).toEqual(['Local', 'Renamed'])
    expect(state.activeId).toBe('conn-1')
  })

  it('selects a stored connection and ignores an unknown id', () => {
    const storage = memoryStorage()
    const store = createConnectionStore(storage)
    store.save(connection())
    store.save(connection({ id: 'conn-2', name: 'Other', url: 'http://localhost:9999/agent' }))
    expect(store.select('conn-2').activeId).toBe('conn-2')
    const raw = storage.raw()
    expect(store.select('missing')).toEqual(store.load())
    expect(storage.raw()).toBe(raw)
  })

  it('removes a connection and selects the next one when the active one is removed', () => {
    const store = createConnectionStore(memoryStorage())
    store.save(connection())
    store.save(connection({ id: 'conn-2', name: 'Other', url: 'http://localhost:9999/agent' }))
    expect(store.remove('missing').connections).toHaveLength(2)
    const state = store.remove('conn-1')
    expect(state.connections.map((item) => item.id)).toEqual(['conn-2'])
    expect(state.activeId).toBe('conn-2')
  })

  it('clears the active id when the last connection is removed and keeps it when another is removed', () => {
    const store = createConnectionStore(memoryStorage())
    store.save(connection())
    store.save(connection({ id: 'conn-2', name: 'Other', url: 'http://localhost:9999/agent' }))
    store.select('conn-2')
    expect(store.remove('conn-1').activeId).toBe('conn-2')
    expect(store.remove('conn-2')).toEqual({ connections: [], activeId: null })
  })

  it('drops corrupt storage and a dangling active id', () => {
    expect(createConnectionStore(memoryStorage('not-json')).load()).toEqual({
      connections: [],
      activeId: null,
    })
    expect(createConnectionStore(memoryStorage('{"connections":[]}')).load()).toEqual({
      connections: [],
      activeId: null,
    })
    const dangling = JSON.stringify({
      connections: [connection()],
      activeId: 'gone',
    })
    expect(createConnectionStore(memoryStorage(dangling)).load()).toEqual({
      connections: [connection()],
      activeId: null,
    })
  })

  it('keeps a stored active id that still matches a connection', () => {
    const stored = JSON.stringify({
      connections: [
        connection(),
        connection({ id: 'conn-2', name: 'Other', url: 'http://localhost:9999/agent' }),
      ],
      activeId: 'conn-2',
    })
    expect(createConnectionStore(memoryStorage(stored)).load().activeId).toBe('conn-2')
    const inactive = JSON.stringify({ connections: [connection()], activeId: null })
    expect(createConnectionStore(memoryStorage(inactive)).load().activeId).toBeNull()
  })

  it('seeds a default connection only when storage is empty and the url is valid', () => {
    const seeded = createConnectionStore(memoryStorage()).seedDefault('http://localhost:8000/agent')
    expect(seeded.connections).toHaveLength(1)
    expect(seeded.connections[0]?.name).toBe('Default agent')
    expect(seeded.connections[0]?.url).toBe('http://localhost:8000/agent')
    expect(seeded.connections[0]?.type).toBe('agui-direct')
    expect(seeded.activeId).toBe(seeded.connections[0]?.id)

    const existing = createConnectionStore(memoryStorage())
    existing.save(connection())
    expect(existing.seedDefault('http://localhost:8000/agent').connections).toHaveLength(1)
    expect(existing.load().connections[0]?.name).toBe('Local')

    expect(createConnectionStore(memoryStorage()).seedDefault(undefined)).toEqual({
      connections: [],
      activeId: null,
    })
    expect(createConnectionStore(memoryStorage()).seedDefault('not-a-url')).toEqual({
      connections: [],
      activeId: null,
    })
    expect(
      createConnectionStore(memoryStorage('not-json')).seedDefault('http://localhost:8000/agent'),
    ).toEqual({
      connections: [],
      activeId: null,
    })
  })
})
