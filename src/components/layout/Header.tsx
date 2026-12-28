import { Moon, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../context/I18nContext';
import { useTheme } from '../../context/ThemeContext';

export default function Header() {
  const { t, lang, toggleLang } = useI18n();
  const { dark, toggleTheme } = useTheme();
  const btn = 'grid h-8 min-w-8 place-items-center rounded border border-line px-2 text-xs font-medium';
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-surface">
      <div className="mx-auto w-full max-w-5xl px-6 flex h-14 items-center justify-between">
      <div className="flex items-center gap-3">
        <Link to="/" className="font-semibold tracking-tight">LocalPDF</Link>
        <span className="flex items-center gap-1.5 text-xs text-muted" title={t('trust')}><span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />{t('local')}</span>
      </div>
      <div className="flex gap-2">
        <button className={btn} onClick={toggleLang} aria-label={t('lang.toggle')}><span><b className={lang === 'en' ? '' : 'font-normal text-muted'}>EN</b> | <b className={lang === 'id' ? '' : 'font-normal text-muted'}>ID</b></span></button>
        <button className={btn} onClick={toggleTheme} aria-label={t('theme.toggle')}>
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
      </div>
    </header>
  );
}
