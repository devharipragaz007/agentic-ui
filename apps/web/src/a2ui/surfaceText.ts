import { isRecord, type A2uiOperation } from './A2UIMessageRouter'

export type AnnouncedMessage = {
  surfaceId?: string | undefined
  operations?: readonly A2uiOperation[] | undefined
}

function componentsOf(operation: A2uiOperation): Record<string, unknown>[] {
  const update = operation.updateComponents
  if (!isRecord(update)) {
    return []
  }
  const components = update.components
  if (!Array.isArray(components)) {
    return []
  }
  const records: Record<string, unknown>[] = []
  for (const component of components) {
    if (isRecord(component)) {
      records.push(component)
    }
  }
  return records
}

export function surfaceHasTextField(operations: readonly A2uiOperation[]): boolean {
  for (const operation of operations) {
    for (const component of componentsOf(operation)) {
      if (component.component === 'TextField') {
        return true
      }
    }
  }
  return false
}

export function surfaceAnnouncement(operations: readonly A2uiOperation[]): string {
  for (const operation of operations) {
    for (const component of componentsOf(operation)) {
      if (component.component !== 'Text' || typeof component.text !== 'string') {
        continue
      }
      if (component.text.length === 0) {
        continue
      }
      return `New interface: ${component.text}`
    }
  }
  return 'New interface'
}

export function isSurfaceMessage(
  message: AnnouncedMessage,
): message is AnnouncedMessage & { surfaceId: string; operations: readonly A2uiOperation[] } {
  return message.surfaceId !== undefined && message.operations !== undefined
}

export function nextSurfaceAnnouncement(
  announced: ReadonlySet<string>,
  messages: readonly AnnouncedMessage[],
): { announced: Set<string>; text: string | null } {
  const surfaces = messages.filter(
    (message): message is AnnouncedMessage & { surfaceId: string } =>
      message.surfaceId !== undefined,
  )
  if (surfaces.length === 0) {
    if (announced.size === 0) {
      return { announced: new Set<string>(), text: null }
    }
    return { announced: new Set<string>(), text: '' }
  }
  const fresh = surfaces.filter((message) => !announced.has(message.surfaceId))
  const next = new Set(surfaces.map((message) => message.surfaceId))
  if (fresh.length === 0) {
    return { announced: next, text: null }
  }
  return {
    announced: next,
    text: fresh.map((message) => surfaceAnnouncement(message.operations ?? [])).join(' '),
  }
}
