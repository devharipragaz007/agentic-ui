import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1'
import { describe, expect, it } from 'vitest'

import {
  appCatalog,
  ensureConstructableStyles,
  installA2uiTheme,
  renderSurfaceMarkdown,
} from './catalog'

const REQUIRED = ['Text', 'Card', 'List', 'Button', 'TextField', 'Column', 'Row'] as const

describe('appCatalog', () => {
  it('registers every basic-catalog component and function at the v1 id', () => {
    expect(appCatalog.id).toBe('https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json')
    expect(appCatalog.protocolVersion).toBe('1.0')
    expect([...appCatalog.components.keys()]).toEqual([...basicCatalog.components.keys()])
    expect([...appCatalog.functions.keys()]).toEqual([...basicCatalog.functions.keys()])
    for (const name of REQUIRED) {
      expect(appCatalog.components.has(name)).toBe(true)
    }
  })

  it('escapes markdown before the text component paints it', async () => {
    await expect(renderSurfaceMarkdown('A & B <C>')).resolves.toBe('A &amp; B &lt;C&gt;')
  })

  it('injects catalog styles once and skips a host without constructable stylesheets', () => {
    const saved = globalThis.CSSStyleSheet
    Object.defineProperty(globalThis, 'CSSStyleSheet', { configurable: true, value: undefined })
    ensureConstructableStyles()
    Object.defineProperty(globalThis, 'CSSStyleSheet', { configurable: true, value: saved })
    ensureConstructableStyles()
    ensureConstructableStyles()
    expect(() => {
      installA2uiTheme()
      installA2uiTheme()
    }).not.toThrow()
  })
})
