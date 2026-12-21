import { useEffect, useState, useCallback } from 'react';

export interface Route { path: string[]; params: URLSearchParams }

function parse(): Route {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [p, q = ''] = raw.split('?');
  return { path: p.split('/').filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(q) };
}

export function href(path: string[], params?: URLSearchParams | Record<string, string>): string {
  const sp = params instanceof URLSearchParams ? params : new URLSearchParams(params ?? {});
  const q = sp.toString();
  return `#/${path.map(encodeURIComponent).join('/')}${q ? `?${q}` : ''}`;
}

export function useRoute() {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  /** Replace (not push) so typing in the search box doesn't flood history. */
  const replace = useCallback((path: string[], params: URLSearchParams) => {
    history.replaceState(null, '', href(path, params));
    setRoute({ path, params });
  }, []);
  return { route, replace };
}
