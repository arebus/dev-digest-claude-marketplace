import { useI18n } from '../i18n';
import type { Catalog } from '../types';
import { href } from '../router';
import { useBundle } from '../bundle';
import { CommandRow } from '../components/CopyButton';
import { SecurityCard } from '../components/SecurityCard';

const fmt = (d: string | null, lang: string) => (d ? new Date(d).toLocaleDateString(lang) : '—');

export function PluginPage({ catalog, id }: { catalog: Catalog; id: string }) {
  const { t, lang } = useI18n();
  const bundle = useBundle();
  const p = catalog.plugins.find((x) => x.id === id);
  if (!p) return <NotFound />;
  const arts = catalog.artifacts.filter((a) => a.plugin === p.id);
  const releases = catalog.changelog.filter((c) => c.plugin === p.id);
  const inBundle = bundle.ids.includes(p.id);
  return (
    <article className="page">
      <a href="#/" className="small">{t.back}</a>
      <h1>{p.name} <span className="badge type-plugin">{t.types.plugin}</span></h1>
      <p className="lead">{p.description}</p>
      <dl className="meta">
        <div><dt>{t.version}</dt><dd>{p.version ?? '—'}</dd></div>
        <div><dt>{t.author}</dt><dd>{p.author || '—'}</dd></div>
        <div><dt>{t.license}</dt><dd>{p.license ?? '—'}</dd></div>
        <div><dt>{t.category}</dt><dd>{p.category}</dd></div>
        <div><dt>{t.updated}</dt><dd>{fmt(p.updated_at, lang)}</dd></div>
        {p.path && <div><dt>{t.source}</dt><dd><a href={`https://github.com/${catalog.marketplace.repo}/tree/main/${p.path}`} target="_blank" rel="noopener noreferrer">{p.path}</a></dd></div>}
      </dl>
      <CommandRow command={p.install_command} />
      <p><button className="btn" onClick={() => bundle.toggle(p.id)}>{inBundle ? t.inBundle : t.addToBundle}</button></p>
      <SecurityCard sec={p.security} />
      {arts.length > 0 && (
        <section>
          <h2>{t.artifacts}</h2>
          <ul className="plain list">
            {arts.map((a) => (
              <li key={a.id}>
                <span className={`badge type-${a.type}`}>{t.types[a.type]}</span>{' '}
                <a href={href(['artifact', a.id])}>{a.name}</a>
                <span className="muted"> — {a.description}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.readme_html && (
        <section>
          <h2>{t.readme}</h2>
          <div className="prose" dangerouslySetInnerHTML={{ __html: p.readme_html }} />
        </section>
      )}
      <section>
        <h2>{t.releaseHistory}</h2>
        {releases.length ? (
          <ul className="plain">
            {releases.map((r) => (
              <li key={r.version + r.date}><b>{r.version}</b> <span className="muted">{fmt(r.date, lang)}</span> — {r.summary}</li>
            ))}
          </ul>
        ) : <p className="muted">{t.noReleases}</p>}
      </section>
    </article>
  );
}

export function NotFound() {
  const { t } = useI18n();
  return <p className="center muted">{t.notFound} · <a href="#/">{t.catalog}</a></p>;
}
