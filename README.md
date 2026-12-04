# Agentic UI

[![CI](https://github.com/devharipragaz007/agentic-ui/actions/workflows/ci.yml/badge.svg)](https://github.com/devharipragaz007/agentic-ui/actions/workflows/ci.yml)

React app (**AG-UI** + **A2UI**) that connects to agent orchestrators and renders agent output as interactive UI.

## Requirements

- Node **22+** (see `.nvmrc`)
- pnpm **9+**

## Setup

```bash
pnpm install
```

Copy `.env.example` to `.env` and adjust if needed.

## Scripts

| Command          | Description                              |
| ---------------- | ---------------------------------------- |
| `pnpm dev`       | Web on `:5173`, bridge health on `:8787` |
| `pnpm build`     | Build all workspace packages             |
| `pnpm test`      | Vitest with 100% coverage thresholds     |
| `pnpm lint`      | ESLint (strict type-checked)             |
| `pnpm typecheck` | TypeScript `--noEmit` per package        |

## Layout

```
apps/web/        # Vite + React
apps/bridge/     # Fastify bridge (holds agent secrets server-side)
packages/shared/ # Shared types, connection schema, constants
examples/        # Example agents (later tickets)
e2e/             # Playwright (AUI-15)
docs/            # ADRs and guides
```

## Connections

The web app stores agent connections in the browser. Add a name, a URL, a type (**Direct** or **Bridge**), and a request method (**POST** by default). **Test connection** calls that method with a minimal AG-UI run and shows **Connected** when the reply is an event stream. An unreachable host, a 401, or a response that is not AG-UI shows a short explanation.

With a connection selected, type a prompt and press Enter. The agent's reply streams into the conversation. When the agent sends an A2UI surface (`ACTIVITY_SNAPSHOT` with activity type `a2ui-surface`), it appears in that conversation as a card, list, or form. A later snapshot for the same surface id replaces that block. A button or a form in that surface sends one action back to the agent on the same thread, and the conversation shows a short line such as "Submitted: Request form". Submit, approve, delete, and pay ask for confirmation before anything is sent. If that surface changed after it was shown, the action is blocked and the screen says to review it. A dropped action is retried with the same idempotency key. Shift+Enter adds a line. **Stop** aborts the run, and **New conversation** starts a fresh thread on the same connection. A dropped connection is retried, then offered as **Connection lost — Retry**.

Headers on a connection are for development tokens only. Real API keys belong in the bridge.

Set `VITE_DEFAULT_AGENT_URL` to seed one direct connection the first time the app loads. See `.env.example`.

See `CLAUDE.md` for the coding-agent working agreement.
