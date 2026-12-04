import type { Connection } from '@agentic-ui/shared'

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
          >
            <span>{message.role === 'user' ? 'You' : 'Agent'}</span>
            <p>{message.content}</p>
            {message.stopped ? <span>Stopped</span> : null}
          </li>
        ))}
      </ol>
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
