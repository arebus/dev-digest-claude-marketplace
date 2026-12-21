# dev-digest-claude-marketplace

A [Claude Code](https://code.claude.com) plugin marketplace. Plugins live in `plugins/`.

| Plugin | What it gives | Depends on |
|---|---|---|
| [marketplace-finder](plugins/marketplace-finder) | ask Claude what the marketplace offers | |
| [sdd-engineering](plugins/sdd-engineering/README.md) | Spec Driven Development: spec, plan, implement, verify, retro | the three below |
| [engineering-paved-path](plugins/engineering-paved-path/README.md) | shared engineering skills | |
| [research-tools](plugins/research-tools/README.md) | `researcher` agent | |
| [architecture-review](plugins/architecture-review/README.md) | `architecture-reviewer` agent | engineering-paved-path |

```
sdd-engineering
├── engineering-paved-path ^1.0.0
├── research-tools         ^1.0.0
└── architecture-review    ^1.0.0
    └── engineering-paved-path ^1.0.0
```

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

## Catalog site (GitHub Pages)

A static search UI over every plugin, skill, agent, command, hook and MCP server in this repo (Vite + React, dark theme by default, uk/en).

- `scripts/build-catalog.mjs` is the build-time indexer. It reads `.claude-plugin/marketplace.json` and `plugins/*`, and writes `catalog.json`, `feed.xml` and `llms.txt` (plus `embeddings.*` with `--embeddings`) into `site/public/`. It runs in CI only; Pages publishes just `site/dist`.
- Search runs in the browser: MiniSearch (uk/en stop words, synonyms, type words like "скіл"/"agent" become a filter), optionally blended with semantic search (`multilingual-e5-small` via transformers.js, loaded on demand; falls back to lexical).
- Deploy: `.github/workflows/pages.yml` on push to `main`. Enable it once under Settings > Pages > Source: GitHub Actions.

```
npm install
npm run dev       # builds the catalog, then starts Vite
npm test          # indexer + search tests
npm run build     # catalog + production site into site/dist
node scripts/build-catalog.mjs --embeddings   # also build semantic vectors (downloads the model)
```

Nothing in `plugins/` is required to be special: add a plugin as described below and it shows up on the site after the next deploy.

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

## Releasing

1. Bump `version` in the plugin's `plugin.json` and add the same version to its `CHANGELOG.md` (`npm test` checks they match).
2. Merge to `main`.
3. Tag with `claude plugin tag plugins/<name> --push` (creates `<name>--v<version>`). Tag dependencies before the plugins that need them: version ranges are resolved against these tags.
4. A breaking change in a dependency is a major version; update the range in the plugins that depend on it.

### Rules and gotchas

- Set `version` in `plugin.json` only, and **bump it on every release**; otherwise users don't receive updates.
- Plugins are copied to a cache on install, so they can only use files inside their own folder. Use `${CLAUDE_PLUGIN_ROOT}` for bundled files and `${CLAUDE_PLUGIN_DATA}` for state that survives updates.
- Relative `source` paths start with `./` and can't contain `..`.
- A `CLAUDE.md` in a plugin is not loaded; put instructions in a skill.
- `hooks`, `mcpServers` and `permissionMode` in a plugin agent's frontmatter are ignored; ship hooks in `hooks/hooks.json` and filter by `agent_type`.
- Plugin names must not start with `claude-` or `anthropic-`.
- Unknown JSON keys are silently ignored at load, so typos only show up in `validate`.
