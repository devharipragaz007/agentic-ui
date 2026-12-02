import { VERSION } from '@agentic-ui/shared'

export default function App() {
  return (
    <main>
      <h1>Agentic UI</h1>
      <p data-version={VERSION} className="sr-only">
        v{VERSION}
      </p>
    </main>
  )
}
