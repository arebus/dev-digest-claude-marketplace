import { useCallback, useEffect, useState } from 'react';

const KEY = 'bundle';
const read = (): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
};

/** Bundle of plugin ids, persisted in localStorage and shared between components. */
export function useBundle() {
  const [ids, setIds] = useState<string[]>(read);
  useEffect(() => {
    const on = () => setIds(read());
    window.addEventListener('bundle-change', on);
    return () => window.removeEventListener('bundle-change', on);
  }, []);
  const save = useCallback((next: string[]) => {
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event('bundle-change'));
  }, []);
  const toggle = (id: string) => save(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  return { ids, toggle, set: save };
}

export function bundleSettings(marketplace: { name: string; repo: string }, plugins: string[]) {
  return {
    extraKnownMarketplaces: {
      [marketplace.name]: { source: { source: 'github', repo: marketplace.repo } },
    },
    enabledPlugins: Object.fromEntries(plugins.map((p) => [`${p}@${marketplace.name}`, true])),
  };
}
