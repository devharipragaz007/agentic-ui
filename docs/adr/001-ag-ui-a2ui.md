# ADR-001: AG-UI and A2UI message contract

**Status:** Accepted  
**Date:** 2026-12-04

Later tickets install these versions and parse these shapes. The fixtures in `packages/shared/fixtures/` are the recorded examples. Each line parses with `EventSchemas` from `@ag-ui/core/schemas`.

## Versions

Checked against the npm registry and the package sources on 2026-12-04.

| Package                  | Version | Role                                                                           |
| ------------------------ | ------- | ------------------------------------------------------------------------------ |
| `@a2ui/react`            | 0.17.0  | React renderer. Published 2026-12-01.                                          |
| `@a2ui/web_core`         | 0.17.0  | Message processor, catalogs, protocol parsing. Published 2026-12-01.           |
| `@ag-ui/core`            | 1.0.5   | Event types and Zod schemas. `PROTOCOL_VERSION` is `"1.0"`.                    |
| `@ag-ui/client`          | 1.0.5   | `HttpAgent` and `agent.use(...)`. Depends on `@ag-ui/core` 1.0.5.              |
| `@ag-ui/a2ui-middleware` | 0.0.16  | Server middleware that paints A2UI onto an AG-UI stream. Published 2026-11-12. |
| `zod`                    | 3.25.76 | Peer of `@ag-ui/core` schemas and of the A2UI packages.                        |

`@a2ui/react` 0.17.0 and `@a2ui/web_core` 0.17.0 accept A2UI v0.8, v0.9, v0.9.1, and v1.0. The current A2UI specification is **1.0** (status Current, last updated 2026-06-08). This project uses **1.0** on the wire. The envelope label is the string `"1.0"`. The renderer rejects `"v1.0"`.

## AG-UI client

`HttpAgent` lives in `@ag-ui/client`, not in `@ag-ui/core`.

```ts
import { HttpAgent } from '@ag-ui/client'

const agent = new HttpAgent({
  url: connection.url,
  headers: connection.headers,
})

const subscription = agent.subscribe({
  onTextMessageContentEvent({ textMessageBuffer }) {
    // append streamed assistant text
  },
  onActivitySnapshotEvent({ event }) {
    // A2UI surfaces arrive here
  },
})

await agent.runAgent({ threadId, runId, messages })
subscription.unsubscribe()
```

`subscribe()` lasts across runs. The same subscriber type can be passed to one `runAgent()` call instead. `abortRun()` cancels the HTTP request. The request is `POST` with `Accept: text/event-stream`.

Handlers are optional. The ones this app needs:

| Concern       | Events                                                                   | Subscriber hook                                       |
| ------------- | ------------------------------------------------------------------------ | ----------------------------------------------------- |
| Text          | `TEXT_MESSAGE_START`, `TEXT_MESSAGE_CONTENT`, `TEXT_MESSAGE_END`         | `onTextMessageContentEvent` reads `textMessageBuffer` |
| Tool calls    | `TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_END`, `TOOL_CALL_RESULT` | same `on<Event>Event` pattern                         |
| Agent state   | `STATE_SNAPSHOT`, `STATE_DELTA`                                          | `onStateSnapshotEvent`, `onStateDeltaEvent`           |
| Activity      | `ACTIVITY_SNAPSHOT`, `ACTIVITY_DELTA`                                    | `onActivitySnapshotEvent`, `onActivityDeltaEvent`     |
| App extension | `CUSTOM` (`name`, `value`)                                               | `onCustomEvent`                                       |
| Failure       | `RUN_ERROR` (`message`, optional `code`)                                 | `onRunErrorEvent`                                     |

`CUSTOM` is not how A2UI is carried. `STATE_SNAPSHOT` is agent state, not a surface.

## How A2UI rides inside AG-UI

`@ag-ui/a2ui-middleware` emits one `ACTIVITY_SNAPSHOT` per surface:

- `activityType` is `"a2ui-surface"`.
- `replace` is `true`. A later snapshot with the same `messageId` replaces that activity.
- `content.a2ui_operations` is the array of A2UI envelopes.
- `messageId` is `a2ui-surface-<toolCallId>` when the tool result paints one surface, and `a2ui-surface-<surfaceId>-<toolCallId>` when it paints several. With no tool call id it is `a2ui-surface-<surfaceId>`.

A live `render_a2ui` turn also emits `TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_END`, and `TOOL_CALL_RESULT`. The tool result is forwarded as text. The surface to render is the activity snapshot, not the tool result.

Each operation is one JSON object with `version: "1.0"` and exactly one of `createSurface`, `updateComponents`, `updateDataModel`, or `deleteSurface`. Data updates use `updateDataModel.value` (and optional `path`). Bindings use `{"@path": "/status"}`. Local calls use `{"@call": "openUrl", "args": { ... }}`.

The basic catalog id is `https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json`.

Import the v1 catalog from the versioned path. The package root renderer is the one that paints it.

```ts
import { A2uiSurface } from '@a2ui/react'
import { Catalog, MessageProcessor } from '@a2ui/web_core'
import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1'

const processor = new MessageProcessor([basicCatalog])
```

A custom catalog is a `Catalog` whose second argument is the protocol it targets. `derive()` keeps basic components and adds the app's own id:

```ts
const chatCatalog = basicCatalog.derive({
  catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
  components: ['Text', 'Card', 'Column', 'Row', 'List', 'Button', 'TextField'],
  functions: ['openUrl'],
})
```

`new Catalog(id, '1.0', components, functions)` is the same idea for components the app defines itself. AUI-6 should start from `basicCatalog` and not invent a second component set.

## Middleware

Installed on the server agent, not in the browser. The published package is `@ag-ui/a2ui-middleware`, from the AG-UI repo.

```ts
import { A2UIMiddleware } from '@ag-ui/a2ui-middleware'

agent.use(
  new A2UIMiddleware({
    injectA2UITool: true,
    defaultCatalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
    schema: {
      protocolVersion: '1.0',
      catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
      components: {/* non-empty map of component name to JSON Schema */},
    },
  }),
)
```

`schema.components` has to be non-empty. An empty schema, a legacy array schema, or a missing `protocolVersion` makes the middleware emit **v0.9** (`"version": "v0.9"`, bindings as `{"path": ...}`). Those payloads do not match the fixtures or a v1 catalog.

Do not attach the middleware twice to the same agent.

## Actions back to the agent

A button that should reach the agent sets `action.event`, not `action.functionCall`. `functionCall` stays on the renderer and the agent is not told.

The renderer then produces a v1.0 `action` message: `name`, `surfaceId`, `sourceComponentId`, `timestamp`, optional `userMessage`, and `context` (bindings already resolved). Form values live in `context`. There is no separate form-values field.

The client sends that object on the next run of the same thread:

```ts
await agent.runAgent({
  threadId,
  messages,
  forwardedProps: {
    a2uiAction: {
      userAction: {
        name: 'submit_contact',
        surfaceId: 'contact-form',
        sourceComponentId: 'submit',
        timestamp: '2026-12-04T12:00:00Z',
        context: { name: 'Ada', email: 'ada@example.com' },
      },
    },
  },
})
```

`@ag-ui/a2ui-middleware` 0.0.16 reads `forwardedProps.a2uiAction.userAction` and appends a user message whose content is `A2UI user action:\n` plus `JSON.stringify(userAction)`. The client must not also insert that message, or the model sees it twice. The constant `log_a2ui_event` still exists in 0.0.16, but the published prompt tells the model to read the user message. Older middleware commits injected a synthetic `log_a2ui_event` tool pair instead. Do not build AUI-7 on that older path.

AUI-7 also sends `forwardedProps.a2uiAction.idempotencyKey`, a UUID created when the user commits the action. A network retry of that action sends the same key. A later click creates a new one. The key stays beside `userAction`, so the middleware still appends only the action JSON. AUI-10 reads that key and drops a duplicate. The conversation shows a separate short user line (for example "Submitted: Request form"); that line is not the middleware's action JSON.

A direct agent with no middleware never sees the action unless it reads `forwardedProps` itself. Bridge agents get the middleware in AUI-11. AUI-10 must forward `forwardedProps` unchanged.

## Fixtures

| File                    | What it records                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `text-only-reply.jsonl` | `TEXT_MESSAGE_CONTENT` deltas, then `RUN_FINISHED`.                                                                                   |
| `a2ui-card.jsonl`       | `render_a2ui` tool call and one `a2ui-surface` snapshot for an order card.                                                            |
| `a2ui-form.jsonl`       | Contact form: `TextField` values bound with `@path`, submit `action.event`.                                                           |
| `surface-update.jsonl`  | Two snapshots, same `messageId` and `surfaceId`. The second `replace: true` snapshot changes `/status` from `Preparing` to `Shipped`. |
| `agent-error.jsonl`     | `RUN_ERROR` with `message` and `code`. No `RUN_FINISHED`.                                                                             |

The official sample is the AG-UI dojo feature `apps/dojo/src/app/[integrationId]/feature/a2ui_chat` plus `integrations/langgraph/python/examples/agents/a2ui_chat`. It was not run. It needs the AG-UI monorepo and a model API key. The fixtures were built from the v1.0 specification and from `@ag-ui/a2ui-middleware@0.0.16`, then checked with `EventSchemas.parse`.

## Mismatches with the build plan

1. **A2UI is an activity, not a custom event.** The plan groups "custom/activity" as one bucket. `CUSTOM` is unused for surfaces. AUI-5 subscribes to text, tool calls, and `RUN_ERROR`. AUI-6 reads only `ACTIVITY_SNAPSHOT` with `activityType === "a2ui-surface"`.
2. **The renderer is not stuck on 0.9.** `@a2ui/react` 0.17.0 paints v1.0. The middleware still defaults to v0.9 unless the catalog declares `protocolVersion: "1.0"`. AUI-6 imports `@a2ui/web_core/catalogs/basic/v1`. AUI-11 must pass a non-empty 1.0 `schema` or the live stream will not match these fixtures.
3. **The middleware package is `@ag-ui/a2ui-middleware`, not an A2UI package.** AUI-11 installs that package on the bridge agent.
4. **`HttpAgent` is `@ag-ui/client` 1.0.5.** AUI-4 and AUI-5 install `@ag-ui/client`, not only `@ag-ui/core`.
5. **Actions return through `forwardedProps.a2uiAction.userAction`.** AUI-7 sends that object on the same `threadId`. Resolved form values are `context`. The client does not synthesize a `log_a2ui_event` tool call. AUI-10 forwards `forwardedProps`. AUI-11 relies on the middleware to turn the action into the `A2UI user action:` user message.
6. **Surface identity is `surfaceId` inside the operations.** The AG-UI `messageId` is per tool call. AUI-6 updates a surface in place when a new snapshot repeats a `surfaceId`, including when `messageId` is unchanged and `replace` is true, which is what `surface-update.jsonl` records.
7. **`RUN_ERROR.message` is not the sentence shown to the user.** `agent-error.jsonl` carries `Upstream model request failed`. AUI-5 maps every `RUN_ERROR` to "The agent couldn't finish. Try again." and does not show `code` or a stack.
8. **No captured dojo stream.** AUI-5 and AUI-6 replay these fixtures. They match the published contract and the schema, not a recording from a live model.

## Risks

- A middleware release after 0.0.16 can change the action rewrite again. Re-read `processUserAction` before AUI-11.
- v0.9 `TextField` binds `text` with `{ "path": "..." }`. v1.0 binds `value` with `{ "@path": "..." }`. Mixing them fails validation inside the middleware (`protocol_mismatch`) and paints nothing.
- Third-party notes still show `updateDataModel.contents` and `activityType: "A2UI"`. Neither matches 0.0.16 or the v1.0 spec. The field is `value`, and the activity type is `a2ui-surface`.
- Rendering the tool-result string as well as the activity snapshot draws the surface twice.

## Sources

- [@a2ui/react 0.17.0](https://www.npmjs.com/package/@a2ui/react)
- [@a2ui/web_core 0.17.0](https://www.npmjs.com/package/@a2ui/web_core)
- [A2UI v1.0 protocol](https://a2ui.org/specification/v1.0-a2ui/)
- [A2UI client integration](https://a2ui.org/guides/client-integration/)
- [A2UI actions](https://a2ui.org/concepts/actions/)
- [@ag-ui/core 1.0.5](https://www.npmjs.com/package/@ag-ui/core)
- [@ag-ui/client 1.0.5](https://www.npmjs.com/package/@ag-ui/client)
- [@ag-ui/a2ui-middleware 0.0.16](https://www.npmjs.com/package/@ag-ui/a2ui-middleware)
- [HttpAgent](https://docs.ag-ui.com/sdk/js/client/http-agent)
- [AgentSubscriber](https://docs.ag-ui.com/sdk/js/client/subscriber)
- [AG-UI events](https://docs.ag-ui.com/concepts/events)
- [AG-UI 1.0 schema](https://docs.ag-ui.com/spec/1.0/schema)
- [Middleware source, activity type and user-action rewrite](https://github.com/ag-ui-protocol/ag-ui/blob/main/middlewares/a2ui-middleware/src/index.ts)
- [Middleware protocol selection](https://github.com/ag-ui-protocol/ag-ui/blob/main/middlewares/a2ui-middleware/src/protocol.ts)
- [Dojo A2UI sample](https://github.com/ag-ui-protocol/ag-ui/tree/main/apps/dojo/src/app/%5BintegrationId%5D/feature/a2ui_chat)
