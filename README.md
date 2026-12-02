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
packages/shared/ # Shared types and constants
examples/        # Example agents (later tickets)
e2e/             # Playwright (AUI-15)
docs/            # ADRs and guides
```

See `CLAUDE.md` for the coding-agent working agreement.
