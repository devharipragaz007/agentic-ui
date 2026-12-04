# AG-UI fixtures

Streams below are the A2UI 1.0 envelopes carried by AG-UI, as `@ag-ui/a2ui-middleware` 0.0.16 emits them. The decision is `docs/adr/001-ag-ui-a2ui.md`. The dojo sample was not executed; see that ADR.

- `text-only-reply.jsonl` — assistant text streamed as `TEXT_MESSAGE_CONTENT` deltas, then `RUN_FINISHED`.
- `a2ui-card.jsonl` — a `render_a2ui` tool call plus an `a2ui-surface` snapshot for an order card.
- `a2ui-form.jsonl` — a contact form surface with text fields and a submit action.
- `surface-update.jsonl` — two snapshots of `order-card`; the second replaces the data model in place.
- `agent-error.jsonl` — a run that ends with `RUN_ERROR` and no `RUN_FINISHED`.
