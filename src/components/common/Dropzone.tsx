import { Upload } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../context/I18nContext';

interface Props { accept: string; multiple?: boolean; onFiles: (files: File[]) => void }

const matches = (file: File, accept: string) =>
  accept.split(',').map((a) => a.trim().toLowerCase()).some((a) =>
    a.startsWith('.') ? file.name.toLowerCase().endsWith(a)
    : a.endsWith('/*') ? file.type.startsWith(a.slice(0, -1))
    : file.type === a);

export default function Dropzone({ accept, multiple, onFiles }: Props) {
  const { t } = useI18n();
  const [over, setOver] = useState(false);
  const emit = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) => matches(f, accept));
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <label
      className={`flex cursor-pointer flex-col items-center gap-2 rounded-md border border-dashed bg-subtle p-6 text-center focus-within:border-accent ${over ? 'border-accent' : 'border-strong'}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); emit(e.dataTransfer.files); }}
    >
      <Upload className="h-4 w-4 text-muted" strokeWidth={1.5} />
      <span>{t('drop.title')}</span>
      <input type="file" className="sr-only" accept={accept} multiple={multiple}
        onChange={(e) => { emit(e.target.files); e.target.value = ''; }} />
    </label>
  );
}
