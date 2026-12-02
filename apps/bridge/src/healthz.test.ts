import { describe, expect, it } from 'vitest'

import { buildApp } from './app'

describe('GET /healthz', () => {
  it('returns ok true', async () => {
    const app = buildApp()
    const response = await app.inject({
      method: 'GET',
      url: '/healthz',
    })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ ok: true, version: '0.0.0' })
    await app.close()
  })
})
