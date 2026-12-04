import { ConnectionSchema, type Connection } from '@agentic-ui/shared'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ConnectionForm } from './ConnectionForm'

function renderForm(initial?: Connection) {
  const onSave = vi.fn<(connection: Connection) => void>()
  const onCancel = vi.fn()
  render(
    <ConnectionForm
      {...(initial === undefined ? {} : { initial })}
      onSave={onSave}
      onCancel={onCancel}
    />,
  )
  return { onSave, onCancel }
}

afterEach(() => {
  cleanup()
})

describe('ConnectionForm', () => {
  it('shows an inline url error and does not save an invalid connection', () => {
    const { onSave } = renderForm()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Local' } })
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'not-a-url' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid URL')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('shows a name error, then saves once the form is valid and clears the error', () => {
    const { onSave } = renderForm()
    fireEvent.change(screen.getByLabelText('URL'), {
      target: { value: 'http://localhost:8787/agent' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a name')
    expect(onSave).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Local' } })
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'bridge' } })
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'agui-direct' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(onSave).toHaveBeenCalledTimes(1)
    const saved = onSave.mock.calls[0]?.[0]
    expect(saved?.name).toBe('Local')
    expect(saved?.type).toBe('agui-direct')
    expect(saved?.method).toBe('POST')
    expect(saved?.url).toBe('http://localhost:8787/agent')
    expect(saved?.id).toEqual(expect.any(String))
  })

  it('saves headers and an agent id, and can remove one header of two', () => {
    const { onSave } = renderForm()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Local' } })
    fireEvent.change(screen.getByLabelText('URL'), {
      target: { value: 'http://localhost:8787/agent' },
    })
    fireEvent.change(screen.getByLabelText('Agent ID'), { target: { value: 'planner' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add header' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add header' }))
    fireEvent.change(screen.getByLabelText('Header 1 name'), { target: { value: 'Authorization' } })
    fireEvent.change(screen.getByLabelText('Header 1 value'), { target: { value: 'Bearer dev' } })
    fireEvent.change(screen.getByLabelText('Header 2 name'), { target: { value: 'X-Tenant' } })
    fireEvent.change(screen.getByLabelText('Header 2 value'), { target: { value: 'local' } })
    fireEvent.click(screen.getByRole('button', { name: 'Remove header 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    const saved = onSave.mock.calls[0]?.[0]
    expect(saved?.agentId).toBe('planner')
    expect(saved?.headers).toEqual([{ key: 'X-Tenant', value: 'local' }])
  })

  it('shows a header error and does not save', () => {
    const { onSave } = renderForm()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Local' } })
    fireEvent.change(screen.getByLabelText('URL'), {
      target: { value: 'http://localhost:8787/agent' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add header' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a header name')
    expect(onSave).not.toHaveBeenCalled()
    expect(
      screen.getByText(
        'Headers are for development tokens only. Real API keys belong in the bridge.',
      ),
    ).toBeInTheDocument()
  })

  it('fills an existing connection and keeps its id', () => {
    const initial = ConnectionSchema.parse({
      id: 'conn-1',
      name: 'Local',
      type: 'bridge',
      url: 'http://localhost:8787/agent',
      agentId: 'planner',
      headers: [{ key: 'Authorization', value: 'Bearer dev' }],
    })
    const { onSave } = renderForm(initial)
    expect(screen.getByLabelText('Name')).toHaveValue('Local')
    expect(screen.getByLabelText('Type')).toHaveValue('bridge')
    expect(screen.getByLabelText('Method')).toHaveValue('POST')
    expect(screen.getByLabelText('URL')).toHaveValue('http://localhost:8787/agent')
    expect(screen.getByLabelText('Agent ID')).toHaveValue('planner')
    expect(screen.getByLabelText('Header 1 name')).toHaveValue('Authorization')
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    const saved = onSave.mock.calls[0]?.[0]
    expect(saved?.id).toBe('conn-1')
    expect(saved?.name).toBe('Renamed')
  })

  it('fills a connection that has no headers or agent id', () => {
    const initial = ConnectionSchema.parse({
      id: 'conn-2',
      name: 'Plain',
      type: 'agui-direct',
      url: 'http://localhost:8787/agent',
    })
    renderForm(initial)
    expect(screen.getByLabelText('Agent ID')).toHaveValue('')
    expect(screen.queryByLabelText('Header 1 name')).not.toBeInTheDocument()
  })

  it('saves the request method the user picks and ignores an unknown value', () => {
    const initial = ConnectionSchema.parse({
      id: 'conn-3',
      name: 'Local',
      type: 'agui-direct',
      url: 'http://localhost:8787/agent',
      method: 'GET',
    })
    const { onSave } = renderForm(initial)
    expect(screen.getByLabelText('Method')).toHaveValue('GET')
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'OPTIONS' } })
    expect(screen.getByLabelText('Method')).toHaveValue('GET')
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'PUT' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    expect(onSave.mock.calls[0]?.[0]?.method).toBe('PUT')
  })

  it('cancels without saving', () => {
    const { onSave, onCancel } = renderForm()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Local' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
  })
})
