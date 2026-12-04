import { describe, expect, it } from 'vitest'

import { ConnectionSchema } from './connection'

const valid = {
  id: 'conn-1',
  name: 'Local agent',
  type: 'agui-direct' as const,
  url: 'http://localhost:8787/agent',
}

describe('ConnectionSchema', () => {
  it('accepts a direct connection without headers or an agent id', () => {
    expect(ConnectionSchema.parse(valid)).toEqual({ ...valid, method: 'POST' })
  })

  it('keeps a request method the user chose', () => {
    expect(ConnectionSchema.parse({ ...valid, method: 'PUT' }).method).toBe('PUT')
  })

  it('rejects a method that is not a request method', () => {
    const result = ConnectionSchema.safeParse({ ...valid, method: 'OPTIONS' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('Choose a request method')
    }
  })

  it('trims the name and url and keeps headers and an agent id', () => {
    const parsed = ConnectionSchema.parse({
      ...valid,
      name: '  Local agent  ',
      url: '  http://localhost:8787/agent  ',
      type: 'bridge',
      agentId: '  planner  ',
      headers: [{ key: ' Authorization ', value: 'Bearer dev' }],
    })
    expect(parsed).toEqual({
      ...valid,
      method: 'POST',
      type: 'bridge',
      agentId: 'planner',
      headers: [{ key: 'Authorization', value: 'Bearer dev' }],
    })
  })

  it('rejects an empty name', () => {
    const result = ConnectionSchema.safeParse({ ...valid, name: '   ' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('Enter a name')
    }
  })

  it('rejects an invalid url', () => {
    const result = ConnectionSchema.safeParse({ ...valid, url: 'not-a-url' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('Enter a valid URL')
    }
  })

  it('rejects an empty url', () => {
    expect(ConnectionSchema.safeParse({ ...valid, url: '' }).success).toBe(false)
  })

  it('rejects an unknown connection type', () => {
    expect(ConnectionSchema.safeParse({ ...valid, type: 'socket' }).success).toBe(false)
  })

  it('rejects an empty id', () => {
    expect(ConnectionSchema.safeParse({ ...valid, id: ' ' }).success).toBe(false)
  })

  it('rejects a blank header name', () => {
    const result = ConnectionSchema.safeParse({
      ...valid,
      headers: [{ key: ' ', value: 'dev' }],
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('Enter a header name')
    }
  })

  it('rejects duplicate header names', () => {
    const result = ConnectionSchema.safeParse({
      ...valid,
      headers: [
        { key: 'Authorization', value: 'one' },
        { key: 'Authorization', value: 'two' },
      ],
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('Header names must be unique')
    }
  })

  it('accepts two different headers', () => {
    const parsed = ConnectionSchema.parse({
      ...valid,
      headers: [
        { key: 'Authorization', value: 'Bearer dev' },
        { key: 'X-Tenant', value: 'local' },
      ],
    })
    expect(parsed.headers).toHaveLength(2)
  })

  it('rejects an empty agent id when one is provided', () => {
    expect(ConnectionSchema.safeParse({ ...valid, agentId: ' ' }).success).toBe(false)
  })
})
