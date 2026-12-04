import {
  ConnectionSchema,
  type Connection,
  type ConnectionMethod,
  type ConnectionType,
} from '@agentic-ui/shared'
import type { z } from 'zod'

export type ConnectionDraft = {
  name: string
  type: ConnectionType
  url: string
  method: ConnectionMethod
  agentId: string
  headers: { key: string; value: string }[]
}

export type ConnectionFieldErrors = {
  name?: string
  url?: string
  method?: string
  headers?: string
}

export function connectionFromDraft(
  id: string,
  draft: ConnectionDraft,
): { ok: true; connection: Connection } | { ok: false; errors: ConnectionFieldErrors } {
  const agentId = draft.agentId.trim()
  const candidate = {
    id,
    name: draft.name,
    type: draft.type,
    url: draft.url,
    method: draft.method,
    ...(agentId.length > 0 ? { agentId } : {}),
    ...(draft.headers.length > 0 ? { headers: draft.headers } : {}),
  }
  const parsed = ConnectionSchema.safeParse(candidate)
  if (!parsed.success) {
    return { ok: false, errors: toFieldErrors(parsed.error) }
  }
  return { ok: true, connection: parsed.data }
}

function toFieldErrors(error: z.ZodError): ConnectionFieldErrors {
  const errors: ConnectionFieldErrors = {}
  for (const issue of error.issues) {
    const key = issue.path[0]
    if (key === 'name') {
      errors.name = issue.message
    } else if (key === 'url') {
      errors.url = issue.message
    } else if (key === 'method') {
      errors.method = issue.message
    } else if (key === 'headers') {
      errors.headers = issue.message
    }
  }
  return errors
}
