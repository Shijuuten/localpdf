import { useI18n } from '../context/I18nContext';

export default function Privacy() {
  const { t } = useI18n();
  return (
    <article className="max-w-prose space-y-4">
      <h1 className="text-lg font-semibold tracking-tight">{t('privacy.title')}</h1>
      <p>{t('privacy.body')}</p>
      <h2 className="text-sm font-medium">{t('privacy.verify')}</h2>
      <ol className="list-decimal space-y-2 pl-5">
        <li>{t('privacy.step1')}</li>
        <li>{t('privacy.step2')}</li>
        <li>{t('privacy.step3')}</li>
      </ol>
    </article>
  );
}
