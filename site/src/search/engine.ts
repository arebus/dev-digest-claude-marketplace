import MiniSearch from 'minisearch';
import type { Catalog, Item, ItemType } from '../types';
import { parseQuery, stem } from './query';

export function buildItems(c: Catalog): Item[] {
  const items: Item[] = c.plugins.map((p) => ({
    id: `plugin:${p.id}`, type: 'plugin', name: p.name, plugin: p.name, description: p.description,
    tags: [...p.keywords, p.category], tools: p.security.allowed_tools, body: p.readme_html.replace(/<[^>]+>/g, ' '),
    category: p.category, author: p.author, flags: p.security.flags,
    hasHooks: p.security.hooks.length > 0, hasMcp: p.security.mcp_servers.length > 0,
    hasBash: p.security.allowed_tools.includes('Bash') || p.security.flags.includes('runs_shell'),
  }));
  const byPlugin = new Map(c.plugins.map((p) => [p.id, p]));
  for (const a of c.artifacts) {
    const p = byPlugin.get(a.plugin)!;
    items.push({
      id: a.id, type: a.type, name: a.name, plugin: a.plugin, description: a.description,
      tags: a.tags, tools: a.tools, body: a.body_excerpt, category: p.category, author: p.author,
      flags: p.security.flags, hasHooks: p.security.hooks.length > 0, hasMcp: p.security.mcp_servers.length > 0,
      hasBash: a.tools.includes('Bash') || p.security.flags.includes('runs_shell'),
    });
  }
  return items;
}

export const FIELD_BOOST = { name: 4, tags: 3, description: 2, plugin: 1.5, body: 1 };

export interface SearchHit { id: string; lex: number }

export class SearchEngine {
  readonly items: Item[];
  private byId: Map<string, Item>;
  private ms: MiniSearch;

  constructor(items: Item[]) {
    this.items = items;
    this.byId = new Map(items.map((i) => [i.id, i]));
    this.ms = new MiniSearch({
      fields: ['name', 'tags', 'description', 'plugin', 'body'],
      storeFields: [],
      processTerm: (t) => stem(t),
      extractField: (doc: any, field) => (Array.isArray(doc[field]) ? doc[field].join(' ') : doc[field]),
    });
    this.ms.addAll(items);
  }

  get(id: string) { return this.byId.get(id); }

  /** Returns hits (best first) and the type inferred from the query, if any. */
  search(raw: string, explicitType?: ItemType | null): { hits: SearchHit[]; inferredType: ItemType | null; typeDropped: boolean } {
    const q = parseQuery(raw);
    const typeFilter = explicitType ?? q.type;
    if (!q.expanded.length) {
      let list = this.items;
      if (typeFilter) list = list.filter((i) => i.type === typeFilter);
      return { hits: list.map((i) => ({ id: i.id, lex: 0 })), inferredType: q.type, typeDropped: false };
    }
    const run = (t: ItemType | null) => {
      const res = this.ms.search(q.expanded.join(' '), {
        prefix: true, fuzzy: 0.2, combineWith: 'OR', boost: FIELD_BOOST,
        // original (non-synonym) terms count more than expansions
        boostDocument: undefined,
        filter: t ? (r) => this.byId.get(r.id)!.type === t : undefined,
      });
      const max = res[0]?.score || 1;
      return res.map((r) => ({ id: String(r.id), lex: r.score / max }));
    };
    let hits = run(typeFilter);
    let typeDropped = false;
    if (!hits.length && typeFilter && !explicitType) { hits = run(null); typeDropped = true; }
    return { hits, inferredType: q.type, typeDropped };
  }
}
