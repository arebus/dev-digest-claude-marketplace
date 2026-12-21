---
name: onion-architecture
description: "Onion Architecture for a TypeScript backend (Fastify + zod + Drizzle + adapters): which layer code belongs in and which way imports may point. Use whenever the user adds or changes a server module/feature; asks where logic, a query, a validation, an SDK call or a constant should go on the backend; writes or reviews a route, service, repository or adapter; sees Drizzle/`db/schema`/Fastify/Octokit/OpenAI imports outside their layer; adds an external integration; or asks to review backend code for layering, coupling or testability. Trigger even if the user never says 'onion' or 'architecture' (e.g. 'where do I put this query', 'can the service call drizzle', 'add a Slack notifier', 'this route is getting fat'). Layering and dependency direction only — Fastify API details and security have their own skills."
metadata:
  version: 2.0.0
---

# Onion Architecture (backend)

Answers: **"which ring does this code belong in, and what may it import?"**
Version 2.0.0 · sources and changelog: [README.md](README.md) · IDs like `[O1]` resolve there.

## Scope — and what to use instead

| Question | Use |
|---|---|
| Which layer / who may import whom / how to test each layer | **this skill** |
| Fastify plugins, hooks, schemas, serialization, perf | `fastify-best-practices` |
| AuthN/Z, injection, secrets | `security` |
| Client-side structure | `frontend-ui-architecture` |

## Before you apply it

Paths and names below are a common layout, not a requirement. Read the project's `CLAUDE.md` and architecture docs first: they name the real folders, the composition root, the shared contracts and the known violations. Project rules win over this skill.

## The one rule

**Source-code dependencies point inward.** Inner rings know nothing about outer rings; the application core runs without the database, the web framework or any SDK. [O1][O2][C1]

```
        ┌───────────────────────────────────────────────┐
        │ Presentation   routes.ts · _shared/ · app.ts   │  Fastify, zod, HTTP codes, SSE
        │ ┌───────────────────────────────────────────┐ │
        │ │ Infrastructure  repository.ts · adapters/ │ │  Drizzle, vendor SDKs, filesystem, queue
        │ │ ┌───────────────────────────────────────┐ │ │
        │ │ │ Application   service.ts · executors  │ │ │  use cases, transactions, orchestration
        │ │ │ ┌───────────────────────────────────┐ │ │ │
        │ │ │ │ Domain  helpers.ts · domain/ ·    │ │ │ │  pure rules, types, ports (interfaces),
        │ │ │ │ ports.ts (interfaces)             │ │ │ │  domain errors
        │ │ │ └───────────────────────────────────┘ │ │ │
        │ │ └───────────────────────────────────────┘ │ │
        │ └───────────────────────────────────────────┘ │
        └───────────────────────────────────────────────┘
   Composition root (e.g. container.ts, modules/index.ts) may import every ring — it wires them.
```
Presentation and Infrastructure sit side by side on the outside: both depend inward, neither depends on the other. Each module is a **vertical slice** (`modules/<name>/`) containing its own share of every ring. [H2][O2]

## Why it matters here

Every external system (database, third-party API, LLM, disk, queue) is slow, flaky or paid, and the product should be testable with fakes and no keys. Keeping those at the edge is what makes overriding them in tests possible. When a rule is unclear, ask: *could this code run in a unit test with no Docker, no network and no Fastify?* If not, it belongs in an outer ring. [O1][H1]

## Step 1 — Place it: decision flow (first "yes" wins)

1. **HTTP concern?** (route path, zod params/body, status code, headers, streaming/SSE, reading `req`) → `routes.ts`.
2. **Talks to an external system or the database?** SQL/Drizzle → `repository.ts`. Third-party API, LLM, disk, queue → an **adapter** behind a **port** (`adapters/<name>/`).
3. **Orchestrates a use case?** (call repository + ports, in order, inside a transaction, emit events) → `service.ts` (or a dedicated executor for long-running work).
4. **Pure rule/calculation/mapping?** (no `await` on I/O, no `Container`, no `db`, no `process.env`) → `domain/` or `helpers.ts`.
5. **A fixed value?** → `constants.ts` in the module.
6. **Wiring?** (which concrete class implements which port) → the composition root (`container.ts`).
7. **Used by several modules?** → a facade/port the container hands out (see rule 10), not a deep import.

## Core rules

1. **Imports point inward; verify with the import list, not intent.** If a file imports from a ring outside its own (other than the composition root), it is wrong. [O1][O2][O3]
2. **Routes only translate.** Parse with zod (`params`/`body`), resolve the request context (user, tenant), call **one** service method, map the result or error. No Drizzle, no business rules, no SDKs. [F2][Z3][B2]
3. **Services own the use case and the transaction boundary, and import no infrastructure.** Never `drizzle-orm`, `db/schema`, `fastify`, or a vendor SDK in a service. Open the transaction here and pass it down. [O3][S1][D2]
4. **Domain code is pure.** It imports only types and other pure code — not `Container`, `db`, env, logger or clock singletons (inject time/random if needed). [O1][O4]
5. **Repositories are the only code that knows tables.** Drizzle types (`$inferSelect` rows, `t.*`) stop at the repository boundary; return module-owned types once a row shape would otherwise leak upward. [O1][D3][C1]
6. **External systems = port + adapter + container.** The interface lives in the inner ring, the implementation in `adapters/`, the choice in the composition root. Design ports around what the core needs, not the vendor's API. [H1][H2][K1]
7. **Parse once at the edge, trust types inside.** zod at routes (and when reading untrusted external data in adapters). Do not re-validate in the domain. [Z1][Z2]
8. **Errors carry meaning, not transport.** Inner rings throw domain/app errors; one handler (`app.ts`) maps them to the HTTP envelope. Don't leak ORM or SDK exceptions upward — translate in the repository/adapter. [O4][O1]
9. **Only the composition root sees everything.** the container and the module registry may import all rings; nothing else may. [O2][H2]
10. **Modules talk through facades.** Another module's internals are off-limits; use its facade/port via the container, never its repository. [H2]
11. **Test each ring at its own level.** Domain: plain unit. Application: fakes injected through the container. Infrastructure: `*.it.test.ts` with a real Postgres. Presentation: `app.inject`. [TC1][V1]
12. **Right-size it.** Thin CRUD is `routes → service → repository` and needs no `domain/` or `ports.ts`. Add a ring's worth of structure when logic or a second implementation appears, not before. [G1][K1]

Repository interfaces (`ports.ts`) are **optional**: add one only when a service needs a fake in a unit test, or when two implementations exist. Rules 3 and 5 hold either way.

## Where sources differ (decide, don't average)

- **Strict repo interfaces everywhere vs pragmatic.** Palermo/Jansen put every repository behind a core interface; Sairyss notes the boilerplate may be overkill for data-centric apps. *Default here: pragmatic (rule 12).* [O1][R1][G1]
- **Transaction handling.** Sentry passes an optional `tx` down; Allegro hides it behind an application-owned `Transactions` interface. *Default here: service opens `db.transaction`, passes `tx` to repositories; wrap in an interface only if the service must stay Drizzle-free in tests.* [S1][O3][D2]
- **"Onion" vs Hexagonal vs Clean.** Same dependency rule with different vocabulary; Onion adds explicit inner DDD layers. We use Onion's rings with Hexagonal's port/adapter wording. [O2][H1][C1]

## Step 2 — Read next (only what the question needs)

| If the question is about… | Open |
|---|---|
| What the rings are, how Onion relates to Hexagonal/Clean/DDD, when it is overkill | [references/onion-fundamentals.md](references/onion-fundamentals.md) |
| Routes, plugins, zod at the edge, error handler, request context, SSE | [references/fastify-presentation.md](references/fastify-presentation.md) |
| Where to validate, shared contracts, transport vs domain types | [references/zod-boundaries.md](references/zod-boundaries.md) |
| Repositories, row mapping, transactions, tenant scoping, migrations | [references/drizzle-infrastructure.md](references/drizzle-infrastructure.md) |
| Ports/adapters, mocks, container overrides, jobs/queue | [references/adapters-and-ports.md](references/adapters-and-ports.md) |
| Which test goes where | [references/testing-by-ring.md](references/testing-by-ring.md) |
| Import rules as lint, review checklist for diffs | [references/enforcement.md](references/enforcement.md) |
| Before/after code | [examples.md](examples.md) |

## Step 3 — Review checklist (use on a diff)

- [ ] No `drizzle-orm`, `db/schema`, `db/client` import in `routes.ts`, `service.ts`, `helpers.ts` or `domain/`.
- [ ] No `fastify`, `req`, `reply` or HTTP status in services/domain.
- [ ] No vendor SDK (payment, LLM, VCS, messaging clients) outside `adapters/`.
- [ ] Adapters import only ports and shared types, never a `modules/*` file; services depend on the port type, not on a concrete adapter class.
- [ ] No Drizzle row (`$inferSelect`, `*Row`) returned from a route or put in a shared API contract; responses go through a DTO mapper.
- [ ] Each route: zod schema, one service call, no rules inline.
- [ ] Each new external dependency has a port, an adapter, a container entry and a fake/override.
- [ ] Pure logic is in a function with a unit test that needs no container, and gets time, randomness and config as arguments (no `new Date()`, `Date.now()` or `process.env` inside).
- [ ] Input parsed by the route schema is not parsed again in the service or domain.
- [ ] New services take the narrow dependencies they use (a repository, a port getter), not the whole `Container`. Copying a known violation into new code makes it a new violation.
- [ ] Transaction opened in the service; repositories accept an optional `tx`.
- [ ] Errors thrown are domain/app errors; the status mapping stays in `app.ts`.
- [ ] In multi-tenant apps every query is scoped by the tenant id passed down from the request context.
- [ ] Other modules are used via facade/container, not by importing their files.
- [ ] No structure added "for later" (empty `domain/`, a repository interface with one impl and no fake).

## Gotchas

- **Don't refactor existing violations unasked.** If the project lists known violations, treat them as pre-existing debt; fix them only when the task already touches that code, and keep the diff scoped.
- Project rules win over the textbook (`CLAUDE.md`, architecture docs).
- Generated files (migrations, generated clients) are never edited by hand.
- If contracts are duplicated between packages, compare the copies before changing one.
