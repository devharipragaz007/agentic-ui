# Agentic UI App — AG-UI + A2UI Build Plan

Dec 2, 2026 · @Hari

## Project summary

**Agentic UI is a React application, built on AG-UI and A2UI, that connects to an existing agent orchestrator (LangChain/LangGraph or any other) and turns the agent's results into visual components that end users interact with.** It is built dynamically, agentically and deterministically: the agent decides what to show, and the app guarantees how it's shown.

### Goals (from your requirements)

| #   | Goal                                                | What it means in practice                                                                                                                                                              |
| --- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Connect to any existing orchestrator                | LangChain/LangGraph first, then CrewAI, Mastra or any HTTP agent, with no rewrite of the agent                                                                                         |
| G2  | Build visual components dynamically and agentically | The agent chooses the components (cards, lists, forms, buttons) at runtime, as A2UI                                                                                                    |
| G3  | Build them deterministically                        | Only components from a fixed catalog render; invalid output never breaks the screen; the same data always looks the same                                                               |
| G4  | End users only interact with the UI                 | No JSON, traces or technical errors in end-user mode. Users get details by prompting further                                                                                           |
| G5  | Developers can connect and see results visually     | A developer adds an orchestrator connection and immediately sees its results rendered, with an optional developer panel                                                                |
| G6  | Embeddable in any existing application              | Other apps can host it with a small embed snippet, regardless of their framework                                                                                                       |
| G7  | Publishable                                         | Deployable as a container and static site, versioned, with a README                                                                                                                    |
| G8  | Reusable across agents                              | One app serves many agents. A supplier agent is one example use, not the target                                                                                                        |
| G9  | Built by a coding agent, safely                     | Jira-style tickets; every ticket verifies the previous one, then commits, pushes, opens a PR, and keeps 100% test coverage                                                             |
| G10 | Drill-down detail views                             | Click a PO number in a list to open the PO in an enlarged view, then a product, then its supplier, at any depth, with breadcrumb and Back. Each level is fetched from the orchestrator |
| G11 | Human-in-the-loop                                   | The agent can pause for an approval, an input or a choice; the user answers in the UI (in chat or inside a detail view) and the agent continues                                        |

### Outcomes when the project is done

- You run the app, add your LangGraph agent's URL, ask a question, and the answer appears as interactive A2UI components.
- Clicking a button or submitting a form in that UI goes back to the agent and continues the task.
- If the agent returns plain data instead of A2UI, it still appears as a sensible card, list or table.
- Another web app embeds it with one snippet, and its users see only the UI.
- Adding a second agent is a configuration change, not new code.
- The repo has CI, 100% coverage, end-to-end tests and a tagged release you can deploy.

## Scope and decisions

**In scope:** the React app, AG-UI connection, A2UI rendering, user actions back to the agent, drill-down detail views, human-in-the-loop, deterministic guardrails and fallback, a bridge for LangGraph and plain HTTP agents, end-user and developer modes, embedding by snippet, an example agent, end-to-end tests, Docker deployment.

**Out of scope for v1:** an npm library or SDK, user accounts and login inside this app, chat history saved on a server, an LLM choosing UI for raw data, mobile apps.

### Decisions

| Decision             | Choice                                                                                 | Why                                                                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| App framework        | Vite + React + TypeScript (strict)                                                     | What you asked for; fast to build and test                                                                                                   |
| Agent transport      | AG-UI, using `HttpAgent` from `@ag-ui/client`                                          | Open protocol already supported by LangGraph, CrewAI, Mastra and others ([AG-UI docs](https://docs.ag-ui.com/sdk/js/client/http-agent))      |
| UI description       | A2UI, rendered by `@a2ui/react` + `@a2ui/web_core`                                     | Official React renderer; agents can only use components from a client-side catalog ([A2UI repo](https://github.com/google/A2UI))             |
| LangGraph connection | `@ag-ui/langgraph` in the bridge                                                       | Official adapter that wraps a running graph as an AG-UI agent ([LangChain docs](https://docs.langchain.com/oss/javascript/deepagents/ag-ui)) |
| Agents without A2UI  | A2UI's AG-UI middleware first, our own rule-based fallback second                      | Middleware lets AG-UI agents produce A2UI with no agent changes; rules guarantee something sensible renders                                  |
| Embedding            | An iframe snippet pointing at the deployed app, with `postMessage` for token and theme | Works in any host framework, isolates CSS fully, and isn't an npm install                                                                    |
| Backend              | One small Node bridge (Fastify)                                                        | Holds agent URLs and keys so they never reach the browser                                                                                    |
| Tests                | Vitest (unit and integration) + Playwright (end to end), 100% coverage gate            | Your requirement                                                                                                                             |

### Open questions (answer before the ticket listed)

- **Before AUI-3:** how A2UI messages travel inside AG-UI events, and which A2UI version the React renderer supports today. A2UI 1.0 came out on Nov 11, 2026, and some renderers were still on 0.9.x. AUI-3 is a short spike to settle this from the official docs and samples, so later tickets aren't built on a guess.
- **Before AUI-11:** the URL and graph name of your LangGraph agent, and whether it runs on LangGraph Server or as a plain Python app.
- **Before AUI-14:** which app will embed this first, and how it gives users their identity (a token you can pass in).

## How it works

&#91;embedded content: architecture · React app, bridge, agents\]

You type a prompt. The AG-UI client sends it to your agent, either directly if it already speaks AG-UI, or through the bridge for LangGraph and plain HTTP agents. The agent's reply comes back as AG-UI events, and any A2UI inside them is drawn by the A2UI renderer. Plain data with no A2UI goes through the fallback rules (AUI-9), so it still shows as UI. Your clicks and form submits go back to the agent the same way.

## Working agreement for the coding agent

The coding agent works one ticket per session and opens one PR per ticket. You review, merge, and start the next session. Paste this section plus the ticket into each session. AUI-1 also copies it into `CLAUDE.md`, so it's always in the repo.

### Repo layout

```
agentic-ui/
  apps/web/        # React app (Vite + TS)
  apps/bridge/     # Node bridge (Fastify + TS)
  packages/shared/ # shared types, Zod schemas, config schema
  examples/        # example LangGraph agent, sample host page
  e2e/             # Playwright tests
  docs/            # ADRs, embed guide
```

### Every ticket, in order

1. **Verify the previous ticket.** Pull `main` and run `pnpm i && pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Re-check the previous ticket's acceptance criteria by hand. If anything fails, fix it on a `fix/<ticket>` branch and PR first, then report what was fixed.
2. **Read before coding.** Read the ticket, the files it names, and the current official docs for any library it uses. Post a 5-line plan. Wait for approval only if the plan departs from the ticket.
3. **Branch:** `feat/AUI-<n>-<short-slug>` (or `fix/`, `chore/`, `test/`, `docs/`).
4. **Test first:** turn each acceptance criterion into at least one failing test, then write the code.
5. **Commit:** small Conventional Commits that each pass tests, for example `feat(web): render A2UI surfaces (AUI-6)`.
6. **Run every check locally:** lint, typecheck, tests with 100% coverage, build.
7. **Push and open the PR:** `git push -u origin <branch>`, then `gh pr create` using the PR template.
8. **Stop.** Report the PR link and anything not done. Don't merge, and don't start the next ticket.

### Definition of Done (every ticket)

- All acceptance criteria pass, each mapped to a test or screenshot in the PR.
- CI is green: lint, typecheck, unit and integration tests, build, and E2E from AUI-15.
- Coverage is **100% lines, branches, functions and statements** for every package touched. Exclusions are allowed only for generated or type-only files, listed in the config with a reason.
- No `any`, `@ts-ignore`, `.skip`, `.only` or `console.log`.
- No secrets in code. Config comes from `.env`, with `.env.example` updated.
- The README or docs are updated if behavior or config changed.

### PR template

```markdown
## AUI-<n>: <title>

**What changed:**
**Acceptance criteria:**

- [ ] AC1 — evidence (test name / screenshot)
      **Verification of previous ticket:** pass / fixed in #<PR>
      **Screenshots:**
      **Risks / follow-ups:**
```

### Prompt to start a session

```markdown
You are implementing ticket AUI-<n> in the agentic-ui repo.
Follow the working agreement below exactly, starting with step 1 (verify AUI-<n-1>).
If anything is unclear, or you need a key, URL or new dependency not named
in the ticket, stop and ask. If a check still fails after 3 real attempts,
stop and report; never weaken a test.

<paste working agreement>
<paste ticket AUI-<n>>
```

## Known pitfalls and where they're handled

These are the pitfalls we discussed earlier, applied to this architecture. Each one is covered by an acceptance criterion in the ticket listed.

| Pitfall                                                     | How it's handled                                                                              | Ticket        |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------- |
| Building on a wrong guess about the A2UI-over-AG-UI format  | Spike against the official docs and samples, with recorded fixtures                           | AUI-3         |
| Connection drops mid-run, events duplicated or out of order | Reconnect with backoff, de-duplicate by event ID, clear error and retry for the user          | AUI-5         |
| Long runs or proxies cutting the stream                     | Heartbeats from the bridge, no short-timeout hosting, run timeout with friendly message       | AUI-10        |
| Agent sends invalid or unknown UI                           | Validate against the catalog; render a safe fallback for bad nodes, keep the rest             | AUI-8         |
| XSS through agent text or links                             | No raw HTML; sanitize markdown; allow only `https:` and `mailto:` links                       | AUI-8         |
| Same data rendering differently each time                   | Pinned mappings and fixed data-shape rules, no LLM in the fallback                            | AUI-9         |
| Double submits, stale clicks, unconfirmed actions           | Disable after click, idempotency key, reject actions on an outdated surface, explicit confirm | AUI-7         |
| Agent keys or URLs exposed in the browser                   | Keys live only in the bridge's `.env`; the browser sees bridge URLs only                      | AUI-10        |
| Prompt injection through data the agent reads               | The catalog limits what can render; consequential actions always need user confirmation       | AUI-7, AUI-8  |
| End users seeing technical details                          | End-user mode hides events, JSON and stack traces; errors are rewritten as plain messages     | AUI-13        |
| Host app CSS or CSP breaking the embed                      | Iframe isolation; documented `frame-src` and `frame-ancestors` settings                       | AUI-14        |
| Token expiry in embedded use                                | Host passes a token by `postMessage`; one silent refresh, then a friendly sign-in message     | AUI-14        |
| Large results freezing the browser                          | Paginate lists and tables above 50 rows                                                       | AUI-9         |
| Inaccessible dynamic UI                                     | `aria-live` for new content, focus moved to new forms or confirms, axe checks in tests        | AUI-6, AUI-15 |
| Flaky tests from a live LLM                                 | Recorded fixtures and a scripted fake model in CI                                             | AUI-3, AUI-15 |

## Backlog overview

There are 18 tickets in 5 epics. Work them in the Order column; IDs are Jira keys, so AUI-17 and AUI-18 were added later but run earlier. Size is relative effort for one PR (S = up to a day, M = 1–2 days, L = 2–3 days).

| Order | ID     | Title                                            | Epic          | Depends on     | Size |
| ----- | ------ | ------------------------------------------------ | ------------- | -------------- | ---- |
| 1     | AUI-1  | Repo scaffold and CLAUDE.md                      | Setup         | —              | S    |
| 2     | AUI-2  | CI pipeline and quality gates                    | Setup         | AUI-1          | S    |
| 3     | AUI-3  | Spike: A2UI over AG-UI, fixtures and ADR         | Setup         | AUI-2          | S    |
| 4     | AUI-4  | Connection manager                               | Connect       | AUI-3          | M    |
| 5     | AUI-5  | Run an agent and stream the reply                | Connect       | AUI-4          | M    |
| 6     | AUI-6  | Render A2UI surfaces                             | Render        | AUI-5          | L    |
| 7     | AUI-7  | User actions back to the agent                   | Render        | AUI-6          | M    |
| 8     | AUI-8  | Deterministic guardrails                         | Render        | AUI-7          | M    |
| 9     | AUI-9  | Rule-based fallback for plain data               | Render        | AUI-8          | M    |
| 10    | AUI-17 | Drill-down detail views                          | Render        | AUI-9          | L    |
| 11    | AUI-10 | Bridge server                                    | Orchestrators | AUI-3          | M    |
| 12    | AUI-11 | LangGraph/LangChain adapter with A2UI middleware | Orchestrators | AUI-10         | M    |
| 13    | AUI-12 | Generic HTTP agent adapter                       | Orchestrators | AUI-11         | M    |
| 14    | AUI-18 | Human-in-the-loop (HITL)                         | Render        | AUI-17, AUI-11 | M    |
| 15    | AUI-13 | End-user mode and developer mode                 | Experience    | AUI-12, AUI-18 | M    |
| 16    | AUI-14 | Embed snippet and theming                        | Experience    | AUI-13         | M    |
| 17    | AUI-15 | Example agent and end-to-end tests               | Ship          | AUI-14         | M    |
| 18    | AUI-16 | Docker, deployment and v1.0 release              | Ship          | AUI-15         | S    |

AUI-10 to AUI-12 depend only on AUI-3, so they can run in parallel with AUI-4 to AUI-9 if you want two streams of work.

## Tickets

### AUI-1 — Repo scaffold and CLAUDE.md

**Type:** Task · **Epic:** Setup · **Priority:** Highest · **Size:** S · **Depends on:** none

**User story:** As the developer, I want a clean, typed monorepo with the rules written down, so every later ticket starts from the same foundation and the coding agent knows the rules.

**Goal:** a pnpm workspace with `apps/web`, `apps/bridge`, `packages/shared`, `examples/`, `e2e/` and `docs/`, where every package builds and has one passing test.

**Verify first:** Node 22 LTS, pnpm 9+ and `gh` are installed and signed in. The GitHub repo `agentic-ui` exists and is empty.

**Tasks**

1. `apps/web`: `pnpm create vite` with the React + TypeScript template. Replace the demo with an empty `App` that shows "Agentic UI".
2. `apps/bridge`: Fastify + TypeScript with `GET /healthz` returning `{ ok: true }`.
3. `packages/shared`: an empty `index.ts` exporting a `VERSION` constant, imported by both apps to prove workspace linking.
4. A shared `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
5. ESLint (flat config, `typescript-eslint` strict-type-checked, `eslint-plugin-react-hooks`), Prettier, Husky + lint-staged, commitlint with the conventional config.
6. Vitest in each package (jsdom + React Testing Library for `web`) with coverage thresholds at 100 for lines, branches, functions and statements.
7. Root scripts: `dev`, `lint`, `typecheck`, `test`, `build`.
8. `CLAUDE.md` containing the working agreement section of this doc, plus the commands. Add `.env.example`, `.nvmrc`, `.editorconfig`, `.gitignore`, and an MIT `LICENSE`.

**Out of scope:** CI (AUI-2), any AG-UI or A2UI package, UI libraries.

**Acceptance criteria**

1. Given a fresh clone, when I run `pnpm i && pnpm build`, then all packages build with zero errors.
2. When I run `pnpm dev`, then the web app shows "Agentic UI" at `localhost:5173`, and `GET localhost:8787/healthz` returns `{ ok: true }`.
3. When I delete a test, then `pnpm test` fails because coverage is below 100%.
4. When I commit with the message `update stuff`, then commitlint rejects it.

**Tests:** a render test for `App`, an `inject()` test for `/healthz`, and a test of `VERSION`.

**Git:** branch `chore/AUI-1-scaffold` · commit `chore: scaffold monorepo and tooling (AUI-1)` · PR title `AUI-1: Repo scaffold and CLAUDE.md`.

### AUI-2 — CI pipeline and quality gates

**Type:** Task · **Epic:** Setup · **Priority:** Highest · **Size:** S · **Depends on:** AUI-1

**User story:** As the developer, I want every PR checked automatically, so `main` is always working and coverage can't drop.

**Goal:** GitHub Actions runs every check on each PR, and `main` only changes through a green PR.

**Verify first:** AUI-1 acceptance criteria 1–4 pass locally.

**Tasks**

1. `.github/workflows/ci.yml`: on PR and push to `main`, with pnpm cache, runs lint → typecheck → test (coverage) → build. Upload coverage reports as an artifact.
2. Add `.github/pull_request_template.md` (from the working agreement).
3. Add Dependabot for npm and GitHub Actions (weekly).
4. Branch protection on `main`: PR required, CI required, linear history, no force-push.
5. Add a CI badge to the README.

**Out of scope:** E2E in CI (AUI-15), deployment (AUI-16).

**Acceptance criteria**

1. Given a PR that lowers coverage, then CI fails and the PR can't be merged.
2. Given a PR with a lint error, then CI fails at the lint step.
3. A direct push to `main` is rejected.
4. A cached CI run finishes in under 5 minutes.

**Tests:** prove each gate with a throwaway PR that breaks it, with screenshots in the PR description.

**Git:** branch `ci/AUI-2-pipeline` · commit `ci: add PR pipeline and branch protection (AUI-2)` · PR title `AUI-2: CI pipeline and quality gates`.

### AUI-3 — Spike: A2UI over AG-UI, fixtures and ADR

**Type:** Spike (time-box: 1 day) · **Epic:** Setup · **Priority:** Highest · **Size:** S · **Depends on:** AUI-2

**User story:** As the developer, I want the real message formats confirmed before building on them, so no ticket is built on a guess.

**Goal:** a written decision (ADR) and recorded fixtures for exactly how AG-UI events and A2UI messages look, and which package versions to use.

**Verify first:** CI is green on `main`, and branch protection is active.

**Tasks**

1. From the official A2UI repo and docs, confirm: the latest `@a2ui/react` and `@a2ui/web_core` versions, the A2UI protocol version they support, how to define a catalog, and how actions are emitted.
2. From the AG-UI docs, confirm: `HttpAgent` setup, the subscriber API, the event types used (text, tool calls, state, custom/activity), and how A2UI payloads are carried inside AG-UI events.
3. Confirm how A2UI's AG-UI middleware is installed and configured.
4. Run the official A2UI-over-AG-UI sample locally (if one exists) and record its event stream to JSONL.
5. Save at least 5 fixtures in `packages/shared/fixtures/`: text-only reply, A2UI card, A2UI form, surface update, and agent error. Each fixture gets a README line.
6. Write `docs/adr/001-ag-ui-a2ui.md`: versions, message shapes, how actions return, and the risks found.

**Out of scope:** app code. Only the fixtures, the ADR and a small parser test.

**Acceptance criteria**

1. The ADR names exact package versions and links the official sources used.
2. 5 fixtures exist, and each parses with the official types (`@ag-ui/core`) in a test.
3. Any mismatch with this plan is listed in the ADR, with the tickets it affects.

**Tests:** a fixture-integrity test that parses every line of every fixture.

**Git:** branch `docs/AUI-3-spike` · commit `docs: add ADR-001 and AG-UI/A2UI fixtures (AUI-3)` · PR title `AUI-3: Spike — A2UI over AG-UI`.

### AUI-4 — Connection manager

**Type:** Story · **Epic:** Connect · **Priority:** High · **Size:** M · **Depends on:** AUI-3

**User story:** As a developer, I want to add my orchestrator's endpoint in the app and check it works, so I can connect any agent without code changes.

**Goal:** a Connections screen to add, edit, delete, select and test agent connections.

**Verify first:** the AUI-3 ADR is merged, and its versions are the ones installed.

**Tasks**

1. In `packages/shared`, a Zod `ConnectionSchema`: `id`, `name`, `type` (`agui-direct` or `bridge`), `url`, optional `headers` (key/value), optional `agentId`.
2. Store connections in `localStorage` behind a small `connectionStore` with load, save and remove, so it can be swapped for another store later.
3. Connections UI: a list, an add/edit form with inline validation, delete with confirm, and select-as-active.
4. A "Test connection" button that sends a minimal AG-UI run and shows "Connected" or a plain-language error (unreachable, 401, not an AG-UI endpoint).
5. Optionally seed a default connection from `VITE_DEFAULT_AGENT_URL`.

**Out of scope:** chatting (AUI-5), and storing secrets. Headers are for dev tokens only; the UI shows a warning that real keys belong in the bridge.

**Acceptance criteria**

1. Given an invalid URL, when I save, then I see an inline error and nothing is saved.
2. Given a valid connection, when I reload the page, then it's still there and still selected.
3. Given a reachable AG-UI endpoint, when I press Test, then I see "Connected" within 10 seconds.
4. Given an unreachable URL or a 401, when I press Test, then I see a specific plain-language message, not a stack trace.

**Tests:** schema tests, store tests, a component test for the form, and `msw` mocks for success, 401, network error and a non-AG-UI response.

**Git:** branch `feat/AUI-4-connections` · commit `feat(web): add connection manager (AUI-4)` · PR title `AUI-4: Connection manager`.

### AUI-5 — Run an agent and stream the reply

**Type:** Story · **Epic:** Connect · **Priority:** High · **Size:** M · **Depends on:** AUI-4

**User story:** As a user, I want to type a prompt and see the agent's answer arrive live, so I know it's working and can keep the conversation going.

**Goal:** a conversation view that runs the active connection's agent over AG-UI and streams the reply, with clear status, stop, follow-ups and recovery.

**Verify first:** AUI-4 acceptance criteria pass. A saved connection tests as "Connected".

**Tasks**

1. A `useAgentRun(connection)` hook wrapping `HttpAgent` (setup exactly as in ADR-001). It exposes `messages`, `status` (`idle`, `running`, `error`), `send(text)`, `stop()` and `threadId`.
2. Subscribe to AG-UI events. Append streamed text to the current assistant message. Show a "Working…" status while tool calls run. Map run errors to a plain message.
3. Keep `threadId` per connection so follow-up prompts continue the same conversation. Add a "New conversation" button that resets it.
4. Stop: abort the run and mark the message as stopped.
5. Resilience: on network failure, retry up to 3 times with backoff (1s, 2s, 4s). Ignore duplicate events by event or message ID. After the last retry, show "Connection lost — Retry".
6. A prompt input that submits on Enter, adds a new line on Shift+Enter, and is disabled while running.

**Out of scope:** A2UI rendering (AUI-6). Non-text content shows as a "\[UI content\]" placeholder for now.

**Acceptance criteria**

1. Given the text-only fixture from AUI-3, when replayed through a mock server, then the text appears in order, token by token, and status ends as `idle`.
2. Given a running agent, when I press Stop, then streaming stops within 1 second and the input re-enables.
3. Given a follow-up prompt, then the same `threadId` is sent.
4. Given a network drop mid-stream, then the app retries, and the final text has no duplicated chunks.
5. Given the error fixture, then the user sees a plain message ("The agent couldn't finish. Try again.") with no stack trace.

**Tests:** hook tests with mocked `HttpAgent`; `msw` streaming tests for drop, duplicate and error; component tests for the input and status.

**Git:** branch `feat/AUI-5-agent-run` · commit `feat(web): run agents over AG-UI with streaming (AUI-5)` · PR title `AUI-5: Run an agent and stream the reply`.

### AUI-6 — Render A2UI surfaces

**Type:** Story · **Epic:** Render · **Priority:** Highest · **Size:** L · **Depends on:** AUI-5

**User story:** As a user, I want the agent's results shown as cards, lists, forms and buttons instead of text, so I can understand them and act on them quickly.

**Goal:** A2UI messages that arrive over AG-UI render inline in the conversation with `@a2ui/react`, using one app-wide component catalog. Surfaces update in place as the agent streams changes.

**Verify first:** AUI-5 acceptance criteria pass. The A2UI fixtures from AUI-3 parse.

**Tasks**

1. Install the `@a2ui/react` and `@a2ui/web_core` versions named in ADR-001.
2. Create `catalog.ts`: register the basic catalog components the app allows (text, card, list, button, text field, form layout, plus any others in the basic catalog). This catalog is the only set the agent can use.
3. An `A2UIMessageRouter` that extracts A2UI messages from AG-UI events (exact event type from ADR-001), groups them by surface ID, and passes them to the renderer.
4. Render each surface as its own block in the conversation, in arrival order. Updates to an existing surface ID change it in place, with no duplicate block.
5. Theme the renderer with CSS variables (primary colour, font, radius, light/dark). No custom components in this ticket.
6. Accessibility: an `aria-live="polite"` region announces new surfaces, and focus moves to the first input when a form appears.

**Out of scope:** sending actions back (AUI-7), validation and fallback for bad UI (AUI-8), custom components.

**Acceptance criteria**

1. Given the A2UI card fixture, then a card renders with the fixture's title and fields.
2. Given the form fixture, then a form renders with labelled inputs, and focus moves to the first input.
3. Given the surface-update fixture, then the existing surface changes in place and the conversation has no duplicate.
4. Given a reply with text and A2UI mixed, then both appear in the right order.
5. axe reports no violations on any rendered fixture.

**Tests:** router unit tests (grouping, ordering, updates), render tests per fixture, an axe check per fixture.

**Git:** branch `feat/AUI-6-a2ui-render` · commit `feat(web): render A2UI surfaces in conversation (AUI-6)` · PR title `AUI-6: Render A2UI surfaces`.

### AUI-7 — User actions back to the agent

**Type:** Story · **Epic:** Render · **Priority:** Highest · **Size:** M · **Depends on:** AUI-6

**User story:** As a user, when I click a button or submit a form in the agent's UI, I want that to reach the agent exactly once and continue my task.

**Goal:** A2UI user actions are sent back to the agent as the next AG-UI run (mechanism from ADR-001), safely and exactly once.

**Verify first:** AUI-6 acceptance criteria pass, and forms and buttons render from fixtures.

**Tasks**

1. Handle the renderer's action callback: build the action payload (surface ID, component ID, action name, form values) and send it via `useAgentRun` on the same thread.
2. Send exactly once: disable the triggering control while sending, and attach a client-generated idempotency key (UUID) to each action. On a network retry, reuse the same key.
3. Stale clicks: if the surface has been replaced or updated since it was shown, block the action and show "This screen was updated — please review."
4. Confirmation: actions the catalog marks as consequential (submit, approve, delete, pay, or as listed in `catalog.ts`) must show a confirm step before sending. Never auto-confirm.
5. Show the action as a short user message in the conversation (for example "Submitted: Request form").

**Out of scope:** server-side de-duplication in the bridge (AUI-10 adds it for bridged agents).

**Acceptance criteria**

1. Given a form, when I submit valid values, then one run is sent with those values, and the agent's next reply appears.
2. Given a double click on a button, then only one action is sent.
3. Given a network retry, then the same idempotency key is reused.
4. Given an action on a surface that's since been updated, then it's blocked with the review message.
5. Given a consequential action, then a confirm step appears, and nothing is sent until I confirm. Cancel sends nothing.

**Tests:** unit tests for the payload builder and the idempotency and stale checks; component tests for double click and confirm/cancel; an integration test with a mock agent that echoes the action.

**Git:** branch `feat/AUI-7-actions` · commit `feat(web): send A2UI actions back to the agent (AUI-7)` · PR title `AUI-7: User actions back to the agent`.

### AUI-8 — Deterministic guardrails

**Type:** Story · **Epic:** Render · **Priority:** Highest · **Size:** M · **Depends on:** AUI-7

**User story:** As a user, I should never see a broken or unsafe screen, even when the agent sends bad UI.

**Goal:** every A2UI message is checked before it renders. Unknown components, invalid props and unsafe content are replaced with safe fallbacks, and the rest of the surface still renders.

**Verify first:** AUI-7 acceptance criteria pass.

**Tasks**

1. A `validateSurface(messages, catalog)` function in `packages/shared` that checks component types against the catalog, required props, and limits (for example 200 components and depth 8 per surface).
2. Invalid or unknown components become a fallback text block ("Some content couldn't be shown") showing their plain data. Valid siblings still render.
3. Wrap each surface in an error boundary, so one failing component never blanks the conversation.
4. Sanitize all text: no raw HTML; markdown, if the catalog supports it, goes through DOMPurify. Links allow only `https:` and `mailto:`, and open with `rel="noopener noreferrer"`.
5. Record each rejection (type, reason) in a developer-only log, used by developer mode in AUI-13.

**Out of scope:** converting plain data into UI (AUI-9).

**Acceptance criteria**

1. Given a surface with one unknown component, then the other components render and a fallback replaces the unknown one.
2. Given a component that throws while rendering, then only that surface shows a fallback, and the conversation keeps working.
3. Given a set of known XSS payloads in text and link props, then none execute, and `javascript:` links are not clickable.
4. Given a surface above the limits, then it's truncated with a notice instead of freezing the page.
5. The same input always produces the same validated output.

**Tests:** a table of validator cases; render tests for fallback and the error boundary; an XSS payload suite; a determinism test (100 runs, identical output).

**Git:** branch `feat/AUI-8-guardrails` · commit `feat: validate and sanitize A2UI before render (AUI-8)` · PR title `AUI-8: Deterministic guardrails`.

### AUI-9 — Rule-based fallback for plain data

**Type:** Story · **Epic:** Render · **Priority:** High · **Size:** M · **Depends on:** AUI-8

**User story:** As a developer, I want any agent's result shown as UI even if the agent knows nothing about A2UI, and the same data should always look the same.

**Goal:** a pure function that turns plain data (tool results, state snapshots, JSON in text) into A2UI using the same catalog, following fixed rules in a fixed order.

**Verify first:** AUI-8 acceptance criteria pass, and the validator is used on every render path.

**Tasks**

1. `toA2UI(data, mappings)` in `packages/shared`, resolving in this order:
   1. **Pinned mapping:** for example, tool `list_orders` → list with these fields, from `ui-mappings.json`.
   2. **Array of objects:** list or table, paginated at 50 rows.
   3. **Flat object:** card with label/value rows.
   4. **Primitive or unknown:** text.
2. Decide when it applies: AG-UI tool results and state snapshots with no A2UI in the same run, and assistant text that is valid JSON.
3. Pass the output through `validateSurface` (AUI-8) like any other surface.
4. Document the rules and the mappings file format in `docs/fallback.md`.

**Out of scope:** an LLM choosing UI, charts (add later only if the basic catalog lacks them and a real need appears).

**Acceptance criteria**

1. Given an array of 3 objects, then a list or table with 3 rows renders.
2. Given 1,000 rows, then 50 show, with working pagination.
3. Given a pinned mapping for a tool, then the mapping wins over the shape rules.
4. Given the same input 100 times, then the A2UI output is byte-identical.
5. Given empty, null or deeply nested data, then something readable renders and nothing crashes.

**Tests:** a table of rule cases, a mapping-precedence test, a determinism test, and render tests of the output.

**Git:** branch `feat/AUI-9-fallback` · commit `feat: add rule-based A2UI fallback for plain data (AUI-9)` · PR title `AUI-9: Rule-based fallback for plain data`.

### AUI-10 — Bridge server

**Type:** Story · **Epic:** Orchestrators · **Priority:** High · **Size:** M · **Depends on:** AUI-3

**User story:** As a developer, I want one small backend that holds my agents' URLs and keys and speaks AG-UI to the app, so secrets never reach the browser.

**Goal:** a Fastify bridge in `apps/bridge` exposing one AG-UI endpoint per configured agent (`POST /agents/:agentId`), streaming AG-UI events, and ready for adapters (AUI-11, AUI-12).

**Verify first:** CI is green on `main`; ADR-001 is merged.

**Tasks**

1. Config: `bridge.config.json` (validated with Zod at startup) listing agents (`id`, `type`, `url`, env var names for keys), plus `.env` for secrets.
2. An `Adapter` interface returning an AG-UI agent (`AbstractAgent`) per configured agent. Add an `echo` adapter for tests.
3. `POST /agents/:agentId`: accept `RunAgentInput`, run the adapter, and stream events back as SSE in the AG-UI format.
4. Send a heartbeat comment every 15 seconds; enforce a configurable run timeout (default 10 minutes) with a friendly error event.
5. De-duplicate actions by idempotency key (in-memory, 24-hour TTL).
6. CORS allowlist from config, `GET /healthz`, structured logs (pino). Never log keys or full prompts.
7. A `Dockerfile` for the bridge.

**Out of scope:** real adapters (AUI-11, AUI-12), user authentication (the embed passes a token through in AUI-14).

**Acceptance criteria**

1. Given an invalid config, then the bridge refuses to start with a clear message.
2. Given the `echo` adapter, when the web app connects through a `bridge` connection, then the echo streams back.
3. Given a run longer than the timeout, then the client receives a friendly error event, and the run is stopped.
4. Given two actions with the same idempotency key, then the second is not sent to the agent.
5. Given a request from an origin not on the allowlist, then CORS blocks it.

**Tests:** `inject()` tests per endpoint, SSE stream tests with fake timers, config validation tests.

**Git:** branch `feat/AUI-10-bridge` · commit `feat(bridge): add AG-UI bridge server (AUI-10)` · PR title `AUI-10: Bridge server`.

### AUI-11 — LangGraph/LangChain adapter with A2UI middleware

**Type:** Story · **Epic:** Orchestrators · **Priority:** Highest · **Size:** M · **Depends on:** AUI-10

**User story:** As a developer with an existing LangGraph/LangChain agent, I want to connect it unchanged and see its results as UI.

**Goal:** a `langgraph` adapter in the bridge using `@ag-ui/langgraph`, plus A2UI's AG-UI middleware, so a LangGraph agent with no UI code can still produce A2UI.

**Verify first:** AUI-10 acceptance criteria pass; you've provided your LangGraph URL and graph name (open question in Scope).

**Tasks**

1. Adapter config: `deploymentUrl`, `graphId`, optional API key env var.
2. Create the agent with `@ag-ui/langgraph` as documented in LangChain's AG-UI guide.
3. Attach the A2UI middleware as described in ADR-001, using the same catalog as the web app (shared from `packages/shared`).
4. Pass LangGraph interrupts (human-in-the-loop) through so they arrive in the app as confirm steps (AUI-7).
5. Map adapter errors to a friendly error event, with details in logs only.
6. Document setup in `docs/langgraph.md`.

**Out of scope:** changes to your agent's code.

**Acceptance criteria**

1. Given your existing LangGraph agent, unchanged, when you prompt it from the app through the bridge, then the reply streams in.
2. Given a result the middleware turns into A2UI, then it renders as a surface (AUI-6), not as text.
3. Given a LangGraph interrupt, then the app shows a confirm step, and confirming resumes the graph.
4. Given the LangGraph server is down, then the user sees a plain error, and the bridge logs the cause.

**Tests:** adapter tests against a mocked LangGraph server (recorded responses), including interrupt and error; one manual run against your agent, recorded in the PR.

**Git:** branch `feat/AUI-11-langgraph` · commit `feat(bridge): add LangGraph adapter with A2UI middleware (AUI-11)` · PR title `AUI-11: LangGraph/LangChain adapter`.

### AUI-12 — Generic HTTP agent adapter

**Type:** Story · **Epic:** Orchestrators · **Priority:** High · **Size:** M · **Depends on:** AUI-11

**User story:** As a developer whose agent doesn't speak AG-UI, I want to connect it by URL and still get UI.

**Goal:** an `http` adapter that extends AG-UI's `AbstractAgent`. It sends the prompt to any REST endpoint and turns the response into AG-UI events.

**Verify first:** AUI-11 acceptance criteria pass.

**Tasks**

1. Config: `url`, `method` (POST), optional headers from env vars, request template (default `{ message, threadId, context }`), and response path to the answer (default `$.output`).
2. Support both a single JSON response and a streamed response (SSE of JSON chunks or plain text).
3. Emit standard AG-UI events: run started, text message chunks, run finished or error. If the response contains structured data, emit it so the AUI-9 fallback renders it.
4. Apply the same A2UI middleware as AUI-11, so these agents can produce A2UI too.
5. Add an example in `examples/http-agent/`: a 20-line Express server returning JSON.

**Out of scope:** agent-specific SDKs. Anything with an AG-UI endpoint connects directly.

**Acceptance criteria**

1. Given the example HTTP agent, when I prompt from the app, then the answer appears.
2. Given a JSON array in the response, then it renders as a list or table through the fallback.
3. Given a streamed text response, then it appears progressively.
4. Given a 500 or timeout, then the user sees a plain error.

**Tests:** adapter tests with a mock HTTP server for JSON, streaming, error and timeout.

**Git:** branch `feat/AUI-12-http-adapter` · commit `feat(bridge): add generic HTTP agent adapter (AUI-12)` · PR title `AUI-12: Generic HTTP agent adapter`.

### AUI-13 — End-user mode and developer mode

**Type:** Story · **Epic:** Experience · **Priority:** Highest · **Size:** M · **Depends on:** AUI-12, AUI-18

**User story:** As an end user, I only want to interact with the UI and get results. As a developer, I want to connect orchestrators and see what's happening when I need to.

**Goal:** two modes. **End-user mode** (default) shows only the prompt and the rendered UI. **Developer mode** adds the Connections screen and a panel with raw AG-UI events, A2UI messages and guardrail rejections.

**Verify first:** AUI-12 and AUI-18 acceptance criteria pass. All three agent paths work: direct AG-UI, LangGraph through the bridge, and HTTP through the bridge.

**Tasks**

1. Choose the mode at runtime: `?mode=dev` or `VITE_DEV_MODE=true` enables developer mode. Embedded use (AUI-14) is always end-user mode unless the host passes dev explicitly.
2. **End-user mode:**
   - Hide the connection controls; the connection is fixed by config or the embed snippet.
   - Show no JSON, event names, tool names or stack traces.
   - Rewrite every error as one plain sentence with a Retry action.
   - Show a friendly empty state with 2–3 example prompts from config.
3. **Developer mode:**
   - A collapsible side panel with tabs Events, A2UI and Rejections. Each shows a timestamped list with copy-to-clipboard.
   - A "Clear" button.
4. Make sure developer-only data is never rendered in end-user mode, including in the DOM.

**Out of scope:** user accounts and roles. Mode is a configuration choice.

**Acceptance criteria**

1. Given end-user mode, then the page has no connection controls, JSON or event names, checked by a DOM text search in tests.
2. Given an agent error in end-user mode, then the user sees one plain sentence and a Retry button.
3. Given developer mode, then each AG-UI event of a run appears in the Events tab in order.
4. Given a guardrail rejection (AUI-8), then it appears in the Rejections tab in developer mode only.

**Tests:** component tests per mode, a DOM leak test for end-user mode, and an event-panel test with a fixture run.

**Git:** branch `feat/AUI-13-modes` · commit `feat(web): add end-user and developer modes (AUI-13)` · PR title `AUI-13: End-user mode and developer mode`.

### AUI-14 — Embed snippet and theming

**Type:** Story · **Epic:** Experience · **Priority:** High · **Size:** M · **Depends on:** AUI-13

**User story:** As the owner of another app, I want to embed this in my app with a small snippet so my users get agent UI inside my product, in my product's look.

**Goal:** the deployed app can be embedded with an iframe snippet. The host passes the agent ID, theme and user token via URL parameters and `postMessage`, and the embed always runs in end-user mode.

**Verify first:** AUI-13 acceptance criteria pass.

**Tasks**

1. An `/embed` route that reads `agent` and `theme` from URL params and hides everything except the conversation.
2. A `postMessage` protocol with a strict origin allowlist from config:
   - Host → app: `agentui:init` (token, theme tokens, example prompts), `agentui:token` (refresh).
   - App → host: `agentui:ready`, `agentui:resize` (content height), `agentui:error`.
3. Pass the host's token to the bridge as an `Authorization` header. The bridge forwards it to the agent. On a 401, ask the host for a new token once, then show "Please sign in again".
4. Theme tokens: primary colour, background, text colour, font family, radius, light/dark, applied as CSS variables.
5. `docs/embed.md` with a copy-paste snippet (about 10 lines of HTML + JS) and the CSP the host needs (`frame-src`). Set this app's `frame-ancestors` from config.
6. `examples/host-page/index.html`: a plain page embedding the app.

**Out of scope:** an npm package or SDK, and non-web hosts.

**Acceptance criteria**

1. Given the sample host page, when it loads, then the embed shows in end-user mode and resizes to its content.
2. Given theme tokens from the host, then the embedded UI uses them.
3. Given a message from an origin not on the allowlist, then it's ignored.
4. Given an expired token, then the app asks the host once for a new one and continues; on a second 401 it shows the sign-in message.
5. Given host CSS that styles every element, then the embedded UI is unaffected.

**Tests:** unit tests for the message handler (origin checks, each message type), a token refresh test, and a Playwright test with the sample host page (enabled in AUI-15).

**Git:** branch `feat/AUI-14-embed` · commit `feat(web): add iframe embed with postMessage and theming (AUI-14)` · PR title `AUI-14: Embed snippet and theming`.

### AUI-15 — Example agent and end-to-end tests

**Type:** Story · **Epic:** Ship · **Priority:** High · **Size:** M · **Depends on:** AUI-14

**User story:** As the developer, I want proof on every PR that the whole flow works, from prompt to UI to action, without calling a real LLM.

**Goal:** an example LangGraph agent and a Playwright suite covering the main journeys, required in CI.

**Verify first:** AUI-14 acceptance criteria pass.

**Tasks**

1. `examples/langgraph-agent` (Python): 2 tools. `list_items` returns an array of objects. `submit_request` uses an interrupt for approval. It runs with a scripted fake chat model when `FAKE_LLM=1`.
2. A Playwright config that starts the example agent, bridge and web app together.
3. Journeys:
   1. Prompt, then a list renders.
   2. Open a form, submit, then the agent confirms.
   3. Approval step: confirm and cancel.
   4. Network drop mid-run, then recovery.
   5. Embed on the sample host page, in end-user mode with no technical text.
   6. HTTP agent through the bridge.
4. An axe scan on each journey's final screen.
5. Make the E2E job required in branch protection. Upload traces and videos on failure.

**Out of scope:** load testing, visual regression.

**Acceptance criteria**

1. All 6 journeys pass in Chromium, Firefox and WebKit in CI.
2. No real LLM or network outside localhost is used in CI.
3. axe reports no serious or critical violations.
4. A failing journey uploads a trace you can open in the PR.

**Tests:** this ticket is the tests. pytest also covers the example agent's tools at 100%.

**Git:** branch `test/AUI-15-e2e` · commit `test: add example agent and end-to-end suite (AUI-15)` · PR title `AUI-15: Example agent and end-to-end tests`.

### AUI-16 — Docker, deployment and v1.0 release

**Type:** Task · **Epic:** Ship · **Priority:** High · **Size:** S · **Depends on:** AUI-15

**User story:** As the developer, I want to run the whole thing with one command and deploy it anywhere, so I can use it with my agents and let other apps embed it.

**Goal:** Docker images for the web app and bridge, a `docker-compose.yml` for local use, a release workflow, and a README that gets someone from clone to UI in minutes.

**Verify first:** AUI-15 passes in CI on `main`.

**Tasks**

1. `apps/web/Dockerfile`: build the Vite app and serve the static files with a small web server, with config injected at container start (agent list, allowed embed origins).
2. `apps/bridge/Dockerfile` (from AUI-10), hardened: non-root user and a healthcheck.
3. `docker-compose.yml` running web, bridge, and optionally the example agent.
4. A release workflow that runs on a `v*` tag: builds and pushes both images to GHCR and creates a GitHub Release with notes.
5. README: what it is, a screenshot, a 5-step quick start, connecting your LangGraph agent, connecting any HTTP agent, embedding, configuration reference, and troubleshooting.
6. Tag `v1.0.0`.

**Out of scope:** cloud-specific infrastructure as code. Deployment target is your choice; avoid hosts with short streaming timeouts for the bridge.

**Acceptance criteria**

1. On a clean machine, `docker compose up` plus your LangGraph URL in `.env` shows UI from your agent within 10 minutes, following only the README.
2. Pushing tag `v1.0.0` publishes both images and a GitHub Release.
3. Both containers pass their healthchecks and run as non-root.

**Tests:** CI builds both images on every PR; a smoke test starts the compose stack and hits `/healthz` on both.

**Git:** branch `chore/AUI-16-release` · commit `chore: add Docker, compose and release workflow (AUI-16)` · PR title `AUI-16: Docker, deployment and v1.0 release`.

### AUI-17 — Drill-down detail views

**Type:** Story · **Epic:** Render · **Priority:** Highest · **Size:** L · **Depends on:** AUI-9 · **Order:** 10

**User story:** As an end user, I want to open a record from a list and keep drilling into related records, so I can go from a purchase order to a product to its supplier without leaving the UI.

**Goal:** clicking an identifier in a list opens that record in an enlarged view. From there the user can open a related record at any depth. Each level shows a breadcrumb and Back. Each level is fetched from the orchestrator.

**Verify first:** AUI-9 acceptance criteria pass.

**Out of scope:** choosing the layout with an LLM. The agent, or the AUI-9 fallback, still decides the components. This ticket adds navigation between those views.

**Acceptance criteria**

1. Given a list that includes a purchase-order identifier, when the user activates it, then the purchase order opens in an enlarged view fetched from the orchestrator.
2. Given that purchase-order view, when the user opens a product and then that product's supplier, then each level is a new view fetched from the orchestrator.
3. Given a stack of views, when the user uses the breadcrumb or Back, then they return to the earlier level.
4. Given an orchestrator error while opening a level, then that level shows a plain message and the levels underneath stay usable.

**Tests:** component tests for open, breadcrumb, Back, and a failed fetch. Depth is covered with three levels (purchase order, product, supplier).

**Git:** branch `feat/AUI-17-drill-down` · commit `feat(web): add drill-down detail views (AUI-17)` · PR title `AUI-17: Drill-down detail views`.

### AUI-18 — Human-in-the-loop (HITL)

**Type:** Story · **Epic:** Render · **Priority:** Highest · **Size:** M · **Depends on:** AUI-17, AUI-11 · **Order:** 14

**User story:** As an end user, I want to answer the agent when it needs an approval, an input, or a choice, so the task continues from the same UI.

**Goal:** the agent can pause for an approval, an input, or a choice. The user answers in the UI, either in chat or inside a detail view, and the agent continues.

**Verify first:** AUI-17 and AUI-11 acceptance criteria pass.

**Out of scope:** accounts and login. The answer is a normal user action back to the agent (AUI-7), carrying whatever the agent asked for.

**Acceptance criteria**

1. Given an agent run that pauses for approval, when the user approves or rejects in the UI, then that answer is sent to the agent and the run continues.
2. Given a pause for free-text input, when the user submits the input, then the agent receives it and continues.
3. Given a pause for a choice, when the user picks one option, then the agent receives that choice and continues.
4. Given a pause that arrives while a detail view is open, when the user answers inside that view, then the answer is sent the same way as an answer typed in chat.

**Tests:** one test for approval, one for input, one for a choice, and one for an answer submitted from a detail view. Use a scripted agent, not a live model.

**Git:** branch `feat/AUI-18-hitl` · commit `feat(web): pause for human input and continue (AUI-18)` · PR title `AUI-18: Human-in-the-loop`.
