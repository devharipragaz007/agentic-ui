import { describe, expect, it } from 'vitest'

import { VERSION } from './index'

describe('VERSION', () => {
  it('is a non-empty semver-style string', () => {
    expect(VERSION).toBe('0.0.0')
  })
})
