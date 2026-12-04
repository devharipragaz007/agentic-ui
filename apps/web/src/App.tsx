import { VERSION, type Connection } from '@agentic-ui/shared'
import { useState } from 'react'

import { ConnectionsScreen } from './connections/ConnectionsScreen'
import { ConversationScreen } from './conversation/ConversationScreen'
import './index.css'

export default function App() {
  const [active, setActive] = useState<Connection | null>(null)
  return (
    <main>
      <h1>Agentic UI</h1>
      <p data-version={VERSION} className="sr-only">
        v{VERSION}
      </p>
      <ConnectionsScreen
        defaultAgentUrl={import.meta.env.VITE_DEFAULT_AGENT_URL}
        onActiveChange={setActive}
      />
      <ConversationScreen connection={active} />
    </main>
  )
}
