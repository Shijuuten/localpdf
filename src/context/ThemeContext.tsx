import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { load, save } from './storage';

const Ctx = createContext<{ dark: boolean; toggleTheme: () => void } | null>(null);
const query = '(prefers-color-scheme: dark)';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState(() => load('theme'));
  const [system, setSystem] = useState(() => matchMedia(query).matches);
  const dark = choice ? choice === 'dark' : system;

  useEffect(() => {
    const mq = matchMedia(query);
    const onChange = () => setSystem(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  const toggleTheme = () => {
    const next = dark ? 'light' : 'dark';
    save('theme', next);
    setChoice(next);
  };
  return <Ctx.Provider value={{ dark, toggleTheme }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx)!;
