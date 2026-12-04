import type { Connection } from '@agentic-ui/shared'
import { useEffect, useState } from 'react'

import { ConnectionForm } from './ConnectionForm'
import {
  createConnectionStore,
  type ConnectionState,
  type ConnectionStore,
} from './connectionStore'
import { testAgentConnection } from './testConnection'

type FormMode = { kind: 'closed' } | { kind: 'create' } | { kind: 'edit'; connection: Connection }

type TestStatus = { state: 'testing' } | { state: 'done'; message: string }

type ConnectionsScreenProps = {
  store?: ConnectionStore | undefined
  defaultAgentUrl?: string | undefined
  testConnection?: ((connection: Connection) => Promise<string>) | undefined
  onActiveChange?: ((connection: Connection | null) => void) | undefined
}

export function ConnectionsScreen({
  store = createConnectionStore(localStorage),
  defaultAgentUrl,
  testConnection = testAgentConnection,
  onActiveChange,
}: ConnectionsScreenProps) {
  const [state, setState] = useState<ConnectionState>(() => store.seedDefault(defaultAgentUrl))
  useEffect(() => {
    if (onActiveChange === undefined) {
      return
    }
    const active = state.connections.find((item) => item.id === state.activeId) ?? null
    onActiveChange(active)
  }, [onActiveChange, state])
  const [mode, setMode] = useState<FormMode>({ kind: 'closed' })
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [tests, setTests] = useState<Record<string, TestStatus>>({})

  function runTest(connection: Connection): void {
    setTests((current) => ({ ...current, [connection.id]: { state: 'testing' } }))
    void testConnection(connection).then((message) => {
      setTests((current) => ({ ...current, [connection.id]: { state: 'done', message } }))
    })
  }

  return (
    <section className="connections" aria-labelledby="connections-heading">
      <div className="connections-heading">
        <h2 id="connections-heading">Connections</h2>
        <button
          type="button"
          onClick={() => {
            setMode({ kind: 'create' })
          }}
        >
          Add connection
        </button>
      </div>
      <p>Add an agent endpoint, then test that it speaks AG-UI.</p>

      {state.connections.length === 0 ? <p>No connections yet.</p> : null}

      {state.connections.length > 0 ? (
        <ul className="connection-list">
          {state.connections.map((connection) => {
            const testStatus = tests[connection.id]
            const active = connection.id === state.activeId
            return (
              <li key={connection.id} data-active={active ? 'true' : 'false'}>
                <div className="connection-summary">
                  <strong>{connection.name}</strong>
                  {active ? <span className="active-flag">Active</span> : null}
                  <span>{connection.type === 'agui-direct' ? 'Direct' : 'Bridge'}</span>
                  <span>{connection.method}</span>
                  <span className="connection-url">{connection.url}</span>
                </div>
                <div className="connection-actions">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setState(store.select(connection.id))
                    }}
                  >
                    Select {connection.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode({ kind: 'edit', connection })
                    }}
                  >
                    Edit {connection.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Test connection ${connection.name}`}
                    disabled={testStatus?.state === 'testing'}
                    onClick={() => {
                      runTest(connection)
                    }}
                  >
                    Test connection
                  </button>
                  {pendingDeleteId === connection.id ? (
                    <div role="group" aria-label={`Delete ${connection.name}?`}>
                      <p>Delete {connection.name}?</p>
                      <button
                        type="button"
                        onClick={() => {
                          setState(store.remove(connection.id))
                          setPendingDeleteId(null)
                        }}
                      >
                        Confirm delete {connection.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingDeleteId(null)
                        }}
                      >
                        Cancel delete {connection.name}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingDeleteId(connection.id)
                      }}
                    >
                      Delete {connection.name}
                    </button>
                  )}
                </div>
                {testStatus === undefined ? null : testStatus.state === 'testing' ? (
                  <p role="status">Testing…</p>
                ) : (
                  <p role="status">{testStatus.message}</p>
                )}
              </li>
            )
          })}
        </ul>
      ) : null}

      {mode.kind === 'closed' ? null : (
        <ConnectionForm
          key={mode.kind === 'edit' ? mode.connection.id : 'create'}
          {...(mode.kind === 'edit' ? { initial: mode.connection } : {})}
          onSave={(connection) => {
            setState(store.save(connection))
            setMode({ kind: 'closed' })
          }}
          onCancel={() => {
            setMode({ kind: 'closed' })
          }}
        />
      )}
    </section>
  )
}
