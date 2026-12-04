import { describe, expect, it } from 'vitest'

import { connectionFromDraft, type ConnectionDraft } from './connectionDraft'

const draft: ConnectionDraft = {
  name: 'Local',
  type: 'agui-direct',
  url: 'http://localhost:8787/agent',
  method: 'POST',
  agentId: '',
  headers: [],
}

describe('connectionFromDraft', () => {
  it('omits a blank agent id and empty headers', () => {
    const result = connectionFromDraft('conn-1', { ...draft, agentId: '   ' })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.connection).toEqual({
        id: 'conn-1',
        name: 'Local',
        type: 'agui-direct',
        url: 'http://localhost:8787/agent',
        method: 'POST',
      })
      expect(result.connection).not.toHaveProperty('agentId')
      expect(result.connection).not.toHaveProperty('headers')
    }
  })

  it('keeps an agent id and headers', () => {
    const result = connectionFromDraft('conn-1', {
      ...draft,
      type: 'bridge',
      agentId: 'planner',
      headers: [{ key: 'Authorization', value: 'Bearer dev' }],
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.connection.agentId).toBe('planner')
      expect(result.connection.headers).toEqual([{ key: 'Authorization', value: 'Bearer dev' }])
      expect(result.connection.type).toBe('bridge')
    }
  })

  it('reports a name error', () => {
    const result = connectionFromDraft('conn-1', { ...draft, name: ' ' })
    expect(result).toEqual({ ok: false, errors: { name: 'Enter a name' } })
  })

  it('reports a url error', () => {
    const result = connectionFromDraft('conn-1', { ...draft, url: 'not-a-url' })
    expect(result).toEqual({ ok: false, errors: { url: 'Enter a valid URL' } })
  })

  it('reports a header error for a blank name and for duplicates', () => {
    const blank = connectionFromDraft('conn-1', {
      ...draft,
      headers: [{ key: ' ', value: 'dev' }],
    })
    expect(blank).toEqual({ ok: false, errors: { headers: 'Enter a header name' } })
    const duplicate = connectionFromDraft('conn-1', {
      ...draft,
      headers: [
        { key: 'Authorization', value: 'one' },
        { key: 'Authorization', value: 'two' },
      ],
    })
    expect(duplicate).toEqual({ ok: false, errors: { headers: 'Header names must be unique' } })
  })

  it('reports a method error', () => {
    const result = connectionFromDraft('conn-1', {
      ...draft,
      method: 'OPTIONS' as ConnectionDraft['method'],
    })
    expect(result).toEqual({ ok: false, errors: { method: 'Choose a request method' } })
  })

  it('returns no field error when the id itself is invalid', () => {
    const result = connectionFromDraft(' ', draft)
    expect(result).toEqual({ ok: false, errors: {} })
  })
})
