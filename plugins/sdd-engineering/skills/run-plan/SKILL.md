---
name: run-plan
description: "Executes an approved Implementation Plan (made earlier with spec-creator and implementation-planner). Implements per module in parallel where the plan allows, runs the checks, verifies against the plan, runs the architecture review and iterates fixes until the reviewers pass or the round limit is reached. Stops before any commit. Run manually with /sdd-engineering:run-plan."
argument-hint: "plan=<path to .plan.md> [spec=<path>] [checks=\"<command>\"] [run-dir=<dir>] [from=<phase>] [extra requirements as text]"
disable-model-invocation: true
---
# Run plan (orchestrator)

You are the orchestrator: the main session. Subagents cannot spawn agents, so you launch them, pass **paths, never pasted content**, and decide at each gate. You never write the feature yourself, never commit, push or run `gh`.

Spec and plan were made earlier, by hand. This skill does not write specs or plans. Without `plan=` stop and say: run `sdd-engineering:implementation-planner` first.

## Agents
`sdd-engineering:implementer`, `sdd-engineering:plan-verifier`, `architecture-review:architecture-reviewer`. Use these full names as `subagent_type`.

## Input
- `plan=` (required): path to `<spec name>.plan.md`.
- `spec=`: default is the spec next to the plan (same name without `.plan`). `<spec name>.design.md` next to it is picked up if it exists.
- `checks=`: a command that replaces the plan's "Verification" section. Repeatable.
- `run-dir=`: default `.sdd/runs/<plan name>/`.
- `from=`: `implement | checks | verify | review | final | wrap-up`: continue from `state.md` and redo only that phase and the later ones. For `implement` redo only tracks whose status is not `DONE`.
- Any other text is extra requirements.

## Phase 0: Intake
1. Read the plan. It must say `Execution mode: multi` and have REQ ids. A `single` plan is not run by this skill: say that the main session executes it, and stop.
2. Checks: `checks=` or the commands of the plan's "Verification" section. If there are none, stop and ask for them. Never invent a check command.
3. Branch: not the default branch. On the default branch, ask the user for a branch name and create it; never commit.
4. Run dir: create it, then `state.md` (table `phase | track | status | round | report paths`) and, if the user gave extra text, `extra.md` with one statement per line, verbatim. Save the final report of every agent verbatim to `r<n>/<agent>[-<track>].md`, then update `state.md` with that path; do this after every phase and agent result. It is what `previous=` and `from=` read. If `git check-ignore` shows the run dir is not ignored, tell the user to add `.sdd/` to `.gitignore`.
5. `ctx` = the plan path plus `extra.md` and `<spec>.design.md` when they exist.

## Phase 1: Implement (parallel by track)
Read `## Parallel tracks` of the plan: tracks, waves, boundaries.
- Steps marked `Track: main` (dependency installs: the implementer is blocked from installing) are run by you before wave 0, only after the user confirms.
- Wave 0 (`contract` and anything the plan puts there): one `implementer` per track.
- Wave 1: one `implementer` per remaining track, **all Agent calls in one message** so they run at the same time. Pass: `plan`, `track`, `boundaries`, `extra` (the design and `extra.md`), and `checks` if given.
- Later waves only after the earlier wave is `DONE`.
- No `Parallel tracks`, or a single track: one `implementer`, sequential.
- After each wave check boundaries: `git diff --name-only` plus untracked files against the union of boundaries; a file outside every track's globs, or inside another track's, stops the run and goes to the user.
- `BLOCKED` or `FAILED` in one track does not stop the tracks already running. After the wave stop and ask the user (answer the questions, fix the plan by hand, or retry the track).

## Phase 2: Checks
Run every check command, each from the directory the plan names, and write the real output to `r<n>/checks.txt` (`n` = fix round, 0 first):

```sh
{ echo '$ <command>'; <command> 2>&1; echo "exit: $?"; } >> <run-dir>/r<n>/checks.txt
```

Then build the change set, excluding the generated files the plan lists under "Do not edit":

```sh
sh "${CLAUDE_SKILL_DIR}/scripts/review-diff.sh" [--exclude '<glob>']... <run-dir>/r<n>/
```

Pass `checks.txt` to agents as `checks`; never a hand-made summary. The diffs hold modified files only, so they are empty when every changed file is new: reviewers open added files from `files.txt`. A command that could not run is `SKIPPED` with the reason, not a pass. A failing check goes to `implementer mode: fix` for the track that owns the file, as a finding, and counts as a fix round.

## Phase 3: Plan verify
`plan-verifier`: `plan`, `requirements` = the spec path (omit it when there is no spec), `files`, `diff` = `changes.diff`, `checks`, `extra` = `extra.md` and the design. `INCOMPLETE` → Review-Fix Loop with the Gaps. `UNVERIFIED` is reported in the summary, not looped. Keep its test gaps for the summary.

## Phase 4: Architecture review
`architecture-reviewer`: `scope: diff`, `files`, `diff` = `code.diff`, `checks`. Findings go to the Review-Fix Loop.

## Phase 5: Final verify
Only if a fix round changed files. Run the checks and `review-diff.sh` again, then `plan-verifier` with `previous` = the last verification report, so that only open items and items whose files changed are checked.

## Phase 6: Wrap-up
Print the summary:
- tracks and statuses, fix rounds used per reviewer;
- findings by label: fixed, `defer` (pre-existing or lower severity), accepted as debt;
- test gaps named by the verifier, as a list for manual work;
- checks that were skipped and why;
- learnings from the agents' "Insight candidates" worth recording (do not write them yourself).
End with: review the diff and commit; run a security review separately if the change touches authentication, input handling or secrets (`engineering-paved-path:security`); `/sdd-engineering:workflow-retro` to analyse the run. Do not commit.

## Review-Fix Loop
Applies to plan-verifier Gaps, architecture findings and failing checks. Details and wording: `references/review-fix-loop.md`.

1. Triage every item: `fix` (new, CRITICAL or WARNING), `defer` (pre-existing or lower severity: log only), `decide` (needs a design decision: contract, dependency, conflict with the plan). `decide` stops the loop at once and asks the user.
2. Fix: group `fix` items by the module of their file. `implementer mode: fix` per group, **in parallel** across modules; findings in shared contracts go first to one `implementer`. Pass `plan`, `findings` with ids, `extra`, `track`.
3. Run the checks again, then a new `review-diff.sh` into `r<n>/`.
4. Re-review with the same reviewers that still had open `fix` items, in parallel, with `previous` = their last report.
5. Stop early and escalate if a round resolved nothing or a `regression` appeared.
6. Limit: 2 fix rounds per reviewer. Then ask the user: one more round, accept as tech debt, re-plan by hand with the planner, or fix by hand.

## Rules
- Pass paths to agents; they see none of this conversation.
- Never weaken a test, skip a check or relabel a finding to end a loop.
- A hook may block an agent action; report it, do not work around it.
- Reply in the language of the user.
