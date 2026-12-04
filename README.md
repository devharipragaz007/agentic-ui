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

The web app stores agent connections in the browser. Add a name, a URL, and a type (**Direct** or **Bridge**), then press **Test connection**. A successful check runs a minimal AG-UI request and shows **Connected**. An unreachable host, a 401, or a response that is not AG-UI shows a short explanation.

Headers on a connection are for development tokens only. Real API keys belong in the bridge.

Set `VITE_DEFAULT_AGENT_URL` to seed one direct connection the first time the app loads. See `.env.example`.

See `CLAUDE.md` for the coding-agent working agreement.
