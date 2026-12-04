import { describe, expect, it } from 'vitest'

import { syncBusyControl } from './actionControl'

function widget(fields: Record<string, unknown>, withButton: boolean): HTMLElement {
  const element = document.createElement('div')
  Object.assign(element, fields)
  if (withButton) {
    const shadow = element.attachShadow({ mode: 'open' })
    shadow.append(document.createElement('button'))
  } else {
    element.attachShadow({ mode: 'open' })
  }
  return element
}

function buttonOf(element: HTMLElement): HTMLButtonElement {
  const button = element.shadowRoot?.querySelector('button')
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error('Missing button')
  }
  return button
}

describe('syncBusyControl', () => {
  it('does nothing when the host is missing or has no action button', () => {
    expect(() => {
      syncBusyControl(null, 'go')
    }).not.toThrow()
    const host = document.createElement('div')
    const plain = document.createElement('span')
    const emptyContext = widget({ context: {} }, true)
    const numericId = widget({ context: { componentModel: { id: 1 } }, node: 1 }, true)
    const blankId = widget(
      { context: { componentModel: { id: '' } }, node: { componentId: '' } },
      false,
    )
    const idWithoutButton = widget({ context: { componentModel: { id: 'go' } } }, false)
    host.append(plain, emptyContext, numericId, blankId, idWithoutButton)
    syncBusyControl(host, 'go')
    expect(buttonOf(emptyContext).disabled).toBe(false)
    expect(buttonOf(numericId).disabled).toBe(false)
  })

  it('disables only the triggering control, including one nested in a shadow root', () => {
    const host = document.createElement('div')
    const submit = widget({ context: { componentModel: { id: 'submit' } } }, true)
    const other = widget(
      { context: { componentModel: { id: '' } }, node: { componentId: 'refresh' } },
      true,
    )
    const outer = document.createElement('section')
    const nested = widget({ node: { componentId: 'pay' } }, true)
    outer.attachShadow({ mode: 'open' }).append(nested)
    host.append(submit, other, outer)
    syncBusyControl(host, 'submit')
    expect(buttonOf(submit).disabled).toBe(true)
    expect(buttonOf(other).disabled).toBe(false)
    expect(buttonOf(nested).disabled).toBe(false)
    syncBusyControl(host, null)
    expect(buttonOf(submit).disabled).toBe(false)
    syncBusyControl(host, 'pay')
    expect(buttonOf(nested).disabled).toBe(true)
    expect(buttonOf(submit).disabled).toBe(false)
  })
})
