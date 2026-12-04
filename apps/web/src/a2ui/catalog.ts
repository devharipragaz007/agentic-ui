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

/**
 * Action-name tokens that change something the user cannot easily undo.
 * A click on one of these asks for confirmation and sends nothing until then.
 */
export const CONSEQUENTIAL_ACTIONS = ['submit', 'approve', 'delete', 'pay'] as const

const consequentialTokens: ReadonlySet<string> = new Set(CONSEQUENTIAL_ACTIONS)

export function isConsequentialAction(name: string): boolean {
  const tokens = name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0)
  return tokens.some((token) => consequentialTokens.has(token))
}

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
