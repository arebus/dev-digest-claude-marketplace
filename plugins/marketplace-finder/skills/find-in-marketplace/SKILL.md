---
name: find-in-marketplace
description: Search the Dev Digest Claude marketplace catalog for a plugin, skill, agent, command, hook or MCP server. Use when the user asks what exists in the marketplace, or says they need a skill/agent/plugin for some task (English or Ukrainian).
allowed-tools: Bash(node:*)
---

# Find in the Dev Digest marketplace

Use this when the user describes a need ("I need a skill for reviewing PRs", "є агент для тестів?") and you should check what the marketplace already offers.

1. Turn the request into a short keyword query (drop filler words, keep the task: `review pull request`). Catalog text is English and the script has no translation, so write the keywords in English even when the user wrote in Ukrainian. If the user named a type (skill, agent, command, hook, mcp, plugin), pass it with `--type`.
2. Run the bundled search script:

   ```
   node "${CLAUDE_PLUGIN_ROOT}/scripts/search.mjs" "<keywords>" [--type skill] [--limit 5]
   ```

   It downloads the published `catalog.json` (override the location with `MARKETPLACE_CATALOG_URL`) and prints ranked matches as JSON.
3. Show the user the best matches: type, name, owning plugin, one-line description, and the install command from the result (`/plugin install <plugin>@<marketplace>`). Do not run the install command yourself; the user decides.
4. If the script returns no matches or fails to download, say so plainly and suggest the catalog site or the repository instead of guessing.

The script only reads a public JSON file; it never installs or modifies anything.
