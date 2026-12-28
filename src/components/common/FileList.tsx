import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../context/I18nContext';
import { formatBytes } from '../../utils/formatBytes';

export interface QueueItem { id: string; file: File }
interface Props { items: QueueItem[]; onChange: (items: QueueItem[]) => void }

export default function FileList({ items, onChange }: Props) {
  const { t } = useI18n();
  const [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  return (
    <ul className="divide-y divide-line">
      {items.map(({ id, file }, i) => (
        <li key={id} draggable className="flex items-center gap-2 py-2"
          onDragStart={(e) => { e.dataTransfer.setData('text/plain', id); setDrag(i); }}
          onDragEnd={() => setDrag(null)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, i); }}>
          <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <span className="font-mono text-xs tabular-nums text-muted">{formatBytes(file.size)}</span>
          <button className="p-2" aria-label={t('file.up')} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp size={16} /></button>
          <button className="p-2" aria-label={t('file.down')} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={16} /></button>
          <button className="p-2" aria-label={t('file.remove')} onClick={() => onChange(items.filter((x) => x.id !== id))}><X size={16} /></button>
        </li>
      ))}
    </ul>
  );
}
