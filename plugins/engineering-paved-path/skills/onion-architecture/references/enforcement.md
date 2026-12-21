# Enforcement

Contents: [Why enforce](#why-enforce) · [Tools](#tools) · [Proposed dependency-cruiser rules](#proposed-dependency-cruiser-rules-not-applied) · [Baseline strategy](#baseline-strategy) · [Agent review procedure](#agent-review-procedure-without-tooling) · [Review checklist](#review-checklist)

**This skill ships no tooling and changes no project config.** What follows is a proposal for a team decision, plus a manual procedure agents can use today. If the project already has boundary rules, use those.

## Why enforce

TypeScript has no built-in way to stop one folder importing another, so layering rules decay unless a tool or a reviewer checks them. [R2][E1]

## Tools

- **dependency-cruiser**: validates the import graph against `forbidden` rules and supports a baseline for existing violations. [E1][E1b]
- **eslint-plugin-boundaries**: element types and allowed dependencies, with editor feedback. Check the current docs: the config format changed between major versions. [E3]
- **fresh-onion**: a purpose-built Onion import linter; the package is unverified here. [R2]

Use what the project already has. Otherwise dependency-cruiser is a reasonable default.

## Proposed dependency-cruiser rules (not applied)

Sketch for a `.dependency-cruiser.cjs` in the backend package. **Verify the exact syntax against the rules reference [E1b] before applying**; regexes are written against `src/` paths.

```js
module.exports = {
  forbidden: [
    {
      name: 'no-db-in-routes-services-domain',
      comment: 'Presentation/application/domain must not touch Drizzle or db/schema — use a repository.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/(routes|service|helpers)\\.ts$' },
      to: { path: ['^node_modules/drizzle-orm', '^src/db/(schema|client)'] },
    },
    {
      name: 'no-fastify-in-service-domain',
      comment: 'Services and pure helpers must not know the web framework.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/(service|helpers|constants)\\.ts$' },
      to: { path: '^node_modules/fastify' },
    },
    {
      name: 'sdks-only-in-adapters',
      comment: 'Vendor SDKs are infrastructure; reach them through a port.',
      severity: 'error',
      from: { path: '^src/(modules|platform)/', pathNot: 'container\\.ts$' },
      to: { path: '^node_modules/(octokit|openai|@anthropic-ai|stripe|@slack)' },
    },
    {
      name: 'adapters-not-from-modules',
      comment: 'Infrastructure must not depend on feature modules (wrong direction).',
      severity: 'error',
      from: { path: '^src/adapters/' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'no-cross-module-internals',
      comment: 'Modules talk through facades/the container, not each other’s files.',
      severity: 'warn',
      from: { path: '^src/modules/([^/]+)/' },
      to: { path: '^src/modules/([^/]+)/', pathNot: ['^src/modules/$1/', '^src/modules/_shared/', '/(types|index)\\.ts$'] },
    },
  ],
  options: { tsConfig: { fileName: 'tsconfig.json' }, doNotFollow: { path: 'node_modules' } },
};
```
Notes: The container is the composition root and is deliberately exempt from the boundaries it wires. The module registry likewise imports every module. Presentation-only helpers (`_shared/context.ts`) may import `fastify`.

Run idea (not wired): `pnpm exec depcruise src --config .dependency-cruiser.cjs`, exposed as a `lint:arch` script.

## Baseline strategy

Existing code may already violate these rules. Record the known violations as a baseline (`--ignore-known`; verify flags in [E1]) so only **new** violations fail, or start new rules at `warn`.

## Agent review procedure (without tooling)

1. For every touched file, list its imports.
2. Classify the file: presentation, application, infrastructure, domain or composition root (table in `onion-fundamentals.md`).
3. Flag any import that points outward, except in the composition root.
4. Grep the touched non-infrastructure files for ORM, schema, web framework, vendor SDK imports and `process.env`.
5. Check that each new external dependency has a port, an adapter, a fake, a container entry and an override.
6. Report violations as **new** (introduced by this diff) or **pre-existing**; don't fail a diff for old debt.

## Review checklist

See `SKILL.md` Step 3.
