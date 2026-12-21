# dev-digest-claude-marketplace

A [Claude Code](https://code.claude.com) plugin marketplace. Plugins live in `plugins/` (none yet).

## Install

```
/plugin marketplace add arebus/dev-digest-claude-marketplace
/plugin install <plugin>@dev-digest-claude-marketplace
```

Third-party marketplaces don't auto-update by default; enable it under `/plugin` > Marketplaces, or run `/plugin marketplace update dev-digest-claude-marketplace`.

### Team setup

Commit this to a project's `.claude/settings.json` so teammates are prompted to install:

```json
{
  "extraKnownMarketplaces": {
    "dev-digest-claude-marketplace": {
      "source": { "source": "github", "repo": "arebus/dev-digest-claude-marketplace" }
    }
  },
  "enabledPlugins": {
    "<plugin>@dev-digest-claude-marketplace": true
  }
}
```

## Adding a plugin

1. Create the plugin folder:

   ```
   plugins/my-plugin/
   ├── .claude-plugin/plugin.json   # only the manifest goes in .claude-plugin/
   ├── skills/<name>/SKILL.md       # preferred over commands/
   ├── agents/  hooks/hooks.json  .mcp.json  (optional)
   ```

2. `plugin.json`:

   ```json
   {
     "name": "my-plugin",
     "version": "0.1.0",
     "description": "What it does",
     "author": { "name": "arebus" },
     "license": "MIT"
   }
   ```

3. Add an entry to `.claude-plugin/marketplace.json` (the `name` must match `plugin.json`; with `pluginRoot` set, `source` can be `"./plugins/my-plugin"` or just `"my-plugin"`):

   ```json
   { "name": "my-plugin", "source": "./plugins/my-plugin", "description": "What it does", "category": "productivity" }
   ```

4. Validate: `claude plugin validate --strict .` (CI runs this on every push; `--strict` is only enforced once the marketplace lists a plugin, since an empty list is a warning).

### Rules and gotchas

- Set `version` in `plugin.json` only, and **bump it on every release**; otherwise users don't receive updates.
- Plugins are copied to a cache on install, so they can only use files inside their own folder. Use `${CLAUDE_PLUGIN_ROOT}` for bundled files and `${CLAUDE_PLUGIN_DATA}` for state that survives updates.
- Relative `source` paths start with `./` and can't contain `..`.
- A `CLAUDE.md` in a plugin is not loaded; put instructions in a skill.
- Plugin names must not start with `claude-` or `anthropic-`.
- Unknown JSON keys are silently ignored at load, so typos only show up in `validate`.
