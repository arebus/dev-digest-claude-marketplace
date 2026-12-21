# zod at the boundaries

Contents: [Principle](#principle) · [Where to parse](#where-to-parse) · [Shared contracts](#shared-contracts) · [Transport vs domain types](#transport-types-vs-domain-types) · [Anti-patterns](#anti-patterns)

This is about **where** parsing happens and **which types** cross which boundary, not the zod API.

## Principle

*Parse, don't validate.* Turn untrusted, loosely-typed input into a precise type **once, at the boundary**, and from then on pass the precise type; don't re-check it in every function ("shotgun parsing"). [Z2][Z1]

Corollary for rings: the **edge** (presentation and adapters) is where untrusted data arrives, so that's where schemas run. The **core** receives parsed values and trusts its types.

## Where to parse

| Boundary | Parse with | Notes |
|---|---|---|
| HTTP request (`params`, `body`, `querystring`) | zod in the route `schema` (`fastify-type-provider-zod`) | Failure is a 4xx before the handler. [Z3] |
| HTTP response | zod `response` schema | Failure is a server bug: log it, return a generic 500. |
| External API payloads, LLM output | zod in the **adapter** that reads them | The core never sees raw vendor JSON. |
| Environment/config | a config loader | Validate at boot, inject the result. |
| Database rows | usually not re-parsed | ORM types are trusted; parse only JSON columns whose shape the schema doesn't enforce. |

Inside services and domain code: no `schema.parse(...)` on data that already crossed a boundary.

## Shared contracts

If API schemas and types are shared with a client (a shared package or a vendored folder):
- A contract is **one schema, used twice**: the route schema and the type the client imports. No parallel hand-written interface. [Z1]
- Derive types with `z.infer`; compose with `.pick/.omit/.extend`.
- If the project keeps two copies of the contracts, compare them before changing one.
- Contracts hold types and schemas, not behaviour.

## Transport types vs domain types

For simple modules the contract type *is* the domain type. Introduce a separate domain or view type only when the HTTP shape differs from what the core wants, or the persisted row has columns the API must never expose.

Map in **one** place per direction: a pure `toOrderDto(row)` function, unit-testable, used by the service. Don't map inline in routes. [K2][G1][C1]

## Anti-patterns

- Hand-parsing `req.body` or casting `as Foo` instead of a route schema.
- Re-validating inside the service "for safety": the boundary is in the wrong place. [Z2]
- A second interface mirroring a zod-inferred type that then drifts.
- Reading vendor JSON in the core.
- `z.any()`/`z.unknown()` at the edge then casting later: validation skipped.
