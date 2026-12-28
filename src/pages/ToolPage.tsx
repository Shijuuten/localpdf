import { Link, Navigate, useParams } from 'react-router-dom';
import { useI18n } from '../context/I18nContext';
import { tools } from '../tools';

// Placeholder: Step 2 onwards replaces this with one lazy route per tool.
export default function ToolPage() {
  const { t } = useI18n();
  const { id } = useParams();
  const tool = tools.find((x) => x.id === id);
  if (!tool) return <Navigate to="/" replace />;
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold tracking-tight">{t(`tool.${tool.id}.name`)}</h1>
      <p>{t('soon')}</p>
      <Link to="/" className="underline">{t('nav.home')}</Link>
    </div>
  );
}
