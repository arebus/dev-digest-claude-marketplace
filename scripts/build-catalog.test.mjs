import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { buildCatalog } from './lib/catalog.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { buildFeed, buildLlmsTxt } from './lib/outputs.mjs';

const fixture = join(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'repo');
const opts = { git: false, generatedAt: '2026-01-01T00:00:00Z', commit: 'abc', repo: 'o/r' };

describe('parseFrontmatter', () => {
  it('parses data and body', () => {
    const r = parseFrontmatter('---\nname: x\n---\nbody', 'f.md');
    expect(r.data.name).toBe('x');
    expect(r.body).toBe('body');
  });
  it('reports file:line for broken YAML', () => {
    expect(() => parseFrontmatter('---\nname: [oops\n---\n', 'a/b.md')).toThrow(/a\/b\.md:\d+: invalid frontmatter/);
  });
});

describe('buildCatalog (fixture)', () => {
  const c = buildCatalog(fixture, opts);
  it('finds all artifact types', () => {
    const types = new Set(c.artifacts.map((a) => a.type));
    expect([...types].sort()).toEqual(['agent', 'command', 'hook', 'mcp', 'skill']);
  });
  it('builds ids and install command', () => {
    expect(c.plugins[0].install_command).toBe('/plugin install review-kit@fixture-marketplace');
    expect(c.artifacts.map((a) => a.id)).toContain('review-kit:skill:code-review');
    expect(c.marketplace.add_command).toBe('/plugin marketplace add o/r');
  });
  it('reads allowed-tools and security info', () => {
    const skill = c.artifacts.find((a) => a.type === 'skill');
    expect(skill.tools).toEqual(['Bash', 'Read', 'Grep']);
    const sec = c.plugins[0].security;
    expect(sec.hooks[0]).toMatchObject({ event: 'PreToolUse', matcher: 'Bash' });
    expect(sec.mcp_servers.map((s) => s.name).sort()).toEqual(['docs', 'github']);
    expect(sec.flags).toEqual(expect.arrayContaining(['runs_shell', 'network']));
  });
  it('sanitizes README html', () => {
    expect(c.plugins[0].readme_html).not.toMatch(/<script/i);
  });
  it('demotes markdown headings so the page keeps a single h1', () => {
    const skill = c.artifacts.find((a) => a.type === 'skill');
    expect(skill.body_html).not.toMatch(/<h1/);
    expect(skill.body_html).toMatch(/<h2>Code review<\/h2>/);
  });
  it('is deterministic', () => {
    expect(JSON.stringify(buildCatalog(fixture, opts))).toBe(JSON.stringify(c));
  });
  it('produces feed and llms.txt', () => {
    expect(buildLlmsTxt(c, 'https://x/')).toContain('code-review');
    expect(buildFeed(c, 'https://x/')).toContain('<feed');
  });
});
