# Onion fundamentals

Contents: [The idea](#the-idea) · [The rings](#the-rings) · [Ports and adapters](#ports-and-adapters) · [Onion vs Hexagonal vs Clean vs DDD](#onion-vs-hexagonal-vs-clean-vs-ddd) · [Vertical slices](#vertical-slices-rings-inside-each-module) · [When it is overkill](#when-it-is-overkill) · [Common failure modes](#common-failure-modes)

## The idea

Palermo's four tenets: [O1][O1c]
1. The application is built around an **independent object model** (the domain).
2. **Inner layers define interfaces**; outer layers implement them.
3. **Coupling points toward the center.**
4. The core can run **without the infrastructure**.

The database, the web framework and every SDK are *details* on the outside; the policy (what the product does) is inside and doesn't know they exist. [O1][K1][C1]

## The rings

| Ring | Contains | May import | Typical files |
|---|---|---|---|
| **Domain** | Value rules, pure functions, domain errors, **ports** | Only itself and types | `helpers.ts`, `domain/`, `ports.ts` |
| **Application** | Use cases: orchestrate domain and ports, own transactions | Domain | `service.ts`, executors |
| **Infrastructure** | Implementations of ports: DB, SDKs, filesystem, queue | Domain, Application interfaces | `repository.ts`, `adapters/*`, `db/*` |
| **Presentation** | Transport: routes, schemas at the edge, SSE, error mapping | Application (and Domain types) | `routes.ts`, `app.ts` |
| **Composition root** | Builds the object graph | Everything | `container.ts`, module registry |

Any outer layer may call any inner layer, never the reverse. [O2] Infrastructure and Presentation are both outside and **do not import each other**.

## Ports and adapters

- A **port** is an interface owned by the core, shaped by what the core needs, not by the vendor's API. [H2][H1]
- An **adapter** implements a port with a concrete tool. *Driving* adapters call the core (a route calls a service); *driven* adapters are called by the core through a port. [H1][H2]
- Wiring happens once, in the composition root, so tests can substitute fakes. [O1b]

## Onion vs Hexagonal vs Clean vs DDD

Same dependency rule, different vocabulary: [W1][O2][C1]
- **Hexagonal** (Cockburn): inside/outside; ports and adapters. [H1]
- **Onion** (Palermo): concentric layers, repository interfaces in the core. [O1]
- **Clean** (Martin): the Dependency Rule; simple data structures cross boundaries. [C1]
- **DDD** supplies what goes in the domain ring; it is not required to use the rings.

This skill uses Onion's rings and Hexagonal's port/adapter wording.

## Vertical slices: rings inside each module

A module can be a **vertical slice** that holds its own share of every ring:

```
modules/orders/
├── routes.ts        presentation
├── service.ts       application
├── repository.ts    infrastructure
├── helpers.ts       domain (pure mapping and rules)
└── constants.ts     domain constants
```
Shared inner pieces (ports, contracts, errors) and shared outer pieces (adapters, db) live outside the modules. Add a `domain/` subfolder only when the pure rules outgrow `helpers.ts`. [O2][B2]

## When it is overkill

- A route that reads one table and returns it: `routes → service → repository` is enough. [G1]
- A repository interface with one implementation and no fake adds indirection with no benefit. [G1][K1]
- Row-to-domain mappers pay off only when shapes differ or a column would leak. [G1][C1]

The rings keep change local and logic testable. Never break the **direction** of dependencies; it is free.

## Common failure modes

- **Leaky repository:** returns ORM rows everywhere. [O4]
- **Fat route:** parsing, queries, external sync and rules in one handler.
- **Service locator:** a service takes the whole container. [O1b]
- **Port shaped like the SDK.** [H2]
- **Anemic everything:** all logic in services, the domain ring empty. [O1]
- **Transport in exceptions:** domain code throwing HTTP statuses. Map in one place. [O4]
