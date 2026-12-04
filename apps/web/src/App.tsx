import { VERSION } from '@agentic-ui/shared'

import { ConnectionsScreen } from './connections/ConnectionsScreen'
import './index.css'

export default function App() {
  return (
    <main>
      <h1>Agentic UI</h1>
      <p data-version={VERSION} className="sr-only">
        v{VERSION}
      </p>
      <ConnectionsScreen defaultAgentUrl={import.meta.env.VITE_DEFAULT_AGENT_URL} />
    </main>
  )
}
