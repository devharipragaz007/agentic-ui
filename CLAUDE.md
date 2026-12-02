# CLAUDE.md — Agentic UI working agreement

## Repo layout

```
agentic-ui/
  apps/web/        # React app (Vite + TS)
  apps/bridge/     # Node bridge (Fastify + TS)
  packages/shared/ # shared types, Zod schemas, config schema
  examples/        # example LangGraph agent, sample host page
  e2e/             # Playwright tests
  docs/            # ADRs, embed guide
```

## Every ticket, in order

1. **Verify the previous ticket.** Pull `main` and run `pnpm i && pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Re-check the previous ticket's acceptance criteria by hand. If anything fails, fix it on a `fix/<ticket>` branch and PR first, then report what was fixed.
2. **Read before coding.** Read the ticket, the files it names, and the current official docs for any library it uses. Post a 5-line plan. Wait for approval only if the plan departs from the ticket.
3. **Branch:** `feat/AUI-<n>-<short-slug>` (or `fix/`, `chore/`, `test/`, `docs/`).
4. **Test first:** turn each acceptance criterion into at least one failing test, then write the code.
5. **Commit:** small Conventional Commits that each pass tests, for example `feat(web): render A2UI surfaces (AUI-6)`.
6. **Run every check locally:** lint, typecheck, tests with 100% coverage, build.
7. **Push and open the PR:** `git push -u origin <branch>`, then `gh pr create` using the PR template.
8. **Stop.** Report the PR link and anything not done. Don't merge, and don't start the next ticket.

## Definition of Done (every ticket)

- All acceptance criteria pass, each mapped to a test or screenshot in the PR.
- CI is green: lint, typecheck, unit and integration tests, build, and E2E from AUI-15.
- Coverage is **100% lines, branches, functions and statements** for every package touched. Exclusions are allowed only for generated or type-only files, listed in the config with a reason.
- No `any`, `@ts-ignore`, `.skip`, `.only` or `console.log`.
- No secrets in code. Config comes from `.env`, with `.env.example` updated.
- The README or docs are updated if behavior or config changed.

## Backlog order

Work one ticket per session, in this order. IDs are not numeric order: AUI-17 and AUI-18 were added later and run earlier.

`AUI-1` → `AUI-2` → `AUI-3` → `AUI-4` → `AUI-5` → `AUI-6` → `AUI-7` → `AUI-8` → `AUI-9` → `AUI-17` → `AUI-10` → `AUI-11` → `AUI-12` → `AUI-18` → `AUI-13` → `AUI-14` → `AUI-15` → `AUI-16`

Goals, pitfalls, and ticket text live in `Agentic UI Widget — Build Tickets.md`.

## Commands

```bash
pnpm i
pnpm dev          # web :5173, bridge :8787/healthz
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## PR template

```markdown
## AUI-<n>: <title>

**What changed:**
**Acceptance criteria:**

- [ ] AC1 — evidence (test name / screenshot)
      **Verification of previous ticket:** pass / fixed in #<PR>
      **Screenshots:**
      **Risks / follow-ups:**
```
