import { ConnectionSchema, type Connection } from '@agentic-ui/shared'
import { z } from 'zod'

export const CONNECTION_STORAGE_KEY = 'agentic-ui.connections'

const storedConnectionStateSchema = z.object({
  connections: z.array(ConnectionSchema),
  activeId: z.string().nullable(),
})

export type ConnectionState = z.infer<typeof storedConnectionStateSchema>

export type ConnectionStorage = Pick<Storage, 'getItem' | 'setItem'>

const emptyState = (): ConnectionState => ({ connections: [], activeId: null })

export function createConnectionStore(storage: ConnectionStorage) {
  function read(): ConnectionState {
    const raw = storage.getItem(CONNECTION_STORAGE_KEY)
    if (raw === null) {
      return emptyState()
    }
    try {
      const parsed: unknown = JSON.parse(raw)
      const result = storedConnectionStateSchema.safeParse(parsed)
      if (!result.success) {
        return emptyState()
      }
      return normalize(result.data)
    } catch {
      return emptyState()
    }
  }

  function write(state: ConnectionState): ConnectionState {
    storage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(state))
    return state
  }

  function save(connection: Connection): ConnectionState {
    const current = read()
    const exists = current.connections.some((item) => item.id === connection.id)
    const connections = exists
      ? current.connections.map((item) => (item.id === connection.id ? connection : item))
      : [...current.connections, connection]
    const activeId = current.activeId === null ? connection.id : current.activeId
    return write({ connections, activeId })
  }

  function remove(id: string): ConnectionState {
    const current = read()
    if (!current.connections.some((item) => item.id === id)) {
      return current
    }
    const connections = current.connections.filter((item) => item.id !== id)
    const activeId = current.activeId === id ? (connections[0]?.id ?? null) : current.activeId
    return write({ connections, activeId })
  }

  function select(id: string): ConnectionState {
    const current = read()
    if (!current.connections.some((item) => item.id === id)) {
      return current
    }
    return write({ connections: current.connections, activeId: id })
  }

  function seedDefault(defaultAgentUrl: string | undefined): ConnectionState {
    if (storage.getItem(CONNECTION_STORAGE_KEY) !== null) {
      return read()
    }
    if (defaultAgentUrl === undefined) {
      return read()
    }
    const parsed = ConnectionSchema.safeParse({
      id: crypto.randomUUID(),
      name: 'Default agent',
      type: 'agui-direct',
      url: defaultAgentUrl,
    })
    if (!parsed.success) {
      return read()
    }
    return save(parsed.data)
  }

  return { load: read, save, remove, select, seedDefault }
}

export type ConnectionStore = ReturnType<typeof createConnectionStore>

function normalize(state: ConnectionState): ConnectionState {
  if (state.activeId === null || state.connections.some((item) => item.id === state.activeId)) {
    return state
  }
  return { connections: state.connections, activeId: null }
}
