import type { Connection } from '@agentic-ui/shared'
import { useEffect, useRef, useState } from 'react'

import { ActionConfirm } from '../a2ui/ActionConfirm'
import { ActionNotice } from '../a2ui/ActionNotice'
import { A2UISurfaceBlock } from '../a2ui/A2UISurfaceBlock'
import { isSurfaceMessage, nextSurfaceAnnouncement } from '../a2ui/surfaceText'
import { useSurfaceAction } from '../a2ui/useSurfaceAction'
import { PromptInput } from './PromptInput'
import {
  AGENT_CONNECTION_LOST,
  useAgentRun,
  type AgentRunStatus,
  type RetrySleep,
} from './useAgentRun'

type ConversationScreenProps = {
  connection: Connection | null
  sleep?: RetrySleep | undefined
}

function statusText(status: AgentRunStatus, working: boolean): string {
  if (status === 'error') {
    return 'Error'
  }
  if (working) {
    return 'Working…'
  }
  if (status === 'running') {
    return 'Running'
  }
  return 'Idle'
}

export function ConversationScreen({ connection, sleep }: ConversationScreenProps) {
  const run = useAgentRun(connection, sleep === undefined ? undefined : { sleep })
  const action = useSurfaceAction({
    messages: run.messages,
    status: run.status,
    sendAction: run.sendAction,
  })
  const announcedRef = useRef(new Set<string>())
  const [surfaceLive, setSurfaceLive] = useState('')
  useEffect(() => {
    const result = nextSurfaceAnnouncement(announcedRef.current, run.messages)
    announcedRef.current = result.announced
    if (result.text !== null) {
      setSurfaceLive(result.text)
    }
  }, [run.messages])
  if (connection === null) {
    return (
      <section className="conversation" aria-label="Conversation">
        <h2>Conversation</h2>
        <p>Select a connection to start.</p>
      </section>
    )
  }

  return (
    <section className="conversation" aria-label="Conversation" data-status={run.status}>
      <div className="conversation-heading">
        <h2>Conversation</h2>
        <button
          type="button"
          onClick={() => {
            run.newConversation()
          }}
        >
          New conversation
        </button>
      </div>
      <p role="status">{statusText(run.status, run.working)}</p>
      {run.errorMessage !== null ? <p role="alert">{run.errorMessage}</p> : null}
      <ActionNotice notice={action.notice} />
      {action.pending !== null ? (
        <ActionConfirm
          transcript={action.pending.transcript}
          onConfirm={() => {
            action.confirm()
          }}
          onCancel={() => {
            action.cancel()
          }}
        />
      ) : null}
      {run.errorMessage === AGENT_CONNECTION_LOST ? (
        <button
          type="button"
          onClick={() => {
            run.retry()
          }}
        >
          Retry
        </button>
      ) : null}
      <ol aria-label="Messages">
        {run.messages.map((message) => (
          <li
            key={message.id}
            data-role={message.role}
            data-stopped={message.stopped ? 'true' : 'false'}
            data-surface={message.surfaceId}
          >
            <span>{message.role === 'user' ? 'You' : 'Agent'}</span>
            {isSurfaceMessage(message) ? (
              <A2UISurfaceBlock
                surfaceId={message.surfaceId}
                operations={message.operations}
                busyComponentId={action.busyComponentId}
                onAction={action.onAction}
              />
            ) : (
              <p>{message.content}</p>
            )}
            {message.stopped ? <span>Stopped</span> : null}
          </li>
        ))}
      </ol>
      <div aria-live="polite" className="sr-only">
        {surfaceLive}
      </div>
      {run.status === 'running' ? (
        <button
          type="button"
          onClick={() => {
            run.stop()
          }}
        >
          Stop
        </button>
      ) : null}
      <PromptInput
        disabled={run.status === 'running'}
        onSubmit={(text) => {
          void run.send(text)
        }}
      />
    </section>
  )
}
