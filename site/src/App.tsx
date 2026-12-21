import { useEffect, useMemo, useState } from 'react';
import { useI18n } from './i18n';
import type { Catalog } from './types';
import { SearchEngine, buildItems } from './search/engine';
import { useRoute } from './router';
import { useBundle } from './bundle';
import { Home } from './pages/Home';
import { PluginPage, NotFound } from './pages/PluginPage';
import { ArtifactPage } from './pages/ArtifactPage';
import { BundlePage } from './pages/BundlePage';
import { ChangelogPage } from './pages/ChangelogPage';
import { ScaffoldPage } from './pages/ScaffoldPage';

function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);
  return [theme, setTheme] as const;
}

export function App() {
  const { t, lang, setLang } = useI18n();
  const [theme, setTheme] = useTheme();
  const { route, replace } = useRoute();
  const bundle = useBundle();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch('./catalog.json')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setCatalog)
      .catch(() => setError(true));
  }, []);

  const engine = useMemo(() => (catalog ? new SearchEngine(buildItems(catalog)) : null), [catalog]);
  useEffect(() => { document.title = t.appTitle; }, [t]);

  const [page, id] = route.path;
  return (
    <>
      <header className="topbar">
        <a href="#/" className="brand">◆ {t.appTitle}</a>
        <nav aria-label="main">
          <a href="#/">{t.catalog}</a>
          <a href="#/changelog">{t.changelog}</a>
          <a href="#/new">{t.newPlugin}</a>
          <a href={`#/bundle${bundle.ids.length ? `?p=${bundle.ids.join(',')}` : ''}`}>{t.bundle}{bundle.ids.length ? ` (${bundle.ids.length})` : ''}</a>
        </nav>
        <div className="controls">
          <button className="btn btn-small" aria-label={t.lang} onClick={() => setLang(lang === 'uk' ? 'en' : 'uk')}>{lang === 'uk' ? 'EN' : 'UK'}</button>
          <button className="btn btn-small" aria-label={t.theme} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? `☀ ${t.light}` : `☾ ${t.dark}`}
          </button>
        </div>
      </header>
      <main>
        {error && <p className="center notice">{t.loadError}</p>}
        {!catalog && !error && <p className="center muted">{t.loading}</p>}
        {catalog && engine && (
          page === 'plugin' && id ? <PluginPage catalog={catalog} id={id} /> :
          page === 'artifact' && id ? <ArtifactPage catalog={catalog} id={id} /> :
          page === 'bundle' ? <BundlePage catalog={catalog} route={route} replace={replace} /> :
          page === 'changelog' ? <ChangelogPage catalog={catalog} /> :
          page === 'new' ? <ScaffoldPage catalog={catalog} /> :
          !page ? <Home catalog={catalog} engine={engine} route={route} replace={replace} /> :
          <NotFound />
        )}
      </main>
      <footer className="foot muted small">
        {catalog && <>{t.generated}: {new Date(catalog.generated_at).toLocaleString(lang)} · <code>{catalog.commit.slice(0, 7)}</code> · </>}
        <a href="./llms.txt">llms.txt</a> · <a href="./catalog.json">catalog.json</a> · <a href="./feed.xml">RSS</a>
      </footer>
    </>
  );
}
