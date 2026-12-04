const FIELD_SELECTOR = 'input, textarea, select'

export function findFirstField(root: ParentNode): HTMLElement | null {
  const light = root.querySelector(FIELD_SELECTOR)
  if (light instanceof HTMLElement) {
    return light
  }
  for (const element of root.querySelectorAll('*')) {
    if (element.shadowRoot === null) {
      continue
    }
    const nested = findFirstField(element.shadowRoot)
    if (nested !== null) {
      return nested
    }
  }
  return null
}

async function updatesOf(root: ParentNode): Promise<void> {
  const pending: Promise<unknown>[] = []
  for (const element of root.querySelectorAll('*')) {
    if (!('updateComplete' in element)) {
      continue
    }
    const update: unknown = Reflect.get(element, 'updateComplete')
    if (update instanceof Promise) {
      pending.push(update)
    }
  }
  await Promise.all(pending)
}

export async function focusWhenReady(root: ParentNode): Promise<void> {
  await updatesOf(root)
  // Nested catalog elements are created by the first update.
  await updatesOf(root)
  findFirstField(root)?.focus()
}

export function focusForm(root: ParentNode | null, isForm: boolean): void {
  if (!isForm || root === null) {
    return
  }
  window.setTimeout(() => {
    void focusWhenReady(root)
  }, 0)
}
