# Review-Fix Loop: details

Used by `run-plan` after `plan-verifier` and `architecture-reviewer`.

## Triage table

| Source | `fix` | `defer` | `decide` |
|---|---|---|---|
| plan-verifier | `partial`, `missing`, `violated` | `cannot-verify` (listed in the summary) | the plan itself is wrong or contradicts the code |
| architecture-reviewer | `new` and CRITICAL or WARNING | `pre-existing`, SUGGESTION | the fix changes a contract, a port, a module facade or adds a dependency |

The orchestrator may not turn a `fix` into `defer` to end the loop; the only way out is the user's answer.

## Round

```
review r0 → triage → [ fix → checks → review-diff r<n> → re-review with previous ] x2 → PASS | escalate
```

- Reviewers run again only if they still had open `fix` items. One that passed is not run again, unless a later fix touched files it reported on.
- Re-review output: `Previous findings` table (`resolved | still-open`) plus any `regression`.
- A round counts as spent even if the checks fail after the fix.

## Early stop

Escalate before the limit when:
- no earlier finding became `resolved` in a round;
- a `regression` appeared in a rule or file that was clean before;
- the same finding id is `still-open` after a fix that claimed it.

## Escalation message

Ask once, with the open items (id, file:line, one line each):

1. One more round (only if rounds are not exhausted by early stop).
2. Accept as tech debt: record the ids in `state.md` and the final summary.
3. Re-plan: the user runs `implementation-planner` again with these findings; `run-plan from=implement` continues.
4. Fix by hand; then `run-plan from=review`.

## Parallel fix groups

Group by module (the track that owns the file). A finding in a shared contract is fixed first by one `implementer` (every copy), because the other groups depend on it. Two groups never share a file; if two findings need the same file, put them in one group.
