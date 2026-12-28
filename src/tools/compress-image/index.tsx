import Workspace from '../../components/common/Workspace';
import { Download } from 'lucide-react';
import { useState } from 'react';
import Dropzone from '../../components/common/Dropzone';
import FileList, { type QueueItem } from '../../components/common/FileList';
import JobStatus from '../../components/common/JobStatus';
import { useI18n } from '../../context/I18nContext';
import { usePdfJob } from '../../hooks/usePdfJob';
import { formatBytes } from '../../utils/formatBytes';
import { downloadBlob } from '../../utils/memory';
import type { CompressOptions } from '../../workers/pdf.worker';

interface Result { name: string; before: number; blob: Blob }

export default function CompressImage() {
  const { t } = useI18n();
  const job = usePdfJob();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [options, setOptions] = useState<CompressOptions>({ format: 'keep', quality: 75, maxSide: 0 });
  const clear = () => { job.reset(); setResults([]); };
  const update = (next: QueueItem[]) => { clear(); setItems(next); };
  const set = (patch: Partial<CompressOptions>) => { clear(); setOptions({ ...options, ...patch }); };

  const compress = async () => {
    setResults([]);
    const files = items.map((i) => i.file);
    const blobs = (await job.run({ type: 'compress', files, options })) as Blob[];
    const used = new Set<string>();
    setResults(blobs.map((blob, i) => {
      const ext = blob.type.split('/')[1].replace('jpeg', 'jpg');
      const base = files[i].name.replace(/\.[^.]+$/, '');
      let name = `${base}.${ext}`;
      for (let n = 2; used.has(name); n++) name = `${base}_${n}.${ext}`;
      used.add(name);
      return { name, blob, before: files[i].size };
    }));
  };

  const downloadAll = async () => {
    const zip = new (await import('jszip')).default();
    results.forEach((r) => zip.file(r.name, r.blob));
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'images_compressed.zip');
  };

    return (
    <Workspace title={t('tool.compress-image.name')}
      settings={<>
      <fieldset className="space-y-3" disabled={job.busy}>
        <label className="block space-y-1">{t('p2i.format')}
          <select className="field" value={options.format} onChange={(e) => set({ format: e.target.value as CompressOptions['format'] })}>
            <option value="keep">{t('compress.keep')}</option>
            <option value="image/jpeg">JPG</option>
            <option value="image/png">PNG</option>
            <option value="image/webp">WebP</option>
          </select>
        </label>
        <label className="flex items-center justify-between gap-2">{t('p2i.quality')} <span className="font-mono tabular-nums">{options.quality}%</span>
          <input type="range" className="accent-accent" min={10} max={100} value={options.quality} onChange={(e) => set({ quality: Number(e.target.value) })} />
        </label>
        <label className="block space-y-1">{t('compress.maxSide')}
          <input type="number" min={0} className="field font-mono tabular-nums" value={options.maxSide || ''} onChange={(e) => set({ maxSide: Math.max(0, Math.floor(Number(e.target.value))) })} />
        </label>
      </fieldset>
      {options.format === 'image/png' && <p className="text-xs text-amber-600">{t('compress.pngNote')}</p>}
      </>}
      action={<button className="btn-primary" disabled={!items.length || job.busy} onClick={compress}>{t('compress.action')}</button>}>
      <Dropzone accept="image/jpeg,image/png,image/webp" multiple
        onFiles={(files) => update([...items, ...files.map((file) => ({ id: crypto.randomUUID(), file }))])} />
      <FileList items={items} onChange={update} />
      <JobStatus job={job} />
      
      {results.length > 0 && (
        <>
          <ul className="divide-y divide-line">
            {results.map((r) => {
              const change = Math.round((r.blob.size / r.before - 1) * 1000) / 10;
              return (
                <li key={r.name} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.name}</span>
                    <span className="block font-mono text-xs tabular-nums text-muted" title={`${r.before} B / ${r.blob.size} B`}>
                      {formatBytes(r.before)} → {formatBytes(r.blob.size)} ({change > 0 ? '+' : ''}{change}%)
                    </span>
                  </span>
                  <button className="p-2" aria-label={`${t('compress.download')} ${r.name}`} onClick={() => downloadBlob(r.blob, r.name)}><Download size={18} /></button>
                </li>
              );
            })}
          </ul>
          {results.length > 1 && <button className="btn-primary" onClick={downloadAll}>{t('compress.all')}</button>}
        </>
      )}
    </Workspace>
  );
}
