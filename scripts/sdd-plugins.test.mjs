import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

const PLUGINS = ['engineering-paved-path', 'research-tools', 'architecture-review', 'sdd-engineering'];
const pluginDir = (name) => resolve('plugins', name);
const read = (p) => readFileSync(p, 'utf8');
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );

let repo;
let outside;
beforeAll(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), 'sdd-repo-')));
  outside = realpathSync(mkdtempSync(join(tmpdir(), 'sdd-outside-')));
  execFileSync('git', ['init', '-q'], { cwd: repo });
  mkdirSync(join(repo, 'specs'));
  mkdirSync(join(repo, 'api'));
  symlinkSync(outside, join(repo, 'api', 'specs'));
});
afterAll(() => {
  rmSync(repo, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

function guard(plugin, agent, tool, input, env = process.env) {
  const payload = { cwd: repo, tool_name: tool, tool_input: input, ...(agent ? { agent_type: agent } : {}) };
  return spawnSync('/bin/sh', [join(pluginDir(plugin), 'hooks', 'guard.sh')], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
    env,
  }).status;
}
const ALLOW = 0;
const BLOCK = 2;

describe('sdd-engineering guard', () => {
  const sdd = (name) => `sdd-engineering:${name}`;
  const write = (agent, rel) => guard('sdd-engineering', sdd(agent), 'Write', { file_path: `${repo}/${rel}` });
  const bash = (command) => guard('sdd-engineering', sdd('implementer'), 'Bash', { command });

  it('lets spec-creator write only flat spec files', () => {
    expect(write('spec-creator', 'specs/a.md')).toBe(ALLOW);
    expect(write('spec-creator', 'web/specs/a.md')).toBe(ALLOW);
    expect(write('spec-creator', 'specs/a.plan.md')).toBe(BLOCK);
    expect(write('spec-creator', 'specs/sub/a.md')).toBe(BLOCK);
    expect(write('spec-creator', 'src/a.ts')).toBe(BLOCK);
    expect(write('spec-creator', 'specs/../src/a.md')).toBe(BLOCK);
    expect(write('spec-creator', 'api/specs/a.md')).toBe(BLOCK); // symlinked folder leading outside
    expect(guard('sdd-engineering', sdd('spec-creator'), 'Write', { file_path: `${outside}/specs/a.md` })).toBe(BLOCK);
  });

  it('lets the planner write only plans', () => {
    expect(write('implementation-planner', 'specs/a.plan.md')).toBe(ALLOW);
    expect(write('implementation-planner', 'specs/a.md')).toBe(BLOCK);
  });

  it.each([
    'git commit -m x',
    'git -C . push',
    'npm test && git reset --hard',
    'gh pr create',
    'pnpm add zod',
    'npm --prefix web install',
    'yarn',
    'bun add zod',
    'echo A=1 > .env',
    'rm package-lock.json',
  ])('blocks the implementer: %s', (command) => {
    expect(bash(command)).toBe(BLOCK);
  });

  it.each(['git status', 'git diff --stat', 'npm test', 'yarn test', 'pnpm exec vitest run', 'cat .env.example'])(
    'allows the implementer: %s',
    (command) => {
      expect(bash(command)).toBe(ALLOW);
    },
  );

  it('protects env files and lockfiles from edits', () => {
    expect(write('implementer', '.env')).toBe(BLOCK);
    expect(write('implementer', 'yarn.lock')).toBe(BLOCK);
    expect(write('implementer', '.env.example')).toBe(ALLOW);
    expect(write('implementer', 'src/a.ts')).toBe(ALLOW);
  });

  it('ignores the main session and other agents, even without jq', () => {
    // a PATH with the tools the guard needs, but no jq
    const bin = mkdtempSync(join(tmpdir(), 'sdd-bin-'));
    for (const tool of ['cat', 'grep', 'sed', 'head']) {
      symlinkSync(execFileSync('/bin/sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).trim(), join(bin, tool));
    }
    const noJq = { PATH: bin };
    const push = { command: 'git push' };
    expect(guard('sdd-engineering', null, 'Bash', push, noJq)).toBe(ALLOW);
    expect(guard('sdd-engineering', 'general-purpose', 'Bash', push, noJq)).toBe(ALLOW);
    // an agent of the same bare name from elsewhere is not ours
    expect(guard('sdd-engineering', 'implementer', 'Bash', push, noJq)).toBe(ALLOW);
    // the agent name inside a tool input is not the agent_type field
    const quoted = '"agent_type":"sdd-engineering:implementer"';
    expect(guard('sdd-engineering', null, 'Write', { file_path: `${repo}/a.md`, content: quoted }, noJq)).toBe(ALLOW);
    // a guarded agent cannot be checked without jq, so it is blocked
    expect(guard('sdd-engineering', sdd('implementer'), 'Bash', { command: 'ls' }, noJq)).toBe(BLOCK);
    rmSync(bin, { recursive: true, force: true });
  });
});

describe('architecture-review guard', () => {
  const agent = 'architecture-review:architecture-reviewer';
  const bash = (command) => guard('architecture-review', agent, 'Bash', { command });

  it.each([
    'git diff main...HEAD',
    'git -C /some/repo status --porcelain',
    'ls src',
    'cd server && ./node_modules/.bin/depcruise src --no-config -T text',
  ])('allows: %s', (command) => {
    expect(bash(command)).toBe(ALLOW);
  });

  it.each([
    'git commit -m x',
    'git -C . commit -m x',
    'git -c core.pager=x log',
    'git diff --output=x',
    'ls; rm -rf .',
    'cd server && ./node_modules/.bin/depcruise src',
    './node_modules/.bin/depcruise src --no-config --output-to x',
    'cat package.json',
  ])('blocks: %s', (command) => {
    expect(bash(command)).toBe(BLOCK);
  });

  it('is read-only and ignores everyone else', () => {
    expect(guard('architecture-review', agent, 'Write', { file_path: `${repo}/a.md` })).toBe(BLOCK);
    expect(guard('architecture-review', null, 'Write', { file_path: `${repo}/a.md` })).toBe(ALLOW);
  });
});

describe('review-diff.sh', () => {
  it('lists changes without lockfiles, exclusions and its own output', () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), 'sdd-diff-')));
    const git = (...args) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: dir });
    git('init', '-q');
    writeFileSync(join(dir, 'a.ts'), 'one\n');
    writeFileSync(join(dir, 'package-lock.json'), '{}\n');
    git('add', '.');
    git('commit', '-qm', 'init');
    writeFileSync(join(dir, 'a.ts'), 'two\n');
    writeFileSync(join(dir, 'package-lock.json'), '{ }\n');
    writeFileSync(join(dir, 'new.ts'), 'x\n');
    mkdirSync(join(dir, 'gen'));
    writeFileSync(join(dir, 'gen', 'out.ts'), 'x\n');
    execFileSync('sh', [join(pluginDir('sdd-engineering'), 'skills/run-plan/scripts/review-diff.sh'), '--exclude', 'gen/**', 'runs/r0'], {
      cwd: dir,
    });
    const list = read(join(dir, 'runs/r0/files.txt'));
    expect(list).toContain('M +1 -1 a.ts');
    expect(list).toContain('A +1 -0 new.ts');
    expect(list).not.toMatch(/package-lock|gen\/|runs\//);
    expect(read(join(dir, 'runs/r0/code.diff'))).toContain('+two');
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('plugin consistency', () => {
  const sources = PLUGINS.flatMap((p) => files(pluginDir(p))).filter((f) => /\.(md|json|sh|mjs|yaml)$/.test(f));

  it('has no leftovers of the repository the plugins came from', () => {
    const leftovers = /devdigest|dev-digest|reviewer-core|vendor\/shared|MockLLMProvider|\.claude\/(sdd-runs|scripts|hooks)/i;
    // Attribution is the only place that names the origin.
    const hits = sources
      .filter((f) => !/(THIRD_PARTY_NOTICES|README)\.md$|plugin\.json$/.test(f))
      .filter((f) => leftovers.test(read(f).replaceAll('dev-digest-claude-marketplace', '')));
    expect(hits).toEqual([]);
  });

  it('resolves every plugin:name reference', () => {
    const known = new Set();
    for (const p of PLUGINS) {
      const skills = join(pluginDir(p), 'skills');
      const agents = join(pluginDir(p), 'agents');
      if (existsSync(skills)) readdirSync(skills).forEach((s) => known.add(`${p}:${s}`));
      if (existsSync(agents)) readdirSync(agents).forEach((a) => known.add(`${p}:${a.replace(/\.md$/, '')}`));
    }
    const ref = new RegExp(`\\b(${PLUGINS.join('|')}):([a-z][a-z-]*)`, 'g');
    const missing = sources.flatMap((f) => [...read(f).matchAll(ref)].map((m) => m[0]).filter((r) => !known.has(r)));
    expect(missing).toEqual([]);
  });

  it('keeps versions, changelogs, dependencies and the marketplace in step', () => {
    const marketplace = JSON.parse(read('.claude-plugin/marketplace.json')).plugins.map((p) => p.name);
    for (const p of PLUGINS) {
      const manifest = JSON.parse(read(join(pluginDir(p), '.claude-plugin/plugin.json')));
      expect(marketplace).toContain(p);
      expect(read(join(pluginDir(p), 'CHANGELOG.md')).match(/^## \[([^\]]+)\]/m)?.[1]).toBe(manifest.version);
      for (const dep of manifest.dependencies ?? []) expect(PLUGINS).toContain(dep.name);
    }
  });

  it('has valid YAML frontmatter in every agent and skill', () => {
    const docs = sources.filter((f) => /\/(agents\/[^/]+|skills\/[^/]+\/SKILL)\.md$/.test(f));
    for (const f of docs) expect(() => parse(read(f).split('---')[1]), f).not.toThrow();
  });

  it('declares no frontmatter that Claude Code ignores for plugin agents', () => {
    const agents = sources.filter((f) => /\/agents\/[^/]+\.md$/.test(f));
    expect(agents.length).toBe(6);
    for (const f of agents) expect(read(f).split('---')[1]).not.toMatch(/^(hooks|mcpServers|permissionMode):/m);
  });
});
