import type { ActionPayload } from '@a2ui/web_core'

/** The action object ADR-001 sends as `forwardedProps.a2uiAction.userAction`. */
export type A2uiUserAction = {
  name: string
  surfaceId: string
  sourceComponentId: string
  timestamp: string
  context: Record<string, unknown>
  userMessage?: string
}

export type ActionRequest = {
  idempotencyKey: string
  userAction: A2uiUserAction
}

export type ActionForwardedProps = {
  a2uiAction: {
    idempotencyKey: string
    userAction: A2uiUserAction
  }
}

export type SurfaceActionInput = {
  payload: ActionPayload
  revision: string
}

export type ActionDecision = 'sent' | 'confirm' | 'stale' | 'ignored'

export type RevisionMessage = {
  surfaceId?: string | undefined
  operations?: readonly unknown[] | undefined
}

export const STALE_SURFACE_MESSAGE = 'This screen was updated — please review.'

const PAST_TENSE: Record<string, string> = {
  submit: 'Submitted',
  approve: 'Approved',
  delete: 'Deleted',
  pay: 'Paid',
  send: 'Sent',
  confirm: 'Confirmed',
  cancel: 'Cancelled',
  refresh: 'Refreshed',
}

export function surfaceRevision(operations: readonly unknown[]): string {
  return JSON.stringify(operations)
}

export function revisionFor(
  messages: readonly RevisionMessage[],
  surfaceId: string,
): string | null {
  let found: readonly unknown[] | null = null
  for (const message of messages) {
    if (message.surfaceId !== surfaceId || message.operations === undefined) {
      continue
    }
    found = message.operations
  }
  if (found === null) {
    return null
  }
  return surfaceRevision(found)
}

export function actionIsStale(shownRevision: string, currentRevision: string | null): boolean {
  return currentRevision === null || shownRevision !== currentRevision
}

export function buildUserAction(source: ActionPayload): A2uiUserAction {
  const action: A2uiUserAction = {
    name: source.name,
    surfaceId: source.surfaceId,
    sourceComponentId: source.sourceComponentId,
    timestamp: source.timestamp,
    context: { ...source.context },
  }
  const userMessage = source.userMessage
  if (userMessage !== undefined && userMessage.trim().length > 0) {
    action.userMessage = userMessage.trim()
  }
  return action
}

export function createActionRequest(
  source: ActionPayload,
  idempotencyKey: string = crypto.randomUUID(),
): ActionRequest {
  return {
    idempotencyKey,
    userAction: buildUserAction(source),
  }
}

/** The key sits beside `userAction` so a retry can repeat it without changing the action. */
export function actionForwardedProps(request: ActionRequest): ActionForwardedProps {
  return {
    a2uiAction: {
      idempotencyKey: request.idempotencyKey,
      userAction: request.userAction,
    },
  }
}

function leadingToken(name: string): string {
  const token = name.split(/[^A-Za-z0-9]+/).find((part) => part.length > 0)
  return token === undefined ? 'action' : token.toLowerCase()
}

function humanizeSurface(surfaceId: string): string {
  const words = surfaceId.split(/[^A-Za-z0-9]+/).filter((word) => word.length > 0)
  if (words.length === 0) {
    return 'screen'
  }
  return words
    .map((word, index) => {
      const lower = word.toLowerCase()
      if (index === 0) {
        return `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`
      }
      return lower
    })
    .join(' ')
}

function pastTense(name: string): string {
  const token = leadingToken(name)
  return PAST_TENSE[token] ?? `${token.charAt(0).toUpperCase()}${token.slice(1)}`
}

export function formatActionTranscript(
  name: string,
  surfaceId: string,
  userMessage?: string,
): string {
  if (userMessage !== undefined && userMessage.trim().length > 0) {
    return userMessage.trim()
  }
  return `${pastTense(name)}: ${humanizeSurface(surfaceId)}`
}
