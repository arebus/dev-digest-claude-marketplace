import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import type { Catalog, Item, ItemType } from '../types';
import type { SearchEngine } from '../search/engine';
import { parseQuery, stem } from '../search/query';
import { href, type Route } from '../router';
import { InstallBlock } from '../components/InstallBlock';
import { Card } from '../components/Card';
import { SemanticToggle, useSemantic } from '../search/semantic';

const EXAMPLES = ['скіл для рев\'ю PR', 'agent for running tests', 'хук безпеки', 'commit message'];
const HAS = ['hooks', 'mcp', 'bash'] as const;
type Has = (typeof HAS)[number];

interface Props {
  catalog: Catalog;
  engine: SearchEngine;
  route: Route;
  replace: (path: string[], params: URLSearchParams) => void;
}

export function Home({ catalog, engine, route, replace }: Props) {
  const { t } = useI18n();
  const p = route.params;
  const q = p.get('q') ?? '';
  const explicitType = (p.get('type') as ItemType | null) || null;
  const f = { cat: p.get('cat'), plugin: p.get('plugin'), tag: p.get('tag'), author: p.get('author') };
  const has = (p.get('has') ?? '').split(',').filter(Boolean) as Has[];
  const inputRef = useRef<HTMLInputElement>(null);
  const [showFilters, setShowFilters] = useState(false);

  const setParam = (k: string, v: string | null) => {
    const np = new URLSearchParams(route.params);
    if (v) np.set(k, v); else np.delete(k);
    replace([], np);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const lexical = useMemo(() => engine.search(q, explicitType), [engine, q, explicitType]);
  const semantic = useSemantic(catalog, q);
  const effectiveType = explicitType ?? (lexical.typeDropped ? null : lexical.inferredType);
  const merged = useMemo(
    () => semantic.merge(lexical.hits, q, (id) => !effectiveType || engine.get(id)?.type === effectiveType),
    [semantic, lexical.hits, q, effectiveType, engine],
  );

  const parsed = useMemo(() => parseQuery(q), [q]);
  const terms = useMemo(() => [...new Set(parsed.expanded.map(stem))], [parsed]);

  const base = merged
    .map((h) => engine.get(h.id))
    .filter((i): i is Item => !!i);

  const matches = (i: Item, skip?: keyof typeof f | 'has') =>
    (skip === 'cat' || !f.cat || i.category === f.cat) &&
    (skip === 'plugin' || !f.plugin || i.plugin === f.plugin) &&
    (skip === 'tag' || !f.tag || i.tags.includes(f.tag)) &&
    (skip === 'author' || !f.author || i.author === f.author) &&
    (skip === 'has' || has.every((h) => (h === 'hooks' ? i.hasHooks : h === 'mcp' ? i.hasMcp : i.hasBash)));

  const shown = base.filter((i) => matches(i));
  const facet = (key: keyof typeof f, get: (i: Item) => string[]) => {
    const m = new Map<string, number>();
    for (const i of base.filter((x) => matches(x, key))) for (const v of new Set(get(i))) m.set(v, (m.get(v) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const typeFacet = (() => {
    const m = new Map<string, number>();
    for (const i of base) m.set(i.type, (m.get(i.type) ?? 0) + 1);
    return [...m.entries()];
  })();

  const anyFilter = !!(q || explicitType || f.cat || f.plugin || f.tag || f.author || has.length);

  // Render function, not a component: defining a component inside Home remounts inputs on every render.
  const facetBlock = (label: string, k: keyof typeof f, values: [string, number][]) =>
    values.length ? (
      <fieldset key={k}>
        <legend>{label}</legend>
        {values.map(([v, n]) => (
          <label key={v} className="check">
            <input type="radio" name={k} checked={f[k] === v} onChange={() => setParam(k, f[k] === v ? null : v)}
              onClick={() => f[k] === v && setParam(k, null)} />
            {v} <span className="muted">{n}</span>
          </label>
        ))}
      </fieldset>
    ) : null;

  if (!catalog.plugins.length) {
    return (<><InstallBlock catalog={catalog} /><p className="muted center">{t.empty}</p></>);
  }

  return (
    <>
      <InstallBlock catalog={catalog} />
      <div className="searchbar">
        <label htmlFor="q" className="sr-only">{t.searchLabel}</label>
        <input
          id="q" ref={inputRef} type="search" autoFocus={window.matchMedia('(min-width: 800px)').matches}
          value={q} placeholder={t.searchPlaceholder} autoComplete="off"
          onChange={(e) => setParam('q', e.target.value)}
        />
        <SemanticToggle state={semantic} />
      </div>
      {!q && (
        <p className="muted small examples">
          {t.examples}:{' '}
          {EXAMPLES.map((ex) => (
            <a key={ex} href={href([], { q: ex })} className="chip">{ex}</a>
          ))}
        </p>
      )}
      <div className="layout">
        <aside className={`filters ${showFilters ? 'open' : ''}`} aria-label={t.filters}>
          <div className="filters-head">
            <h2>{t.filters}</h2>
            {anyFilter && <a href="#/" className="small">{t.reset}</a>}
          </div>
          <fieldset>
            <legend>{t.type}</legend>
            {typeFacet.map(([v, n]) => (
              <label key={v} className="check">
                <input type="radio" name="type" checked={effectiveType === v}
                  onChange={() => setParam('type', v)} onClick={() => effectiveType === v && setParam('type', null)} />
                {t.types[v as ItemType]} <span className="muted">{n}</span>
              </label>
            ))}
          </fieldset>
          {facetBlock(t.category, "cat", facet('cat', (i) => [i.category]))}
          {facetBlock(t.plugin, "plugin", facet('plugin', (i) => [i.plugin]))}
          {facetBlock(t.author, "author", facet('author', (i) => [i.author].filter(Boolean)))}
          {facetBlock(t.tag, "tag", facet('tag', (i) => i.tags))}
          <fieldset>
            <legend>{t.has}</legend>
            {HAS.map((h) => (
              <label key={h} className="check">
                <input type="checkbox" checked={has.includes(h)}
                  onChange={() => setParam('has', (has.includes(h) ? has.filter((x) => x !== h) : [...has, h]).join(','))} />
                {h === 'hooks' ? t.hasHooks : h === 'mcp' ? t.hasMcp : t.hasBash}
              </label>
            ))}
          </fieldset>
        </aside>
        <section className="results" aria-label="results">
          <div className="results-head">
            <button className="btn only-mobile" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>{t.filters}</button>
            <p role="status" aria-live="polite">{anyFilter ? t.results(shown.length) : t.all}</p>
          </div>
          {lexical.typeDropped && <p className="notice">{t.typeDropped}</p>}
          {shown.length === 0 ? (
            <div className="empty">
              <h3>{t.nothing}</h3>
              <p className="muted">{t.nothingHint}</p>
              <a className="btn" href={`https://github.com/${catalog.marketplace.repo}/issues/new?title=${encodeURIComponent(`Plugin request: ${q}`)}`} target="_blank" rel="noopener noreferrer">{t.suggest}</a>
            </div>
          ) : (
            <div className="grid">
              {shown.map((i) => <Card key={i.id} item={i} catalog={catalog} terms={terms} />)}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
