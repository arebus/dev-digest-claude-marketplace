import { describe, it, expect } from 'vitest';
import { parseQuery, stem } from './query';
import { SearchEngine, buildItems } from './engine';
import type { Catalog } from '../types';

describe('parseQuery', () => {
  it('drops stop words and infers type (uk)', () => {
    const q = parseQuery("Мені треба скіл для рев'ю PR");
    expect(q.type).toBe('skill');
    expect(q.terms).toEqual(["рев'ю", 'pr']);
    expect(q.expanded).toContain('review');
  });
  it('drops stop words and infers type (en)', () => {
    const q = parseQuery('I need an agent for tests');
    expect(q.type).toBe('agent');
    expect(q.terms).toEqual(['tests']);
    expect(q.expanded).toContain('test');
  });
  it('stems', () => {
    expect(stem('testing')).toBe('test');
    expect(stem('тести')).toBe(stem('тест'));
  });
});

const catalog: Catalog = {
  schema: 1, generated_at: '', commit: '',
  marketplace: { name: 'm', description: '', repo: 'o/r', add_command: '' },
  plugins: [{
    id: 'review-kit', name: 'review-kit', version: '1', description: 'Code review helpers', category: 'productivity',
    keywords: ['review'], author: 'a', license: null, install_command: '', external: false, path: '', updated_at: null,
    readme_html: '', security: { hooks: [], mcp_servers: [], allowed_tools: [], flags: [] }, artifact_ids: [],
  }],
  artifacts: [
    { id: 'review-kit:skill:code-review', type: 'skill', plugin: 'review-kit', name: 'code-review',
      description: 'Review a pull request or diff for bugs and missing tests', tags: ['review'], tools: ['Bash'],
      body_excerpt: '', body_html: '', path: '', source_url: '', version: '1', updated_at: null },
    { id: 'review-kit:agent:test-runner', type: 'agent', plugin: 'review-kit', name: 'test-runner',
      description: "Runs the project's test suite and summarizes failures", tags: [], tools: [],
      body_excerpt: '', body_html: '', path: '', source_url: '', version: '1', updated_at: null },
  ],
  changelog: [],
};

describe('SearchEngine', () => {
  const e = new SearchEngine(buildItems(catalog));
  it('uk query finds the review skill first', () => {
    const r = e.search("Мені треба скіл для рев'ю PR");
    expect(r.hits[0].id).toBe('review-kit:skill:code-review');
    expect(r.hits.every((h) => e.get(h.id)!.type === 'skill')).toBe(true);
  });
  it('en query for agent returns only agents', () => {
    const r = e.search('I need an agent for tests');
    expect(r.hits.map((h) => h.id)).toEqual(['review-kit:agent:test-runner']);
  });
  it('drops an inferred type when it yields nothing', () => {
    const r = e.search('hook for tests');
    expect(r.typeDropped).toBe(true);
    expect(r.hits.length).toBeGreaterThan(0);
  });
});
