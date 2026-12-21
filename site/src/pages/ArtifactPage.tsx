import { useI18n } from '../i18n';
import type { Catalog } from '../types';
import { href } from '../router';
import { CommandRow } from '../components/CopyButton';
import { FlagBadges } from '../components/SecurityCard';
import { NotFound } from './PluginPage';

export function ArtifactPage({ catalog, id }: { catalog: Catalog; id: string }) {
  const { t } = useI18n();
  const a = catalog.artifacts.find((x) => x.id === id);
  if (!a) return <NotFound />;
  const p = catalog.plugins.find((x) => x.id === a.plugin)!;
  const siblings = catalog.artifacts.filter((x) => x.plugin === a.plugin && x.id !== a.id);
  const sharing = (x: typeof a) => x.tags.filter((tag) => a.tags.includes(tag)).length;
  const related = catalog.artifacts
    .filter((x) => x.id !== a.id && x.plugin !== a.plugin && sharing(x) > 0)
    .sort((x, y) => sharing(y) - sharing(x))
    .slice(0, 5);
  return (
    <article className="page">
      <a href="#/" className="small">{t.back}</a>
      <h1>{a.name} <span className={`badge type-${a.type}`}>{t.types[a.type]}</span></h1>
      <p className="muted">
        <a href={href(['plugin', p.id])}>{p.name}</a> · v{a.version ?? '?'}
      </p>
      <p className="lead">{a.description}</p>
      {a.tools.length > 0 && (
        <p>{t.secTools}: {a.tools.map((x) => <code className="tag" key={x}>{x}</code>)}</p>
      )}
      <p><FlagBadges flags={p.security.flags} /></p>
      <CommandRow command={p.install_command} />
      {a.body_html && <div className="prose" dangerouslySetInnerHTML={{ __html: a.body_html }} />}
      <p>
        <a href={a.source_url} target="_blank" rel="noopener noreferrer">{t.source}</a>
        <span className="muted"> · <code>{a.path}</code></span>
      </p>
      {siblings.length > 0 && (
        <section>
          <h2>{t.artifacts} · {p.name}</h2>
          <ul className="plain">{siblings.map((s) => <li key={s.id}><a href={href(['artifact', s.id])}>{s.name}</a> <span className="muted">({t.types[s.type]})</span></li>)}</ul>
        </section>
      )}
      {related.length > 0 && (
        <section>
          <h2>{t.related}</h2>
          <ul className="plain">{related.map((s) => <li key={s.id}><a href={href(['artifact', s.id])}>{s.name}</a> <span className="muted">({s.plugin})</span></li>)}</ul>
        </section>
      )}
    </article>
  );
}
