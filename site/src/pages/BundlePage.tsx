import { useEffect } from 'react';
import { useI18n } from '../i18n';
import type { Catalog } from '../types';
import { bundleSettings, useBundle } from '../bundle';
import { CopyButton } from '../components/CopyButton';
import { FlagBadges } from '../components/SecurityCard';
import type { Route } from '../router';

export function BundlePage({ catalog, route, replace }: { catalog: Catalog; route: Route; replace: (p: string[], q: URLSearchParams) => void }) {
  const { t } = useI18n();
  const bundle = useBundle();
  const urlIds = (route.params.get('p') ?? '').split(',').filter(Boolean);

  // A shared link (?p=a,b) seeds the bundle once; after that the bundle drives the URL.
  useEffect(() => {
    if (urlIds.length && bundle.ids.join() !== urlIds.join()) bundle.set(urlIds.filter((i) => catalog.plugins.some((p) => p.id === i)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const np = new URLSearchParams();
    if (bundle.ids.length) np.set('p', bundle.ids.join(','));
    if (np.toString() !== route.params.toString()) replace(['bundle'], np);
  }, [bundle.ids]); // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = catalog.plugins.filter((p) => bundle.ids.includes(p.id));
  const json = JSON.stringify(bundleSettings(catalog.marketplace, chosen.map((p) => p.id)), null, 2);
  const risky = chosen.some((p) => p.security.flags.length > 0);

  const download = () => {
    const url = URL.createObjectURL(new Blob([json + '\n'], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'settings.json' });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <article className="page">
      <a href="#/" className="small">{t.back}</a>
      <h1>{t.bundleTitle}</h1>
      {chosen.length === 0 ? <p className="muted">{t.bundleEmpty}</p> : (
        <>
          <ul className="plain list">
            {chosen.map((p) => (
              <li key={p.id}>
                <a href={`#/plugin/${encodeURIComponent(p.id)}`}>{p.name}</a> <FlagBadges flags={p.security.flags} />{' '}
                <button className="btn btn-small" onClick={() => bundle.toggle(p.id)}>{t.remove}</button>
              </li>
            ))}
          </ul>
          {risky && <p className="notice">{t.bundleWarn}</p>}
          <p>{t.bundleSettings}</p>
          <pre className="code" data-copy-root><code>{json}</code></pre>
          <p className="row">
            <CopyButton text={json} />
            <button className="btn" onClick={download}>{t.download}</button>
          </p>
          <p>{t.bundleCommands}</p>
          <pre className="code"><code>{[catalog.marketplace.add_command, ...chosen.map((p) => p.install_command)].join('\n')}</code></pre>
          <CopyButton text={[catalog.marketplace.add_command, ...chosen.map((p) => p.install_command)].join('\n')} />
        </>
      )}
    </article>
  );
}
