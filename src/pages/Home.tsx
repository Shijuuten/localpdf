import { useState } from 'react';
import ToolCard from '../components/common/ToolCard';
import { useI18n } from '../context/I18nContext';
import { tools, type Category } from '../tools';

const filters: ('all' | Category)[] = ['all', 'pdf', 'image', 'convert', 'security'];

export default function Home() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<'all' | Category>('all');
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const shown = tools.filter((x) =>
    (filter === 'all' || x.category === filter) &&
    `${t(`tool.${x.id}.name`)} ${t(`tool.${x.id}.desc`)}`.toLowerCase().includes(q));
  return (
    <>
      <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
        placeholder={t('search')} aria-label={t('search')}
        className="w-full rounded border border-line bg-surface px-3 py-2" />
      <div className="my-3 flex flex-wrap gap-3 border-b border-line">
        {filters.map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`border-b-2 px-1 py-1.5 ${filter === f ? 'border-accent font-medium' : 'border-transparent text-muted'}`}>
            {t(`cat.${f}`)}
          </button>
        ))}
      </div>
      {shown.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((x) => <ToolCard key={x.id} tool={x} />)}
        </div>
      ) : <p className="text-muted">{t('noResults')}</p>}
    </>
  );
}
