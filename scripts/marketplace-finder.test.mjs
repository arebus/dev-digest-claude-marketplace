import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { buildCatalog } from './lib/catalog.mjs';
import { search } from '../plugins/marketplace-finder/scripts/search.mjs';

const fixture = join(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'repo');
const catalog = buildCatalog(fixture, { git: false, repo: 'o/r', commit: 'x' });

describe('marketplace-finder search', () => {
  it('finds the review skill and returns its install command', () => {
    const r = search(catalog, 'I need a skill for code review', { type: 'skill' });
    expect(r[0]).toMatchObject({ type: 'skill', name: 'code-review', install_command: '/plugin install review-kit@fixture-marketplace' });
  });
  it('respects --type and --limit', () => {
    expect(search(catalog, 'review tests', { type: 'agent' }).every((i) => i.type === 'agent')).toBe(true);
    expect(search(catalog, 'review', { limit: 1 })).toHaveLength(1);
  });
  it('returns nothing for unrelated queries', () => {
    expect(search(catalog, 'kubernetes')).toEqual([]);
  });
});
