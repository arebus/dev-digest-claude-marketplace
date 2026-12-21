import type { SearchHit } from './engine';

// Hybrid ranking constants. Checked with `npm run eval:semantic` (eval/hybrid.eval.test.ts). On the current
// 16-item corpus every wSem < 1 ties lexical (recall@3 0.97), so these defaults are not yet discriminated:
// grow eval/corpus.ts and eval/queries.ts before retuning.
export const W_LEX = 0.5;
export const W_SEM = 0.5;
export const SEM_FLOOR = 0.78; // e5 cosines cluster high; map [floor, floor+span] -> [0, 1]
export const SEM_SPAN = 0.2;
export const SEM_MIN = 0.3;    // sem-only hits below this are dropped

export interface HybridParams { wLex: number; wSem: number; floor: number; span: number; min: number }
export const DEFAULTS: HybridParams = { wLex: W_LEX, wSem: W_SEM, floor: SEM_FLOOR, span: SEM_SPAN, min: SEM_MIN };

/** Pure blend of lexical hits (lex in [0,1]) with raw cosine scores per item id. */
export function hybridMerge(
  lex: SearchHit[],
  cosines: Map<string, number>,
  allow: (id: string) => boolean,
  p: HybridParams = DEFAULTS,
): SearchHit[] {
  const norm = (cos: number) => Math.min(1, Math.max(0, (cos - p.floor) / p.span));
  const lexMap = new Map(lex.map((h) => [h.id, h.lex]));
  const ids = new Set([...lexMap.keys(), ...[...cosines.keys()].filter(allow)]);
  const out: SearchHit[] = [];
  for (const id of ids) {
    const l = lexMap.get(id) ?? 0;
    const s = norm(cosines.get(id) ?? 0);
    if (l === 0 && s < p.min) continue;
    out.push({ id, lex: p.wLex * l + p.wSem * s });
  }
  return out.sort((a, b) => b.lex - a.lex);
}
