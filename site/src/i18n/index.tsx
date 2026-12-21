import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { dicts, type Dict, type Lang } from './dict';

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: Dict }>(null as never);

function initialLang(): Lang {
  const saved = localStorage.getItem('lang');
  if (saved === 'uk' || saved === 'en') return saved;
  return navigator.language.toLowerCase().startsWith('uk') ? 'uk' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const setLang = (l: Lang) => { localStorage.setItem('lang', l); setLangState(l); };
  return <Ctx.Provider value={{ lang, setLang, t: dicts[lang] }}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
