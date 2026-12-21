import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseFrontmatter, toList } from './frontmatter.mjs';
import { renderMarkdown, excerpt } from './markdown.mjs';
import { buildSecurity, normalizeHooks, normalizeMcp } from './security.mjs';

const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch (e) {
    throw new Error(`${p}: invalid JSON: ${e.message}`);
  }
};
const posix = (p) => p.split(sep).join('/');
const sortBy = (arr, key) => [...arr].sort((a, b) => a[key].localeCompare(b[key]));

function git(root, args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function listMd(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => join(dir, f));
}

/** Release history: every commit where plugin.json `version` changed. */
function changelogFor(root, pluginJsonRel, pluginName, currentVersion) {
  const log = git(root, ['log', '--format=%H%x09%cI%x09%s', '--', pluginJsonRel]);
  if (!log) return [];
  const commits = log.split('\n').map((l) => l.split('\t')).reverse(); // oldest first
  const entries = [];
  let prev = null;
  for (const [sha, date, subject] of commits) {
    const raw = git(root, ['show', `${sha}:${pluginJsonRel}`]);
    let version;
    try { version = JSON.parse(raw)?.version; } catch { continue; }
    if (version && version !== prev) {
      entries.push({ plugin: pluginName, version, date, summary: subject });
      prev = version;
    }
  }
  if (!entries.length && currentVersion) return [];
  return entries.reverse();
}

function lastUpdated(root, rel) {
  return git(root, ['log', '-1', '--format=%cI', '--', rel]) || null;
}

export function buildCatalog(root, opts = {}) {
  const useGit = opts.git ?? true;
  const repo = opts.repo ?? process.env.GITHUB_REPOSITORY ?? 'arebus/dev-digest-claude-marketplace';
  const commit = opts.commit ?? process.env.GITHUB_SHA ?? (useGit ? git(root, ['rev-parse', 'HEAD']) : null) ?? 'unknown';
  const branch = opts.branch ?? 'main';

  const mpPath = join(root, '.claude-plugin', 'marketplace.json');
  if (!existsSync(mpPath)) throw new Error(`${mpPath}: not found`);
  const mp = readJson(mpPath);
  const mpName = mp.name;
  if (!mpName) throw new Error(`${mpPath}: missing "name"`);
  const pluginRoot = mp.metadata?.pluginRoot ?? '.';

  const plugins = [];
  const artifacts = [];
  const changelog = [];
  const sourceUrl = (rel) => `https://github.com/${repo}/blob/${branch}/${rel}`;

  for (const entry of mp.plugins ?? []) {
    const pname = entry.name;
    if (!pname) throw new Error(`${mpPath}: plugin entry without "name"`);
    const installCmd = `/plugin install ${pname}@${mpName}`;
    const base = {
      id: pname,
      name: pname,
      version: entry.version ?? null,
      description: entry.description ?? '',
      category: entry.category ?? 'other',
      keywords: entry.tags ?? entry.keywords ?? [],
      author: entry.author?.name ?? mp.owner?.name ?? '',
      license: entry.license ?? null,
      install_command: installCmd,
      external: false,
      path: null,
      updated_at: null,
      readme_html: '',
      security: buildSecurity({ hooks: [], mcp_servers: [], allowed_tools: [] }),
      artifact_ids: [],
    };

    // Local source only; github/url sources are listed with marketplace.json metadata.
    const src = typeof entry.source === 'string' ? entry.source : null;
    if (!src) {
      plugins.push({ ...base, external: true });
      continue;
    }
    const dir = join(root, src.startsWith('./') || src.startsWith('.') ? src : join(pluginRoot, src));
    if (!existsSync(dir) || !statSync(dir).isDirectory()) {
      throw new Error(`${mpPath}: plugin "${pname}" source not found: ${src}`);
    }
    const relDir = posix(relative(root, dir));
    const pjRel = posix(join(relDir, '.claude-plugin', 'plugin.json'));
    const pj = existsSync(join(root, pjRel)) ? readJson(join(root, pjRel)) : {};
    const plugin = {
      ...base,
      version: pj.version ?? base.version,
      description: pj.description ?? base.description,
      author: pj.author?.name ?? base.author,
      license: pj.license ?? base.license,
      keywords: pj.keywords ?? base.keywords,
      path: relDir,
      updated_at: useGit ? lastUpdated(root, relDir) : null,
    };
    const readme = join(dir, 'README.md');
    if (existsSync(readme)) plugin.readme_html = renderMarkdown(readFileSync(readme, 'utf8'));

    const add = (a) => {
      const art = {
        plugin: pname,
        tags: [],
        tools: [],
        body_excerpt: '',
        body_html: '',
        version: plugin.version,
        updated_at: plugin.updated_at,
        ...a,
      };
      art.id = `${pname}:${a.type}:${a.name}`;
      art.source_url = sourceUrl(a.path);
      artifacts.push(art);
      plugin.artifact_ids.push(art.id);
    };

    const allowedTools = new Set();

    const mdArtifact = (file, type, nameFromFile) => {
      const rel = posix(relative(root, file));
      const { data, body } = parseFrontmatter(readFileSync(file, 'utf8'), rel);
      const name = data.name ?? nameFromFile;
      if (!name) throw new Error(`${rel}:1: missing "name"`);
      const tools = toList(data['allowed-tools'] ?? data.tools);
      tools.forEach((t) => allowedTools.add(t));
      add({
        type,
        name: String(name),
        description: String(data.description ?? '').trim(),
        tools,
        tags: [...new Set([...(plugin.keywords ?? [])])],
        body_excerpt: excerpt(body),
        body_html: renderMarkdown(body),
        path: rel,
      });
    };

    const skillsDir = join(dir, 'skills');
    if (existsSync(skillsDir)) {
      for (const d of readdirSync(skillsDir).sort()) {
        const f = join(skillsDir, d, 'SKILL.md');
        if (existsSync(f)) mdArtifact(f, 'skill', d);
      }
    }
    for (const f of listMd(join(dir, 'agents'))) mdArtifact(f, 'agent', basename(f));
    for (const f of listMd(join(dir, 'commands'))) mdArtifact(f, 'command', basename(f));

    let hooks = [];
    const hooksFile = join(dir, 'hooks', 'hooks.json');
    if (existsSync(hooksFile)) {
      hooks = normalizeHooks(readJson(hooksFile));
      const rel = posix(relative(root, hooksFile));
      hooks.forEach((h, i) =>
        add({
          type: 'hook',
          name: `${h.event}${h.matcher && h.matcher !== '*' ? `:${h.matcher}` : ''}${hooks.filter((x) => x.event === h.event && x.matcher === h.matcher).length > 1 ? `#${i + 1}` : ''}`,
          description: `Runs on ${h.event}${h.matcher && h.matcher !== '*' ? ` (matcher: ${h.matcher})` : ''}: ${h.command}`,
          path: rel,
        }),
      );
    }

    let mcp = [];
    const mcpFile = join(dir, '.mcp.json');
    if (existsSync(mcpFile)) {
      mcp = normalizeMcp(readJson(mcpFile));
      const rel = posix(relative(root, mcpFile));
      mcp.forEach((s) =>
        add({
          type: 'mcp',
          name: s.name,
          description: `MCP server (${s.transport}): ${s.command_or_url}`,
          path: rel,
        }),
      );
    }

    plugin.security = buildSecurity({ hooks, mcp_servers: mcp, allowed_tools: [...allowedTools].sort() });
    plugins.push(plugin);
    if (useGit) changelog.push(...changelogFor(root, pjRel, pname, plugin.version));
  }

  changelog.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.plugin.localeCompare(b.plugin));

  return {
    schema: 1,
    generated_at: opts.generatedAt ?? new Date().toISOString(),
    commit,
    marketplace: {
      name: mpName,
      description: mp.description ?? '',
      repo,
      add_command: `/plugin marketplace add ${repo}`,
    },
    plugins: sortBy(plugins, 'id'),
    artifacts: sortBy(artifacts, 'id'),
    changelog,
  };
}

function basename(f) {
  return f.split(sep).pop().replace(/\.md$/, '');
}
