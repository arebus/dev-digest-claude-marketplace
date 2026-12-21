// Opt-in (downloads the model): EVAL_SEMANTIC=1 npm run eval:semantic
import { describe, it, expect } from 'vitest';
import { SearchEngine, buildItems } from '../engine';
import { DEFAULTS, hybridMerge } from '../hybrid';
import { evalCatalog } from './corpus';
import { QUERIES, recallAt } from './queries';
// @ts-expect-error plain .mjs without types
import { MODEL, buildEmbeddings } from '../../../../scripts/lib/embeddings.mjs';

const run = process.env.EVAL_SEMANTIC ? describe : describe.skip;

run('hybrid search quality (needs model)', () => {
  it('sweeps weights and keeps defaults at least as good as lexical', async () => {
    const catalog = evalCatalog();
    const engine = new SearchEngine(buildItems(catalog));
    const { meta, bin } = await buildEmbeddings(catalog);
    const vecs = new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4);
    const { pipeline } = await import('@huggingface/transformers');
    const extractor = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });

    const cos = new Map<string, Map<string, number>>();
    for (const [q] of QUERIES) {
      const out = await extractor(`query: ${q}`, { pooling: 'mean', normalize: true });
      const m = new Map<string, number>();
      meta.ids.forEach((id: string, i: number) => {
        let dot = 0;
        for (let d = 0; d < meta.dim; d++) dot += vecs[i * meta.dim + d] * out.data[d];
        m.set(id, dot);
      });
      cos.set(q, m);
    }

    const score = (p: typeof DEFAULTS) => {
      const ranked = QUERIES.map(([q]) => {
        const lex = engine.search(q);
        const type = lex.typeDropped ? null : lex.inferredType;
        return hybridMerge(lex.hits, cos.get(q)!, (id) => !type || engine.get(id)?.type === type, p).map((h) => h.id);
      });
      const exp = QUERIES.map(([, e]) => e);
      return { r1: recallAt(1, ranked, exp), r3: recallAt(3, ranked, exp) };
    };

    const rows: string[] = [];
    for (const wSem of [0, 0.25, 0.5, 0.75, 1])
      for (const floor of [0.78, 0.8, 0.82, 0.84])
        for (const span of [0.1, 0.2]) {
          const s = score({ ...DEFAULTS, wLex: 1 - wSem, wSem, floor, span });
          rows.push(`wSem=${wSem} floor=${floor} span=${span}  r@1=${s.r1.toFixed(2)} r@3=${s.r3.toFixed(2)}`);
        }
    console.log(rows.join('\n'));
    const lexOnly = score({ ...DEFAULTS, wLex: 1, wSem: 0 });
    const hybrid = score(DEFAULTS);
    console.log('lexical', lexOnly, 'defaults', hybrid);
    expect(hybrid.r3).toBeGreaterThanOrEqual(lexOnly.r3);
  }, 600_000);
});
