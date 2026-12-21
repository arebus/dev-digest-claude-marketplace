import { describe, it, expect } from 'vitest';
import { SearchEngine, buildItems } from '../engine';
import { evalCatalog } from './corpus';
import { QUERIES, recallAt } from './queries';

const engine = new SearchEngine(buildItems(evalCatalog()));
const ranked = QUERIES.map(([q]) => engine.search(q).hits.map((h) => h.id));
const expected = QUERIES.map(([, e]) => e);

describe('lexical search quality', () => {
  it('recall@3 >= 0.8', () => {
    const r = recallAt(3, ranked, expected);
    const misses = QUERIES.filter((_, i) => !ranked[i].slice(0, 3).some((id) => expected[i].includes(id))).map(([q]) => q);
    console.log(`lexical recall@3 = ${r.toFixed(2)}; misses:`, misses);
    expect(r).toBeGreaterThanOrEqual(0.8);
  });
});
