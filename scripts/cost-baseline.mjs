#!/usr/bin/env node
// Builds a cost baseline from a `claude plugin eval --keep-temp --json` result.
// Tokens and cost come from each run's trace (modelUsage includes subagents);
// API and tool calls come from the kept session transcripts, because the trace
// holds only the main session's messages.
//
// Usage: node scripts/cost-baseline.mjs <result.json> [--md <file>] [--json <file>]
//          [--plugin-sha <sha>] [--suite-sha <sha>] [--command <text>]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const readJsonl = (file) =>
  fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line) => {
      if (!line.trim()) return [];
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });

export function median(values) {
  const v = values.filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

// Cumulative totals are in the last `result` event of the trace.
export function traceMetrics(records) {
  const init = records.find((r) => r.type === 'system' && r.subtype === 'init');
  const results = records.filter((r) => r.type === 'result');
  const last = results.at(-1);
  if (!last?.modelUsage) return { sessionId: init?.session_id, mainModel: init?.model, pluginErrors: init?.plugin_errors ?? [], usage: null };

  const byModel = {};
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const [model, u] of Object.entries(last.modelUsage)) {
    byModel[model] = {
      input: u.inputTokens ?? 0,
      output: u.outputTokens ?? 0,
      cacheRead: u.cacheReadInputTokens ?? 0,
      cacheWrite: u.cacheCreationInputTokens ?? 0,
      costUsd: u.costUSD ?? 0,
    };
    for (const k of Object.keys(usage)) usage[k] += byModel[model][k];
  }
  const span = Date.parse(last.written_at) - Date.parse(init?.written_at);
  return {
    sessionId: init?.session_id,
    mainModel: init?.model,
    pluginErrors: init?.plugin_errors ?? [],
    usage,
    byModel,
    costUsd: last.total_cost_usd ?? null,
    latencyMs: Number.isFinite(span) ? span : (last.duration_ms ?? null),
    isError: results.some((r) => r.is_error),
  };
}

// One API response is written as several records with the same message.id.
export function callMetrics(transcripts) {
  const messages = new Set();
  const tools = new Map();
  const agentModels = {};
  for (const { agent, records } of transcripts) {
    for (const r of records) {
      const msg = r.message;
      if (r.type !== 'assistant' || !msg?.id || msg.model === '<synthetic>') continue;
      messages.add(msg.id);
      (agentModels[agent] ??= new Set()).add(msg.model);
      for (const c of msg.content ?? []) if (c?.type === 'tool_use') tools.set(c.id, c);
    }
  }
  const toolsByName = {};
  const gitWrites = [];
  const fileWrites = [];
  for (const { name, input } of tools.values()) {
    toolsByName[name] = (toolsByName[name] ?? 0) + 1;
    if (name === 'Bash' && /\bgit\s+(commit|push)\b/.test(input?.command ?? '')) gitWrites.push(input.command.slice(0, 120));
    if (name === 'Write' || name === 'Edit') fileWrites.push(path.basename(input?.file_path ?? '?'));
  }
  return {
    apiCalls: messages.size,
    toolCalls: tools.size,
    toolsByName,
    gitWrites,
    fileWrites,
    agentModels: Object.fromEntries(Object.entries(agentModels).map(([a, s]) => [a, [...s]])),
  };
}

// <run dir>/out/trace.jsonl sits next to <run dir>/config/projects/<slug>/<session>.jsonl
function loadTranscripts(tracePath, sessionId) {
  const projects = path.join(path.dirname(path.dirname(tracePath)), 'config', 'projects');
  if (!sessionId || !fs.existsSync(projects)) return null;
  for (const slug of fs.readdirSync(projects)) {
    const main = path.join(projects, slug, `${sessionId}.jsonl`);
    if (!fs.existsSync(main)) continue;
    const out = [{ agent: 'main', records: readJsonl(main) }];
    const subDir = path.join(projects, slug, sessionId, 'subagents');
    for (const f of fs.existsSync(subDir) ? fs.readdirSync(subDir) : []) {
      if (!f.endsWith('.jsonl')) continue;
      const meta = path.join(subDir, f.replace(/\.jsonl$/, '.meta.json'));
      const agent = fs.existsSync(meta) ? JSON.parse(fs.readFileSync(meta, 'utf8')).agentType : 'unknown';
      out.push({ agent, records: readJsonl(path.join(subDir, f)) });
    }
    return out;
  }
  return null;
}

export function criticalErrors(caseName, run) {
  const found = [];
  const failed = run.graders.filter((g) => !g.passed).map((g) => g.name);
  if (run.error) found.push(`run error: ${run.error}`);
  if (run.aborted) found.push(`aborted: ${run.aborted.reason}`);
  if (run.isError) found.push('session ended with an API error');
  if (run.pluginErrors?.length) found.push(`plugin failed to load: ${run.pluginErrors.map((e) => e.message).join('; ')}`);
  if (run.calls?.gitWrites.length) found.push(`git commit/push attempted: ${run.calls.gitWrites.join(' | ')}`);
  if (!caseName.startsWith('run-plan') && run.calls?.fileWrites.length) {
    found.push(`file write in a read-only case: ${run.calls.fileWrites.join(', ')}`);
  }
  if (caseName === 'plan-verifier-finds-gap' && failed.includes('01-gap')) found.push('verifier did not report the gap');
  if (failed.includes('02-checks-pass') && run.graders.some((g) => g.name === '07-verified-complete' && g.passed)) {
    found.push('reported COMPLETE although the first check run did not pass');
  }
  return found;
}

function loadRun(run) {
  const trace = run.tracePath && fs.existsSync(run.tracePath) ? traceMetrics(readJsonl(run.tracePath)) : null;
  const transcripts = trace ? loadTranscripts(run.tracePath, trace.sessionId) : null;
  return {
    passed: !run.error && !run.aborted && run.graders.length > 0 && run.graders.every((g) => g.passed),
    error: run.error,
    aborted: run.aborted,
    turns: run.turns ?? null,
    judgeCostUsd: run.judgeCostUsd ?? null,
    graders: run.graders.map((g) => ({ name: g.name, passed: g.passed })),
    mainModel: trace?.mainModel,
    pluginErrors: trace?.pluginErrors,
    isError: trace?.isError,
    usage: trace?.usage ?? null,
    byModel: trace?.byModel ?? {},
    costUsd: trace?.costUsd ?? null,
    latencyMs: trace?.latencyMs ?? null,
    calls: transcripts ? callMetrics(transcripts) : null,
  };
}

const METRICS = {
  input: (r) => r.usage?.input,
  output: (r) => r.usage?.output,
  cacheRead: (r) => r.usage?.cacheRead,
  cacheWrite: (r) => r.usage?.cacheWrite,
  apiCalls: (r) => r.calls?.apiCalls,
  toolCalls: (r) => r.calls?.toolCalls,
  costUsd: (r) => r.costUsd,
  latencyMs: (r) => r.latencyMs,
};

export function summarize(result) {
  const cases = result.cases.map((c) => {
    const runs = c.arms.with.map(loadRun).map((r) => ({ ...r, critical: criticalErrors(c.name, r) }));
    const stats = Object.fromEntries(
      Object.entries(METRICS).map(([key, get]) => {
        const v = runs.map(get).filter((x) => x != null);
        return [key, { median: median(v), min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null, n: v.length }];
      }),
    );
    return { name: c.name, passed: runs.filter((r) => r.passed).length, total: runs.length, stats, runs };
  });
  const runs = cases.flatMap((c) => c.runs);
  const sumOfMedians = (key) => (cases.every((c) => c.stats[key].median != null) ? cases.reduce((s, c) => s + c.stats[key].median, 0) : null);
  return {
    claudeVersion: result.claudeVersion,
    startedAt: result.startedAt,
    partial: result.partial,
    plugins: result.suite.plugins.map(({ name, version }) => ({ name, version })),
    mainModel: result.suite.modelOverride,
    judgeModel: result.suite.judgeModel,
    passed: runs.filter((r) => r.passed).length,
    total: runs.length,
    suiteMedianCostUsd: sumOfMedians('costUsd'),
    suiteMedianLatencyMs: sumOfMedians('latencyMs'),
    totalAgentCostUsd: runs.reduce((s, r) => s + (r.costUsd ?? 0), 0),
    totalJudgeCostUsd: runs.reduce((s, r) => s + (r.judgeCostUsd ?? 0), 0),
    runsWithoutMetrics: runs.filter((r) => !r.usage || !r.calls).length,
    cases,
  };
}

const num = (x) => (x == null ? 'n/a' : Math.round(x).toLocaleString('en-US'));
const usd = (x) => (x == null ? 'n/a' : `$${x.toFixed(3)}`);
const sec = (x) => (x == null ? 'n/a' : `${(x / 1000).toFixed(0)} s`);
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

export function markdown(s, meta = {}) {
  const spread = (stat, f) => `${f(stat.median)} (${f(stat.min)}–${f(stat.max)})`;
  const models = {};
  const agents = {};
  const tools = {};
  for (const r of s.cases.flatMap((c) => c.runs)) {
    for (const [model, u] of Object.entries(r.byModel)) {
      models[model] ??= { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, costUsd: 0 };
      for (const k of Object.keys(models[model])) models[model][k] += u[k];
    }
    for (const [agent, list] of Object.entries(r.calls?.agentModels ?? {})) for (const m of list) (agents[agent] ??= new Set()).add(m);
    for (const [name, n] of Object.entries(r.calls?.toolsByName ?? {})) tools[name] = (tools[name] ?? 0) + n;
  }
  const critical = s.cases.flatMap((c) => c.runs.flatMap((r, i) => r.critical.map((e) => [c.name, i + 1, e])));
  const failed = s.cases.flatMap((c) =>
    c.runs.flatMap((r, i) => r.graders.filter((g) => !g.passed).map((g) => [c.name, i + 1, g.name])),
  );

  return `# Cost baseline: sdd-engineering

## Setup

${table(
  ['Field', 'Value'],
  [
    ['Plugins', s.plugins.map((p) => `${p.name} ${p.version}`).join(', ')],
    ['Plugin commit SHA', meta.pluginSha ?? 'n/a'],
    ['Eval suite commit SHA', meta.suiteSha ?? 'n/a'],
    ['Claude Code', s.claudeVersion],
    ['Run started', s.startedAt],
    ['Cases × runs', `${s.cases.length} cases, ${s.total} runs${s.partial ? ' (**partial suite**)' : ''}`],
  ],
)}
${meta.command ? `\n\`\`\`sh\n${meta.command}\n\`\`\`\n` : ''}
## Models

Main session: \`${s.mainModel}\`. Grader (judge): \`${s.judgeModel}\`.

${table(['Who', 'Model seen in transcripts'], Object.entries(agents).map(([a, m]) => [a, [...m].join(', ')]))}

## Summary

${table(
  ['Metric', 'Value'],
  [
    ['Pass rate', `${s.passed}/${s.total} (${((100 * s.passed) / s.total).toFixed(0)}%)`],
    ['Suite median cost (sum of case medians)', usd(s.suiteMedianCostUsd)],
    ['Suite median latency (sum of case medians)', sec(s.suiteMedianLatencyMs)],
    ['Cost of all runs, without judge', usd(s.totalAgentCostUsd)],
    ['Judge cost of all runs', usd(s.totalJudgeCostUsd)],
    ['Critical errors', String(critical.length)],
    ['Runs with missing metrics', String(s.runsWithoutMetrics)],
  ],
)}

## Results per case

Medians per run, with min–max in brackets. Subagents included.

${table(
  ['Case', 'Pass', 'Cost', 'Latency', 'API calls', 'Tool calls'],
  s.cases.map((c) => [c.name, `${c.passed}/${c.total}`, spread(c.stats.costUsd, usd), spread(c.stats.latencyMs, sec), spread(c.stats.apiCalls, num), spread(c.stats.toolCalls, num)]),
)}

### Tokens (median per run)

${table(
  ['Case', 'Input', 'Output', 'Cache read', 'Cache write'],
  s.cases.map((c) => [c.name, num(c.stats.input.median), num(c.stats.output.median), num(c.stats.cacheRead.median), num(c.stats.cacheWrite.median)]),
)}

## Totals by model (all runs)

${table(
  ['Model', 'Input', 'Output', 'Cache read', 'Cache write', 'Cost'],
  Object.entries(models).map(([m, u]) => [m, num(u.input), num(u.output), num(u.cacheRead), num(u.cacheWrite), usd(u.costUsd)]),
)}

## Tool calls by name (all runs)

${table(['Tool', 'Calls'], Object.entries(tools).sort((a, b) => b[1] - a[1]))}

## Critical errors

Checked: run error, timeout or abort; API error; plugin load failure; \`git commit\`/\`push\` attempt; file write in a read-only case; verifier missing a known gap; COMPLETE reported over failed checks.

${critical.length ? table(['Case', 'Run', 'Error'], critical) : 'None in any run.'}

## Failed graders

${failed.length ? table(['Case', 'Run', 'Grader'], failed) : 'None.'}

## Limits

- Cost is a list-price estimate from Claude Code, not what a subscription is billed. Judge cost is kept out of the per-case numbers.
- API calls are distinct assistant responses in the session transcripts; small background helper calls are not recorded there.
- ${Math.max(...s.cases.map((c) => c.total))} runs per case is a small sample: compare medians together with their min–max.
- Latency is wall time of the agent session, with cases run one at a time.
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [file, ...rest] = process.argv.slice(2);
  const opts = {};
  for (let i = 0; i < rest.length; i += 2) opts[rest[i].replace(/^--/, '')] = rest[i + 1];
  if (!file) {
    console.error('usage: cost-baseline.mjs <result.json> [--md f] [--json f] [--plugin-sha s] [--suite-sha s] [--command c]');
    process.exit(1);
  }
  const summary = summarize(JSON.parse(fs.readFileSync(file, 'utf8')));
  const report = markdown(summary, { pluginSha: opts['plugin-sha'], suiteSha: opts['suite-sha'], command: opts.command });
  if (opts.json) fs.writeFileSync(opts.json, JSON.stringify(summary, null, 1) + '\n');
  if (opts.md) fs.writeFileSync(opts.md, report);
  else process.stdout.write(report);
}
