# research-tools

One agent, `research-tools:researcher`. It answers **one** concrete question from the repository (code, docs, git history) or from external sources, and returns conclusions with evidence, links and an explicit "not found" list. If the question is vague it asks first, or runs a short interview (`mode: interview`); Claude relays the questions to you.

```
/plugin install research-tools@dev-digest-claude-marketplace
```

```
Use research-tools:researcher: how does authentication reach the request handlers in this repo?
```

It never edits files. That is enforced by its tool list (no Edit or Write) and its instructions; its `Bash` use (`git log`, `ls`, `wc`) is a rule it follows, not a sandbox.
