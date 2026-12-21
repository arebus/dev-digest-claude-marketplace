# architecture-review

One agent, `architecture-review:architecture-reviewer`: a read-only check of layer boundaries and import direction in a change set or a module. Every finding is quoted with `file:line`. It applies the two architecture skills of `engineering-paved-path`, which is installed automatically as a dependency.

```
/plugin install architecture-review@dev-digest-claude-marketplace
```

```
Use architecture-review:architecture-reviewer with scope: diff
Use architecture-review:architecture-reviewer with scope: module:src/modules/orders
```

A `PreToolUse` hook limits this agent (and only this agent) to read-only git, dependency-cruiser without a config, `ls` and `wc`. It needs `jq`; without it every guarded call of this agent is blocked. It is a guard rail against mistakes, not a sandbox.
