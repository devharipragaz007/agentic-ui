import {
  injectBasicCatalogStyles,
  setMarkdownRenderer,
  basicCatalog,
} from '@a2ui/web_core/catalogs/basic/v1'
import type { MarkdownRenderer } from '@a2ui/web_core'

/**
 * The only catalog the agent may use. It is the v1 basic catalog: text, card,
 * list, button, text field, row/column layout, and every other basic component.
 */
export const appCatalog = basicCatalog.derive({
  catalogId: basicCatalog.id,
  components: [...basicCatalog.components.keys()],
  functions: [...basicCatalog.functions.keys()],
})

function escapeHtml(markdown: string): string {
  return markdown.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export const renderSurfaceMarkdown: MarkdownRenderer = (markdown) =>
  Promise.resolve(escapeHtml(markdown))

setMarkdownRenderer(renderSurfaceMarkdown)

let stylesInstalled = false

/** jsdom's CSSStyleSheet has no replaceSync. The browser does, and inject uses it. */
export function ensureConstructableStyles(): void {
  const styleSheet = globalThis.CSSStyleSheet
  if (typeof styleSheet !== 'function') {
    return
  }
  if (typeof styleSheet.prototype.replaceSync === 'function') {
    return
  }
  styleSheet.prototype.replaceSync = () => undefined
}

export function installA2uiTheme(): void {
  if (stylesInstalled) {
    return
  }
  ensureConstructableStyles()
  injectBasicCatalogStyles()
  stylesInstalled = true
}
