# Adapters and ports

Contents: [The pattern](#the-pattern) · [Typical ports](#typical-ports) · [Adding an integration](#adding-an-external-integration-checklist) · [Container and overrides](#container-and-overrides) · [Jobs and long-running work](#jobs-and-long-running-work) · [Cross-module access](#cross-module-access) · [Anti-patterns](#anti-patterns)

Names below (`container.ts`, `adapters/`, `ports.ts`) are a common layout; use the project's own.

## The pattern

```
service.ts ──uses──▶ Port (interface, inner ring)  ◀──implements── Adapter (adapters/<name>/, outer ring)
                                                                         │ imports the SDK
container.ts ── picks which Adapter instance satisfies the Port (real or override)
```
- **The port is owned by the core** and shaped by what the core needs. Name methods by intent (`listOpenPullRequests`, `sendReceipt`), return domain/contract types, never SDK types. [H1][H2][K1]
- **The adapter is the only file family that imports the SDK.** It translates vendor errors to the application's error types and parses untrusted payloads (zod) before returning. [Z2][O4]
- **The container is the only place that names concrete classes.** [O2][H2]

## Typical ports

| Port (interface) | Real adapter | Test fake |
|---|---|---|
| `PaymentGateway` | `adapters/payments/<vendor>.ts` | `FakePaymentGateway` (records calls) |
| `NotificationSink` | `adapters/slack/…`, `adapters/email/…` | `FakeNotificationSink` |
| `LLMProvider` | `adapters/llm/<vendor>.ts` | `FakeLLMProvider` (queued responses) |
| `SecretsProvider` | `adapters/secrets/…` | in-memory map |

## Adding an external integration (checklist)

1. **Define the port** in the inner ring: a small interface in the core's language (`NotificationSink.postSummary(summary)`), plus its input/output types.
2. **Write the adapter** in `adapters/<name>/…`: the only place importing the SDK. Read secrets through the project's secrets/config mechanism, not `process.env` scattered in code. Parse inbound data; wrap vendor errors.
3. **Add a fake** beside the other fakes so tests need no keys or network.
4. **Wire it in the container**: return the override if given, else construct the real adapter.
5. **Use it from a service** through the injected port, never `new VendorClient()`.
6. **Test**: application test with the fake (assert calls); adapter test against recorded or faked HTTP, not live.
7. Add timeouts and retries around flaky calls in the adapter or infrastructure layer, not in domain code.

## Container and overrides

The container holds config, the database handle, lazy adapter getters and shared repositories, and accepts an `overrides` object. Tests pass fakes through it, which is the whole reason the rings pay off: [O1b]

```ts
const app = await buildApp({ config, overrides: { notifications: new FakeNotificationSink() } });
const res = await app.inject({ method: 'POST', url: '/orders', payload });
```

A service that takes the **whole container** is a service locator: convenient, but the application ring then reaches every concrete adapter. For new code declare the narrow dependencies (`Pick<Container, 'notifications' | 'ordersRepo'>` or constructor parameters typed with ports). [O1b]

## Jobs and long-running work

- A job runner or queue is **infrastructure**. Services enqueue through it; handlers call **services**, not the other way round.
- Long use cases are application-ring orchestrators: they call ports and repositories, publish progress to a bus and persist. They must not reach for the web framework; accept a logger interface.
- Streaming (SSE, websockets) is presentation; the use case only publishes events.

## Cross-module access

One module must not import another module's internals. Expose a facade (an interface) or a shared repository through the container, and import only its type. Watch for barrel files that re-export a module's repository and routes along with its facade: the rule is the facade, not whatever the barrel exposes.

## Anti-patterns

- An SDK import or `new VendorClient()` outside `adapters/` and the container.
- A port that mirrors the SDK (`getVendorPaginatedResponse`): swapping vendors would change the core.
- `process.env.X` in a service or adapter.
- `adapters/*` importing from `modules/*` (wrong direction). Move the shared constant down.
- A new adapter without a fake or override: untestable without keys.
- Real network or LLM calls in tests.
