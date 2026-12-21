# sdd-engineering

Spec Driven Development for Claude Code: agree on **what** to build (spec), then **how** (plan), then let agents build it and check it against what was agreed.

## Install

```
/plugin marketplace add arebus/dev-digest-claude-marketplace
/plugin install sdd-engineering@dev-digest-claude-marketplace
```

The three dependencies are installed with it:

| Plugin | Gives |
|---|---|
| [`engineering-paved-path`](../engineering-paved-path/README.md) | React, Next.js, Fastify, architecture, testing and security skills |
| [`research-tools`](../research-tools/README.md) | `researcher` agent |
| [`architecture-review`](../architecture-review/README.md) | `architecture-reviewer` agent |

You also need `git` and `jq`.

## How it works together

```
      (optional) research-tools:researcher ── facts, with evidence
                          │
                          ▼
   spec-creator ── questions ⇄ you ──► specs/<date>-<name>.md          you approve
                          │
                          ▼
   implementation-planner ── REVIEW ⇄ you ──► <name>.plan.md           you approve
                          │
                          ▼
   /sdd-engineering:run-plan   (new chat)
       implementer × tracks ──► checks ──► plan-verifier ──► architecture-reviewer
              ▲                                                    │
              └──────────── fix loop, at most 2 rounds ◄───────────┘
                          │
                          ▼
                 you review and commit
                          │
                          ▼
   /sdd-engineering:workflow-retro ──► docs/retro/ledger.md
```

Spec and plan are made by hand, one agent at a time, with your approval between them. `run-plan` automates only the implementation half. Agents do not see your conversation: they pass work to each other through files.

## Walkthrough

1. **Spec.**
   > Use sdd-engineering:spec-creator with feature: "export orders as CSV"

   It returns `SPEC QUESTIONS` (up to 3 rounds). Answer them; Claude sends the answers back to the same agent. The spec is written with status `draft`. To approve: "approve the spec".
2. **Plan.**
   > Use sdd-engineering:implementation-planner with specs/2026-01-15-orders-export.md

   It returns a `REVIEW` with requirements, questions and recommendations, and asks **single-agent** or **multi-agent**. After your answers it writes `<spec name>.plan.md`. Read it: it is the contract for everything that follows.
3. **Build** (multi-agent plan, new chat).
   > /sdd-engineering:run-plan plan=specs/2026-01-15-orders-export.plan.md

   For a single-agent plan, ask Claude to execute it.
4. **Commit** yourself. Nothing here commits or pushes.
5. **Learn.**
   > /sdd-engineering:workflow-retro deep

## Components

| Component | Reads | Writes | Returns |
|---|---|---|---|
| `spec-creator` (opus) | project docs, code, designs | `specs/*.md` | questions, then a Spec Report |
| `implementation-planner` (opus) | spec, code, skills | `specs/*.plan.md` | `REVIEW`, then the plan |
| `implementer` (sonnet) | plan, skills, code | code and tests | Implementation Report |
| `plan-verifier` (sonnet) | plan, diff, check output | nothing | `COMPLETE / INCOMPLETE / UNVERIFIED / BLOCKED` |
| `run-plan` | plan, agent reports | `.sdd/runs/<plan>/` | summary |
| `workflow-retro` | local session transcripts | the ledger | metrics and proposals |

## run-plan

```
/sdd-engineering:run-plan plan=<path> [spec=<path>] [checks="<command>"] [run-dir=<dir>] [from=<phase>] [extra requirements]
```

- **Checks** are the commands in the plan's "Verification" section, or `checks=`. With neither, the run stops and asks.
- **Run files** (state, diffs, check output) go to `.sdd/runs/<plan>/`. Add `.sdd/` to your `.gitignore`.
- **Resume** with `from=implement|checks|verify|review|final|wrap-up`.
- It refuses the default branch and asks you for a branch name.

## workflow-retro

```
/sdd-engineering:workflow-retro [deep] [workflow=run-plan] [session=<id>] [since=<ISO time>] [ledger=<path>]
```

It reads Claude Code transcripts on your machine; nothing is sent anywhere. The transcript format is internal to Claude Code, so metrics may stop working after an update.

## What the hooks block

| Agent | Blocked |
|---|---|
| `spec-creator` | writing anything but `.md` directly in a `specs/` folder; plans |
| `implementation-planner` | writing anything but `specs/*.plan.md` |
| `implementer` | git commands that change history or discard work, `gh`, installing dependencies, env files, lockfiles |

The hooks apply only to these agents, never to your main session. They are guard rails against mistakes, not a sandbox.

## Project setup

Nothing is required. The agents read `CLAUDE.md`, `INSIGHTS.md`, `docs/` and `specs/` when they exist; the more your `CLAUDE.md` says about modules, commands and generated files, the better the plans.

## Not included

No security review and no test-writing agent. Run a security review yourself for changes to authentication, input handling or secrets.

## Development

`claude plugin eval plugins/sdd-engineering` runs the eval cases (real model calls, so it costs tokens). Origin: the workflow of [arebus/dev-digest](https://github.com/arebus/dev-digest) (MIT).
