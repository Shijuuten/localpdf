import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import en from '../locales/en.json';
import id from '../locales/id.json';
import { load, save } from './storage';

export type Lang = 'en' | 'id';
export type TKey = keyof typeof en;
const dict: Record<Lang, Record<TKey, string>> = { en, id };

const Ctx = createContext<{ lang: Lang; toggleLang: () => void; t: (k: TKey) => string } | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (load('lang') === 'id' ? 'id' : 'en'));
  useEffect(() => {
    document.documentElement.lang = lang;
    save('lang', lang);
  }, [lang]);
  const value = { lang, toggleLang: () => setLang((l) => (l === 'en' ? 'id' : 'en')), t: (k: TKey) => dict[lang][k] };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx)!;
