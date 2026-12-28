import { Link } from 'react-router-dom';
import { useI18n } from '../../context/I18nContext';

// Set your repository URL here; the link stays hidden while it is empty.
const REPO_URL = '';

export default function Footer() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-line text-xs text-muted">
      <div className="mx-auto w-full max-w-5xl px-6 flex flex-wrap justify-between gap-3 py-4">
      <span>{t('trust')}</span>
      <span className="flex gap-4">
        <Link to="/privacy" className="underline">{t('nav.privacy')}</Link>
        {REPO_URL && <a href={REPO_URL} rel="noreferrer" className="underline">{t('footer.source')}</a>}
      </span>
      </div>
    </footer>
  );
}
