import { useEffect, useRef, useState } from 'react'

import {
  actionIsStale,
  createActionRequest,
  formatActionTranscript,
  revisionFor,
  STALE_SURFACE_MESSAGE,
  type ActionDecision,
  type ActionRequest,
  type RevisionMessage,
  type SurfaceActionInput,
} from './actionPayload'
import { isConsequentialAction } from './catalog'

export type PendingAction = {
  request: ActionRequest
  revision: string
  surfaceId: string
  transcript: string
}

type UseSurfaceActionOptions = {
  messages: readonly RevisionMessage[]
  status: 'idle' | 'running' | 'error'
  sendAction: (request: ActionRequest, transcript: string) => Promise<void>
}

export function useSurfaceAction({ messages, status, sendAction }: UseSurfaceActionOptions) {
  const busyRef = useRef<string | null>(null)
  const pendingRef = useRef<PendingAction | null>(null)
  const messagesRef = useRef(messages)
  const statusRef = useRef(status)
  const sendRef = useRef(sendAction)
  messagesRef.current = messages
  statusRef.current = status
  sendRef.current = sendAction
  const [busyComponentId, setBusyComponentId] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  function release() {
    busyRef.current = null
    setBusyComponentId(null)
  }

  function clearPending() {
    pendingRef.current = null
    setPending(null)
    release()
  }

  useEffect(() => {
    if (messages.length > 0) {
      return
    }
    pendingRef.current = null
    setPending(null)
    busyRef.current = null
    setBusyComponentId(null)
    setNotice(null)
  }, [messages.length])

  function dispatch(request: ActionRequest, transcript: string) {
    const finish = () => {
      release()
    }
    void sendRef.current(request, transcript).then(finish, finish)
  }

  function onAction(action: SurfaceActionInput): ActionDecision {
    if (busyRef.current !== null || statusRef.current === 'running') {
      return 'ignored'
    }
    const current = revisionFor(messagesRef.current, action.payload.surfaceId)
    if (actionIsStale(action.revision, current)) {
      setNotice(STALE_SURFACE_MESSAGE)
      return 'stale'
    }
    setNotice(null)
    const request = createActionRequest(action.payload)
    const transcript = formatActionTranscript(
      action.payload.name,
      action.payload.surfaceId,
      action.payload.userMessage,
    )
    busyRef.current = action.payload.sourceComponentId
    setBusyComponentId(action.payload.sourceComponentId)
    if (isConsequentialAction(action.payload.name)) {
      const next = {
        request,
        revision: action.revision,
        surfaceId: action.payload.surfaceId,
        transcript,
      }
      pendingRef.current = next
      setPending(next)
      return 'confirm'
    }
    dispatch(request, transcript)
    return 'sent'
  }

  function confirm() {
    const currentPending = pendingRef.current
    if (currentPending === null) {
      return
    }
    pendingRef.current = null
    setPending(null)
    const current = revisionFor(messagesRef.current, currentPending.surfaceId)
    if (actionIsStale(currentPending.revision, current)) {
      release()
      setNotice(STALE_SURFACE_MESSAGE)
      return
    }
    dispatch(currentPending.request, currentPending.transcript)
  }

  function cancel() {
    if (pendingRef.current === null) {
      return
    }
    clearPending()
  }

  return {
    notice,
    pending,
    busyComponentId,
    onAction,
    confirm,
    cancel,
  }
}
