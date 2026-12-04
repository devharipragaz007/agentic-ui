export type A2uiOperation = Record<string, unknown>

export type RoutedSurface = {
  surfaceId: string
  operations: A2uiOperation[]
}

const SURFACE_KEYS = [
  'createSurface',
  'updateComponents',
  'updateDataModel',
  'deleteSurface',
] as const

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function surfaceIdFrom(value: unknown): string | null {
  if (!isRecord(value)) {
    return null
  }
  const surfaceId = value.surfaceId
  if (typeof surfaceId !== 'string' || surfaceId.length === 0) {
    return null
  }
  return surfaceId
}

function operationSurfaceId(operation: A2uiOperation): string | null {
  for (const key of SURFACE_KEYS) {
    if (key in operation) {
      const surfaceId = surfaceIdFrom(operation[key])
      if (surfaceId !== null) {
        return surfaceId
      }
    }
  }
  return null
}

function isDelete(operation: A2uiOperation): boolean {
  return 'deleteSurface' in operation
}

export function readA2uiOperations(event: unknown): A2uiOperation[] | null {
  if (!isRecord(event)) {
    return null
  }
  if (event.type !== 'ACTIVITY_SNAPSHOT') {
    return null
  }
  if (event.activityType !== 'a2ui-surface') {
    return null
  }
  if (!isRecord(event.content)) {
    return null
  }
  const raw = event.content.a2ui_operations
  if (!Array.isArray(raw)) {
    return null
  }
  const operations: A2uiOperation[] = []
  for (const entry of raw) {
    if (isRecord(entry)) {
      operations.push(entry)
    }
  }
  return operations
}

/**
 * Groups `ACTIVITY_SNAPSHOT` events whose activity type is `a2ui-surface`
 * by the `surfaceId` inside each operation. A later snapshot for the same id
 * replaces that surface. Other ids stay where they first appeared.
 */
export class A2UIMessageRouter {
  private items: RoutedSurface[] = []

  ingest(event: unknown): RoutedSurface[] | null {
    const operations = readA2uiOperations(event)
    if (operations === null) {
      return null
    }
    const mentioned = new Map<string, A2uiOperation[]>()
    const deleted = new Set<string>()
    for (const operation of operations) {
      const surfaceId = operationSurfaceId(operation)
      if (surfaceId === null) {
        continue
      }
      if (isDelete(operation)) {
        deleted.add(surfaceId)
        mentioned.delete(surfaceId)
        continue
      }
      deleted.delete(surfaceId)
      const batch = mentioned.get(surfaceId)
      if (batch === undefined) {
        mentioned.set(surfaceId, [operation])
      } else {
        batch.push(operation)
      }
    }
    if (deleted.size > 0) {
      this.items = this.items.filter((item) => !deleted.has(item.surfaceId))
    }
    for (const [surfaceId, batch] of mentioned) {
      const index = this.items.findIndex((item) => item.surfaceId === surfaceId)
      if (index === -1) {
        this.items.push({ surfaceId, operations: batch })
      } else {
        this.items[index] = { surfaceId, operations: batch }
      }
    }
    return this.surfaces()
  }

  surfaces(): RoutedSurface[] {
    return this.items.map((item) => ({
      surfaceId: item.surfaceId,
      operations: [...item.operations],
    }))
  }

  reset(): void {
    this.items = []
  }
}
