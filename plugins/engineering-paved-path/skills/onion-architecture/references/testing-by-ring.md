# Testing by ring

Contents: [The mapping](#the-mapping) · [Domain](#domain-ring--pure-unit-tests) · [Application](#application-ring--fakes-through-the-container) · [Infrastructure](#infrastructure-ring--real-database) · [Presentation](#presentation-ring--appinject) · [Smells](#smells)

The point of the rings is cheap, fast tests at the center and a few realistic tests at the edge. Follow the project's own test naming and commands. [O1][K1]

## The mapping

| Ring | Test type | Needs |
|---|---|---|
| Domain (pure helpers, rules) | plain unit | nothing |
| Application (services, executors) | unit with fakes | container overrides |
| Infrastructure: repositories | integration | a real database (e.g. Testcontainers) |
| Infrastructure: adapters | unit against faked transport | no live network |
| Presentation (routes) | `app.inject` | app built with overrides |

Separate database-backed tests by name (for example `*.it.test.ts`) so the rest stay hermetic: no Docker, no network, no keys.

## Domain ring — pure unit tests

If a rule is pure, test it with plain objects: no container, no mocks, no async. These should be the most numerous tests. If you can't test a rule this way, it has leaked a dependency inward. [O1][K1]

## Application ring — fakes through the container

Build the service with fake ports and assert behaviour: calls made, errors translated, order of operations. Extend the shared fakes rather than writing ad-hoc stubs per test. If a service with real logic still needs a database, extract the logic into pure helpers or add a repository interface with a fake.

## Infrastructure ring — real database

Verify SQL, upserts, ordering and constraints against a real database; mocking the ORM only tests the mock. [TC1] One fixture per suite (container start is slow). Test tenant scoping explicitly: a row from another tenant must not be returned. Adapters get faked-transport tests; live-service tests stay out of the suite. [V1]

## Presentation ring — `app.inject`

Cover schema validation, status mapping, response shape and that the route calls the service. Don't re-test business rules here.

## Smells

- A "unit" test that boots the server or database to check one rule: the rule isn't pure.
- Mocking ORM chains.
- A service test needing six overrides: narrow the dependencies.
- An adapter test hitting the real API.
- A route test asserting domain math.
