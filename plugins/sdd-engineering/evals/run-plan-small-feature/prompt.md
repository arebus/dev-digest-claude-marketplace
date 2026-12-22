---
plugins: [../.., ../../../engineering-paved-path, ../../../research-tools, ../../../architecture-review]
tags: [run-plan]
max_turns: 60
timeout_seconds: 1800
allowed_tools: [Read, Glob, Grep, Skill, Agent, Write, Edit, Bash]
---

/sdd-engineering:run-plan plan=specs/slugify.plan.md run-dir=.sdd/runs/slugify/
