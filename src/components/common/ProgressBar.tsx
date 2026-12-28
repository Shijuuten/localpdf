import { useI18n } from '../../context/I18nContext';

export default function ProgressBar({ value, onCancel }: { value: number; onCancel: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3">
      <progress className="h-2 flex-1 accent-accent" max={100} value={value} aria-label={t('progress')} />
      <span className="font-mono tabular-nums">{Math.round(value)}%</span>
      <button className="rounded border border-line px-3 py-1 text-sm" onClick={onCancel}>{t('cancel')}</button>
    </div>
  );
}
