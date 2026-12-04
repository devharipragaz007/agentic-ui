import {
  CONNECTION_METHODS,
  type Connection,
  type ConnectionMethod,
  type ConnectionType,
} from '@agentic-ui/shared'
import { useState, type SubmitEvent } from 'react'

import { connectionFromDraft, type ConnectionFieldErrors } from './connectionDraft'

const SECRET_WARNING =
  'Headers are for development tokens only. Real API keys belong in the bridge.'

function isConnectionMethod(value: string): value is ConnectionMethod {
  return CONNECTION_METHODS.some((method) => method === value)
}

type ConnectionFormProps = {
  initial?: Connection | undefined
  onSave: (connection: Connection) => void
  onCancel: () => void
}

export function ConnectionForm({ initial, onSave, onCancel }: ConnectionFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [type, setType] = useState<ConnectionType>(initial?.type ?? 'agui-direct')
  const [method, setMethod] = useState<ConnectionMethod>(
    initial === undefined ? 'POST' : initial.method,
  )
  const [url, setUrl] = useState(initial?.url ?? '')
  const [agentId, setAgentId] = useState(initial?.agentId ?? '')
  const [headers, setHeaders] = useState(initial?.headers ?? [])
  const [errors, setErrors] = useState<ConnectionFieldErrors>({})

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = connectionFromDraft(initial?.id ?? crypto.randomUUID(), {
      name,
      type,
      url,
      method,
      agentId,
      headers,
    })
    if (!result.ok) {
      setErrors(result.errors)
      return
    }
    setErrors({})
    onSave(result.connection)
  }

  function updateHeader(index: number, field: 'key' | 'value', value: string) {
    setHeaders((current) =>
      current.map((header, headerIndex) =>
        headerIndex === index ? { ...header, [field]: value } : header,
      ),
    )
  }

  function removeHeader(index: number) {
    setHeaders((current) => current.filter((_, headerIndex) => headerIndex !== index))
  }

  return (
    <form
      className="connection-form"
      noValidate
      aria-label={initial === undefined ? 'Add connection' : 'Edit connection'}
      onSubmit={(event) => {
        handleSubmit(event)
      }}
    >
      <div className="field">
        <label htmlFor="connection-name">Name</label>
        <input
          id="connection-name"
          value={name}
          aria-invalid={errors.name !== undefined}
          aria-describedby={errors.name !== undefined ? 'connection-name-error' : undefined}
          onChange={(event) => {
            setName(event.target.value)
          }}
        />
        {errors.name !== undefined ? (
          <p id="connection-name-error" role="alert">
            {errors.name}
          </p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="connection-type">Type</label>
        <select
          id="connection-type"
          value={type}
          onChange={(event) => {
            setType(event.target.value === 'bridge' ? 'bridge' : 'agui-direct')
          }}
        >
          <option value="agui-direct">Direct (AG-UI)</option>
          <option value="bridge">Bridge</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="connection-method">Method</label>
        <select
          id="connection-method"
          value={method}
          onChange={(event) => {
            const value = event.target.value
            if (isConnectionMethod(value)) {
              setMethod(value)
            }
          }}
        >
          {CONNECTION_METHODS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="connection-url">URL</label>
        <input
          id="connection-url"
          type="url"
          value={url}
          aria-invalid={errors.url !== undefined}
          aria-describedby={errors.url !== undefined ? 'connection-url-error' : undefined}
          onChange={(event) => {
            setUrl(event.target.value)
          }}
        />
        {errors.url !== undefined ? (
          <p id="connection-url-error" role="alert">
            {errors.url}
          </p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="connection-agent-id">Agent ID</label>
        <input
          id="connection-agent-id"
          value={agentId}
          onChange={(event) => {
            setAgentId(event.target.value)
          }}
        />
      </div>

      <fieldset className="headers">
        <legend>Headers</legend>
        <p className="warning">{SECRET_WARNING}</p>
        {headers.map((header, index) => (
          <div className="header-row" key={index}>
            <input
              aria-label={`Header ${String(index + 1)} name`}
              value={header.key}
              onChange={(event) => {
                updateHeader(index, 'key', event.target.value)
              }}
            />
            <input
              aria-label={`Header ${String(index + 1)} value`}
              value={header.value}
              onChange={(event) => {
                updateHeader(index, 'value', event.target.value)
              }}
            />
            <button
              type="button"
              onClick={() => {
                removeHeader(index)
              }}
            >
              Remove header {index + 1}
            </button>
          </div>
        ))}
        {errors.headers !== undefined ? (
          <p id="connection-headers-error" role="alert">
            {errors.headers}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => {
            setHeaders((current) => [...current, { key: '', value: '' }])
          }}
        >
          Add header
        </button>
      </fieldset>

      <div className="form-actions">
        <button type="submit">Save connection</button>
        <button
          type="button"
          onClick={() => {
            onCancel()
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
