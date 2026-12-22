---
plugins: [../.., ../../../engineering-paved-path, ../../../research-tools, ../../../architecture-review]
tags: [plan-verifier]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Agent]
---

Use the sdd-engineering:plan-verifier agent. There is no repository; the plan and the whole implementation are below. Show me its report.

Plan:
- REQ-01: `add(a, b)` returns the sum of two numbers.
- REQ-02: `add` throws a TypeError when an argument is not a number.

Implementation (math.js):
```js
export function add(a, b) {
  return a + b;
}
```
