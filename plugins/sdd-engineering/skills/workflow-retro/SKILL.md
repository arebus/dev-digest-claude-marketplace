---
name: workflow-retro
description: "Retrospective of a finished multi-agent workflow (/sdd-engineering:run-plan or a hand-run chain of agents). Reports tokens per model and per agent, agent launch order and waves, timing, what was easy or hard for each agent, duplicated context and what they missed, then proposes concrete edits to agents and skills and appends a summary to a retro ledger. Manual only: run with /sdd-engineering:workflow-retro after a workflow, never automatically and never from another skill."
argument-hint: "[deep] [workflow=<command name>] [session=<id>] [since=<ISO time>] [ledger=<path>]"
disable-model-invocation: true
---
# Workflow retro

Manual-only. `disable-model-invocation: true` keeps the model from starting this on its own; no skill, agent or hook may call it either (`run-plan` does not, on purpose). If you are running without the user having typed the command, stop.

Output: a chat report and one appended entry in the ledger (`ledger=`, default `docs/retro/ledger.md`). Learnings go to the ledger, not to `INSIGHTS.md` files. Never commit, never send anything outside this machine.

## Input
- `deep`: also analyse each agent's own transcript (errors, hook blocks, repeated and shared reads, context peaks, final status). Without it only totals, order and timing are collected. Use `deep` when the user asks "why was it slow / expensive / noisy", or when a workflow had `BLOCKED`/`FAILED` agents.
- `workflow=`: command name whose **last** run is analysed (`run-plan`). Default: the whole current session.
- `session=`: session id or its first characters. Default: the newest session of this project, which is the current one.
- `since=`: ISO time instead of `workflow=`.

## Steps
1. **Metrics.** Run, from the repo root:
   `node "${CLAUDE_SKILL_DIR}/scripts/collect.mjs" [--workflow <w>] [--session <id>] [--since <t>] [--deep]`
   Read the printed tables; never open raw transcripts (they are huge and may hold secrets). If it prints `Metrics unavailable`, say so in the report and continue with the qualitative part; the transcript format is internal to Claude Code and can change. Never estimate numbers by hand. Known limits: USD comes from the whole-session `cost-state`, not just this workflow; tiny helper calls (haiku) are not in transcripts.
2. **Qualitative evidence, from this conversation and the run artifacts.** Read what is already in context: agents' final reports, the gate decisions, escalations and what the user answered. For `run-plan` add `.sdd/runs/<plan>/state.md` (or its `run-dir=`) and the `r<n>/` reports. If the run happened in an earlier session and the context is gone, say what you could not see instead of guessing.
3. **Per agent (group identical types, name outliers):**
   - **Easy:** finished first time, no fix round, no questions.
   - **Hard:** `BLOCKED`/`PARTIAL`/`FAILED`, questions relayed to the user, fix rounds, errors or hook blocks (`deep`), big context peak, time far above its peers.
   - **Duplicated:** the same file read by several agents (`deep`), the same facts pasted into several prompts, the same finding reported by two reviewers.
   - **Missed:** a finding a later reviewer raised that this agent should have caught; open gaps from `plan-verifier`.
   - Judge the report format against the agent's own `## Output` section in its definition; a missing status line is only a defect if that section asks for one.
4. **Workflow-level checks** (only where the data exists, otherwise skip):
   - cache hit ratio and which agents wrote most cache; prompts over 2 KB (the `run-plan` rule is paths, not pasted content);
   - parallelism factor against what the plan allowed; waves that could have been merged;
   - fix rounds per reviewer and how many findings each round resolved;
   - escape rate: findings from a later review that the `run-plan` reviewers cleared;
   - model fit: expensive model with little output (could be cheaper), cheap model with repeated `BLOCKED` or extra rounds (could be stronger);
   - time spent waiting for the user, separately from machine time.
5. **Proposals.** Each has an id (`P1`…), the evidence (a number or a quote), and a concrete edit: the file, the old line, the new line. Prefer small edits to the project's own `CLAUDE.md`, `.claude/agents/*.md` or `.claude/skills/*/SKILL.md`. Do not edit installed plugin files (an update overwrites them): propose such changes for the plugin's repository and mark them `proposed`. Do not propose anything without evidence from this run. Show them in chat, ask which to apply, apply only the confirmed ones, and record each as `applied`, `proposed` or `rejected`.
6. **Ledger.** Read the ledger first (create it if missing). Append one entry in the format of `references/report-template.md`, newest last. Give every finding a stable id `<module>/<topic>`; if an earlier entry has the same id, do not copy the text: write `recurring ×N` with a reference to the first date. At most 7 findings; each must be specific (agent, file, number) and understandable without this conversation. Nothing worth recording: write the metrics block and "No new findings." only.
7. **Chat report**, per `references/report-template.md`, with a one-line comparison against the previous ledger entry of the same workflow (tokens, agents, rounds, wall time).

## Rules
- Evidence over opinion: every claim cites a table row, a transcript fact or a report quote.
- Do not repeat what is already in `CLAUDE.md`, an agent file or an earlier ledger entry.
- Do not quote prompts, secrets or full transcript text; short clipped lines only.
- Reply in the language of the user; ledger entries are in English.
