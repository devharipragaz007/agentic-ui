import { describe, expect, it } from 'vitest'

import { findFirstField, focusForm, focusWhenReady } from './focusField'

describe('focusField', () => {
  it('returns the first light-dom field', () => {
    const root = document.createElement('div')
    const input = document.createElement('input')
    root.append(document.createElement('span'), input)
    expect(findFirstField(root)).toBe(input)
  })

  it('walks an open shadow root and skips a shadow root with no field', async () => {
    const root = document.createElement('div')
    const emptyHost = document.createElement('div')
    emptyHost.attachShadow({ mode: 'open' })
    const host = document.createElement('div')
    const shadow = host.attachShadow({ mode: 'open' })
    const input = document.createElement('input')
    shadow.append(input)
    root.append(document.createElement('span'), emptyHost, host)
    expect(findFirstField(root)).toBe(input)
    const empty = document.createElement('div')
    expect(findFirstField(empty)).toBeNull()
    await focusWhenReady(empty)
  })

  it('waits for a custom element update, then focuses', async () => {
    const root = document.createElement('div')
    document.body.append(root)
    const plain = document.createElement('span')
    const host = document.createElement('div')
    const input = document.createElement('input')
    let resolveUpdate: () => void = () => undefined
    const updateComplete = new Promise<void>((resolve) => {
      resolveUpdate = resolve
    })
    Object.defineProperty(host, 'updateComplete', { value: updateComplete })
    const ignored = document.createElement('div')
    Object.defineProperty(ignored, 'updateComplete', { value: 1 })
    host.append(input)
    root.append(plain, ignored, host)
    const pending = focusWhenReady(root)
    expect(document.activeElement).not.toBe(input)
    resolveUpdate()
    await pending
    expect(document.activeElement).toBe(input)
    root.remove()
  })

  it('focuses a form host and ignores everything else', async () => {
    const root = document.createElement('div')
    document.body.append(root)
    const input = document.createElement('input')
    root.append(input)
    focusForm(null, true)
    focusForm(root, false)
    expect(document.activeElement).not.toBe(input)
    focusForm(root, true)
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    expect(document.activeElement).toBe(input)
    root.remove()
  })
})
