import { isRecord } from './A2UIMessageRouter'

function readId(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) {
    return null
  }
  return value
}

function componentIdOf(element: Element): string | null {
  const context: unknown = Reflect.get(element, 'context')
  if (isRecord(context) && isRecord(context.componentModel)) {
    const fromContext = readId(context.componentModel.id)
    if (fromContext !== null) {
      return fromContext
    }
  }
  const node: unknown = Reflect.get(element, 'node')
  if (!isRecord(node)) {
    return null
  }
  return readId(node.componentId)
}

function buttonInside(element: Element): HTMLButtonElement | null {
  for (const child of element.children) {
    if (child instanceof HTMLButtonElement) {
      return child
    }
  }
  const root = element.shadowRoot
  if (root === null) {
    return null
  }
  const button = root.querySelector('button')
  if (!(button instanceof HTMLButtonElement)) {
    return null
  }
  return button
}

function actionButtons(root: ParentNode): { componentId: string; button: HTMLButtonElement }[] {
  const found: { componentId: string; button: HTMLButtonElement }[] = []
  const visit = (node: ParentNode) => {
    for (const element of node.querySelectorAll('*')) {
      const componentId = componentIdOf(element)
      const button = buttonInside(element)
      if (componentId !== null && button !== null) {
        found.push({ componentId, button })
      }
      if (element.shadowRoot !== null) {
        visit(element.shadowRoot)
      }
    }
  }
  visit(root)
  return found
}

/** Disables the control that triggered the in-flight action and re-enables every other one. */
export function syncBusyControl(host: ParentNode | null, busyComponentId: string | null): void {
  if (host === null) {
    return
  }
  for (const entry of actionButtons(host)) {
    entry.button.disabled = entry.componentId === busyComponentId
  }
}
