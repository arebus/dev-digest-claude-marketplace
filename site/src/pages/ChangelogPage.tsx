import { useState } from 'react';
import { useI18n } from '../i18n';
import type { Catalog } from '../types';

export function ChangelogPage({ catalog }: { catalog: Catalog }) {
  const { t, lang } = useI18n();
  const [plugin, setPlugin] = useState('');
  const list = catalog.changelog.filter((c) => !plugin || c.plugin === plugin);
  return (
    <article className="page">
      <a href="#/" className="small">{t.back}</a>
      <h1>{t.changelogTitle}</h1>
      <p className="row">
        <label>
          <span className="sr-only">{t.plugin}</span>
          <select value={plugin} onChange={(e) => setPlugin(e.target.value)}>
            <option value="">{t.allPlugins}</option>
            {catalog.plugins.map((p) => <option key={p.id}>{p.id}</option>)}
          </select>
        </label>
        <a href="./feed.xml">{t.rss}</a>
      </p>
      {list.length === 0 ? <p className="muted">{t.noReleases}</p> : (
        <ul className="plain list">
          {list.map((c) => (
            <li key={c.plugin + c.version + c.date}>
              <a href={`#/plugin/${encodeURIComponent(c.plugin)}`}>{c.plugin}</a> <b>{c.version}</b>{' '}
              <span className="muted">{new Date(c.date).toLocaleDateString(lang)}</span> — {c.summary}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
