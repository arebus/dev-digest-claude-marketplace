import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Catalog } from '../types';
import type { SearchHit } from './engine';
import { parseQuery } from './query';
import { hybridMerge } from './hybrid';
import { useI18n } from '../i18n';

const MODEL_MB = '120';

type Status = 'checking' | 'off' | 'loading' | 'ready' | 'unavailable';

export interface SemanticState {
  status: Status;
  enable: () => void;
  disable: () => void;
  merge: (lex: SearchHit[], q: string, allow: (id: string) => boolean) => SearchHit[];
}

const hasTerms = (q: string) => parseQuery(q).terms.length > 0;

export function useSemantic(_catalog: Catalog, q: string): SemanticState {
  const [status, setStatus] = useState<Status>('checking');
  const worker = useRef<Worker | null>(null);
  const store = useRef<{ ids: string[]; dim: number; vecs: Float32Array } | null>(null);
  const seq = useRef(0);
  const [scores, setScores] = useState<{ q: string; map: Map<string, number> } | null>(null);
  const pending = useRef<Map<number, string>>(new Map());

  const start = useCallback(async () => {
    setStatus('loading');
    try {
      const [meta, bin] = await Promise.all([
        fetch('./embeddings.meta.json').then((r) => (r.ok ? r.json() : Promise.reject())),
        fetch('./embeddings.bin').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())),
      ]);
      store.current = { ids: meta.ids, dim: meta.dim, vecs: new Float32Array(bin) };
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      w.onmessage = (e: MessageEvent) => {
        const m = e.data;
        if (m.type === 'ready') setStatus('ready');
        else if (m.type === 'error') { setStatus('unavailable'); w.terminate(); worker.current = null; }
        else if (m.type === 'vec') {
          const text = pending.current.get(m.id);
          const s = store.current;
          if (text === undefined || !s) return;
          const map = new Map<string, number>();
          s.ids.forEach((id, i) => {
            let dot = 0;
            const off = i * s.dim;
            for (let d = 0; d < s.dim; d++) dot += s.vecs[off + d] * m.vec[d]; // both L2-normalized
            map.set(id, dot);
          });
          setScores({ q: text, map });
        }
      };
      w.postMessage({ type: 'init' });
    } catch {
      setStatus('unavailable');
    }
  }, []);

  // Check once whether the build shipped embeddings; auto-start if the user opted in before.
  useEffect(() => {
    fetch('./embeddings.meta.json', { method: 'HEAD' })
      .then((r) => {
        if (!r.ok) return setStatus('unavailable');
        if (localStorage.getItem('semantic') === '1' && typeof WebAssembly === 'object') start();
        else setStatus('off');
      })
      .catch(() => setStatus('unavailable'));
    return () => worker.current?.terminate();
  }, [start]);

  // Embed the query (debounced) once the model is ready.
  useEffect(() => {
    if (status !== 'ready' || !hasTerms(q)) return;
    const h = window.setTimeout(() => {
      const id = ++seq.current;
      pending.current.set(id, q);
      worker.current?.postMessage({ type: 'embed', id, text: q });
    }, 250);
    return () => window.clearTimeout(h);
  }, [q, status]);

  const enable = useCallback(() => {
    localStorage.setItem('semantic', '1');
    if (typeof WebAssembly !== 'object') return setStatus('unavailable');
    start();
  }, [start]);

  const disable = useCallback(() => {
    localStorage.removeItem('semantic');
    worker.current?.terminate();
    worker.current = null;
    setScores(null);
    setStatus('off');
  }, []);

  return useMemo<SemanticState>(
    () => ({
      status, enable, disable,
      merge(lex, query, allow) {
        if (status !== 'ready' || !hasTerms(query) || scores?.q !== query) return lex;
        return hybridMerge(lex, scores.map, allow);
      },
    }),
    [status, scores, enable, disable],
  );
}

export function SemanticToggle({ state }: { state: SemanticState }) {
  const { t } = useI18n();
  switch (state.status) {
    case 'checking':
    case 'unavailable':
      return null; // silently fall back to lexical search
    case 'loading':
      return <button className="btn" disabled>{t.semanticLoading}</button>;
    case 'ready':
      return <button className="btn btn-ok" onClick={state.disable} title={t.semanticOn}>✦ {t.semantic}</button>;
    default:
      return <button className="btn" onClick={state.enable} title={t.semanticHint(MODEL_MB)}>✦ {t.semantic}</button>;
  }
}
