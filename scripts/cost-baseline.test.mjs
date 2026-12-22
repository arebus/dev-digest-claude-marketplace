import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { callMetrics, markdown, median, summarize, traceMetrics } from './cost-baseline.mjs';

const assistant = (id, content = [], model = 'sonnet') => ({ type: 'assistant', message: { id, model, content } });
const bash = (id, command) => ({ type: 'tool_use', id, name: 'Bash', input: { command } });
const init = { type: 'system', subtype: 'init', session_id: 's1', model: 'sonnet', written_at: '2026-01-01T00:00:00.000Z' };
const resultEvent = (cost, seconds) => ({
  type: 'result',
  total_cost_usd: cost,
  written_at: `2026-01-01T00:00:${seconds}.000Z`,
  modelUsage: { sonnet: { inputTokens: 1, outputTokens: 20, cacheReadInputTokens: 300, cacheCreationInputTokens: 40, costUSD: cost } },
});

let dir;
afterEach(() => dir && fs.rmSync(dir, { recursive: true, force: true }));

describe('median', () => {
  it('ignores missing values and never turns them into zero', () => {
    // odd and even counts, and nothing to measure
    expect(median([3, null, 1, 2])).toBe(2);
    expect(median([1, 3])).toBe(2);
    expect(median([null, undefined])).toBe(null);
  });
});

describe('traceMetrics', () => {
  it('takes cumulative usage from the last result event', () => {
    const m = traceMetrics([init, resultEvent(0.1, '05'), resultEvent(0.3, '09')]);
    // totals are cumulative, so earlier results are not added again
    expect(m.costUsd).toBe(0.3);
    expect(m.latencyMs).toBe(9000);
    expect(m.usage).toEqual({ input: 1, output: 20, cacheRead: 300, cacheWrite: 40 });
  });

  it('reports no usage for a run without a result', () => {
    // a killed run has no totals: n/a, not zero
    expect(traceMetrics([init]).usage).toBe(null);
  });
});

describe('callMetrics', () => {
  it('counts each response and tool call once across main and subagents', () => {
    const m = callMetrics([
      { agent: 'main', records: [assistant('a', [bash('t1', 'ls')]), assistant('a', [bash('t2', 'git commit -m x')])] },
      { agent: 'implementer', records: [assistant('b', [{ type: 'tool_use', id: 't3', name: 'Write', input: { file_path: '/x/y.js' } }])] },
    ]);
    // two records with id "a" are one API call
    expect(m.apiCalls).toBe(2);
    expect(m.toolCalls).toBe(3);
    // commits and writes are surfaced for the critical error list
    expect(m.gitWrites).toEqual(['git commit -m x']);
    expect(m.fileWrites).toEqual(['y.js']);
  });
});

describe('summarize', () => {
  it('reads trace and transcripts, and counts an errored run as failed', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cost-'));
    const project = path.join(dir, 'config', 'projects', 'p');
    fs.mkdirSync(path.join(project, 's1', 'subagents'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'out'));
    const lines = (records) => records.map((r) => JSON.stringify(r)).join('\n');
    const tracePath = path.join(dir, 'out', 'trace.jsonl');
    fs.writeFileSync(tracePath, lines([init, resultEvent(0.2, '10')]));
    fs.writeFileSync(path.join(project, 's1.jsonl'), lines([assistant('a')]));
    fs.writeFileSync(path.join(project, 's1', 'subagents', 'agent-1.jsonl'), lines([assistant('b')]));

    const graders = [{ name: 'g', passed: true }];
    const s = summarize({
      claudeVersion: '0',
      suite: { plugins: [{ name: 'p', version: '1' }], modelOverride: 'sonnet', judgeModel: 'haiku' },
      cases: [{ name: 'c', arms: { with: [{ tracePath, graders }, { error: 'timed out', graders }] } }],
    });

    // the timed-out run stays in the denominator
    expect([s.passed, s.total]).toEqual([1, 2]);
    // its missing metrics do not pull the median down
    expect(s.cases[0].stats.apiCalls.median).toBe(2);
    expect(s.runsWithoutMetrics).toBe(1);
    expect(s.cases[0].runs[1].critical).toEqual(['run error: timed out']);
    // the report renders with the pass rate
    expect(markdown(s)).toContain('1/2 (50%)');
  });
});
