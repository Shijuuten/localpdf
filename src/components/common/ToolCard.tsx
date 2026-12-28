import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../context/I18nContext';
import { tints, type tools } from '../../tools';

export default function ToolCard({ tool }: { tool: (typeof tools)[number] }) {
  const { t } = useI18n();
  const Icon = tool.icon;
  return (
    <Link to={`/tools/${tool.id}`} className="flex items-center gap-3 rounded-md border border-line bg-surface p-4 transition-colors duration-150 hover:border-strong">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-md ${tints[tool.group]}`}>
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{t(`tool.${tool.id}.name`)}</span>
        <span className="block text-xs text-muted">{t(`tool.${tool.id}.desc`)}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.5} />
    </Link>
  );
}
