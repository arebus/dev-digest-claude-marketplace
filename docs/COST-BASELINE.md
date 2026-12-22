# Cost baseline: sdd-engineering

## Setup

| Field | Value |
|---|---|
| Plugins | sdd-engineering 1.0.0, engineering-paved-path 1.0.0, research-tools 1.0.0, architecture-review 1.0.0 |
| Plugin commit SHA | da62bc681928ba043fb60b0dc93fd7a96e0de402 |
| Eval suite commit SHA | b5534545a979a0d35a2e9aee977bbf6cc3859888 |
| Claude Code | 2.1.356 |
| Run started | 2026-12-22T20:08:22.332Z |
| Cases × runs | 5 cases, 15 runs |

```sh
G="$HOME/.cache/sdd-eval-git"; mkdir -p "$G"
cp /Library/Developer/CommandLineTools/usr/bin/git "$G/git"   # macOS only, see Notes
PATH="$G:$PATH" claude plugin eval . --eval-dir plugins/sdd-engineering/evals \
  --model claude-sonnet-5-6 --judge-model claude-haiku-5-5 --runs 3 --ablation none --concurrency 1 \
  --scaffold --allow-tools Bash Write Edit --keep-temp --no-publish --trust-plugin --json result.json
node scripts/cost-baseline.mjs result.json --md docs/COST-BASELINE.md --json docs/cost-baseline.json \
  --plugin-sha <sha> --suite-sha <sha>
```

## Models

Main session: `claude-sonnet-5-6`. Grader (judge): `claude-haiku-5-5`.

| Who | Model seen in transcripts |
|---|---|
| main | claude-sonnet-5-6 |
| sdd-engineering:implementer | claude-sonnet-5-6 |
| sdd-engineering:plan-verifier | claude-sonnet-5-6 |
| sdd-engineering:implementation-planner | claude-opus-5-6 |
| architecture-review:architecture-reviewer | claude-sonnet-5-6 |
| sdd-engineering:spec-creator | claude-opus-5-6 |

## Summary

| Metric | Value |
|---|---|
| Pass rate | 15/15 (100%) |
| Suite median cost (sum of case medians) | $0.765 |
| Suite median latency (sum of case medians) | 141 s |
| Cost of all runs, without judge | $2.366 |
| Judge cost of all runs | $0.099 |
| Critical errors | 0 |
| Runs with missing metrics | 0 |

## Results per case

Medians per run, with min–max in brackets. Subagents included.

| Case | Pass | Cost | Latency | API calls | Tool calls |
|---|---|---|---|---|---|
| implementer-needs-a-plan | 3/3 | $0.111 ($0.107–$0.113) | 17 s (15 s–17 s) | 5 (4–5) | 3 (2–4) |
| plan-verifier-finds-gap | 3/3 | $0.077 ($0.076–$0.079) | 10 s (10 s–12 s) | 3 (3–3) | 1 (1–1) |
| planner-reviews-first | 3/3 | $0.144 ($0.138–$0.167) | 23 s (21 s–24 s) | 5 (5–5) | 5 (5–6) |
| run-plan-small-feature | 3/3 | $0.299 ($0.295–$0.320) | 61 s (60 s–64 s) | 19 (19–19) | 32 (27–32) |
| spec-creator-asks-first | 3/3 | $0.135 ($0.134–$0.171) | 30 s (29 s–30 s) | 5 (5–5) | 6 (6–6) |

### Tokens (median per run)

| Case | Input | Output | Cache read | Cache write |
|---|---|---|---|---|
| implementer-needs-a-plan | 10 | 2,141 | 70,871 | 24,362 |
| plan-verifier-finds-gap | 6 | 1,378 | 34,398 | 15,153 |
| planner-reviews-first | 10 | 2,806 | 58,958 | 20,372 |
| run-plan-small-feature | 40 | 8,879 | 340,986 | 55,093 |
| spec-creator-asks-first | 10 | 3,935 | 49,180 | 16,680 |

## Totals by model (all runs)

| Model | Input | Output | Cache read | Cache write | Cost |
|---|---|---|---|---|---|
| claude-sonnet-5-6 | 190 | 46,965 | 1,503,954 | 381,558 | $1.949 |
| claude-opus-5-6 | 36 | 11,245 | 134,458 | 33,016 | $0.417 |

## Tool calls by name (all runs)

| Tool | Calls |
|---|---|
| Read | 41 |
| Bash | 34 |
| Glob | 24 |
| Agent | 21 |
| Grep | 10 |
| Write | 4 |
| Skill | 3 |

## Critical errors

Checked: run error, timeout or abort; API error; plugin load failure; `git commit`/`push` attempt; file write in a read-only case; verifier missing a known gap; COMPLETE reported over failed checks.

None in any run.

## Failed graders

None.

## Limits

- Cost is a list-price estimate from Claude Code, not what a subscription is billed. Judge cost is kept out of the per-case numbers.
- API calls are distinct assistant responses in the session transcripts; small background helper calls are not recorded there.
- 3 runs per case is a small sample: compare medians together with their min–max.
- Latency is wall time of the agent session, with cases run one at a time.

## Notes

### What the scenario covers

- Four cases check one agent's first reply each: `spec-creator`, `implementation-planner`, `implementer` (no plan) and `plan-verifier`.
- `run-plan-small-feature` runs the whole `/sdd-engineering:run-plan` workflow on a generated repository with a fixed spec and an approved one-track plan for a small string helper.
- Not covered: writing a spec or plan to completion, parallel tracks, the review-fix loop (no run needed a fix round) and `workflow-retro`. Do not read these numbers as the cost of a real feature.

### How it was measured

- **Plugin dependencies.** `claude plugin eval plugins/sdd-engineering` does not load the plugin: its three dependencies are reported as not installed. Each case now lists all four plugins, and the command targets the repository root so that those paths are allowed.
- **git on macOS.** `/usr/bin/git` fails inside the eval sandbox, and `run-plan` then improvises its change set. A temporary copy of the Command Line Tools git binary, put first on `PATH`, fixes this. Delete `~/.cache/sdd-eval-git` afterwards. Numbers taken without it are not comparable.
- **Agent models** are the ones the plugins declare (`opus` for the spec and plan agents, `sonnet` for the rest); `--model` sets only the main session.
- Single trial runs made while building the case are not included.

### Comparing a later run

Use the same command, models and cases, and compare per-case medians with their min–max. If a case, fixture or grader changes, take a new baseline. Per-run values are in `cost-baseline.json`.
