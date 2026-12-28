import { useState, type ReactNode } from 'react';
import { useI18n } from '../../context/I18nContext';
import { usePdfJob } from '../../hooks/usePdfJob';
import { formatBytes } from '../../utils/formatBytes';
import { downloadBlob } from '../../utils/memory';
import { parseRanges } from '../../utils/pageRanges';
import Dropzone from './Dropzone';
import JobStatus from './JobStatus';
import Workspace from './Workspace';

const mono = 'field font-mono tabular-nums';

export default function StampTool({ kind }: { kind: 'watermark-pdf' | 'page-numbers' }) {
  const { t } = useI18n();
  const job = usePdfJob();
  const numbers = kind === 'page-numbers';
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(0);
  const [range, setRange] = useState('');
  const [source, setSource] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [format, setFormat] = useState<'{n}' | '{n} / {N}'>('{n} / {N}');
  const [start, setStart] = useState(1);
  const [size, setSize] = useState(numbers ? 11 : 48);
  const [opacity, setOpacity] = useState(numbers ? 100 : 25);
  const [rotate, setRotate] = useState(numbers ? 0 : 45);
  const [position, setPosition] = useState(numbers ? 7 : 4);

  const useImage = !numbers && source === 'image';
  const pages = !count ? null
    : range.trim() ? parseRanges(range, count)?.flat() ?? null
    : Array.from({ length: count }, (_, i) => i);
  const badText = !numbers && !useImage && /[^\x20-\x7E\xA0-\xFF]/.test(text);
  const ready = file && pages && (numbers || (useImage ? image : text.trim() && !badText));

  const load = async (next: File) => {
    setFile(next);
    setCount(0);
    setCount((await job.run({ type: 'count', file: next })) as number);
  };

  const apply = async () => {
    const result = await job.run({
      type: 'stamp', file: file!, pages: [...new Set(pages!)].sort((a, b) => a - b),
      stamp: {
        format: numbers ? format : undefined, text, image: useImage ? image! : undefined,
        start, size: useImage ? Math.min(size, 100) : size, opacity, rotate, position,
      },
    });
    downloadBlob(result as Blob, `${file!.name.replace(/\.pdf$/i, '')}_${numbers ? 'numbered' : 'watermarked'}.pdf`);
  };

  const slider = (label: string, value: number, set: (v: number) => void, min: number, max: number, unit: string): ReactNode => (
    <label className="block">
      <span className="flex justify-between">{label}<span className="font-mono tabular-nums">{value}{unit}</span></span>
      <input type="range" className="w-full accent-accent" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} />
    </label>
  );

  return (
    <Workspace title={t(`tool.${kind}.name`)}
      action={<button className="btn-primary" disabled={!ready || job.busy} onClick={apply}>{t('stamp.action')}</button>}
      settings={
        <fieldset className="space-y-3" disabled={job.busy}>
          {numbers ? (
            <>
              <label className="block">{t('stamp.format')}
                <select className={mono} value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
                  <option value="{n}">1</option>
                  <option value="{n} / {N}">1 / N</option>
                </select>
              </label>
              <label className="block">{t('stamp.start')}
                <input type="number" min={0} className={mono} value={start} onChange={(e) => setStart(Math.max(0, Math.floor(Number(e.target.value))))} />
              </label>
            </>
          ) : (
            <>
              <select className="field" aria-label={t('stamp.type')} value={source} onChange={(e) => { setSource(e.target.value as typeof source); setSize(e.target.value === 'image' ? 40 : 48); }}>
                <option value="text">{t('stamp.text')}</option>
                <option value="image">{t('stamp.image')}</option>
              </select>
              {useImage ? (
                <input type="file" className="w-full text-xs" aria-label={t('stamp.image')} accept="image/png,image/jpeg" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
              ) : (
                <input className="field" aria-label={t('stamp.text')} placeholder={t('stamp.text')} maxLength={80} value={text} onChange={(e) => setText(e.target.value)} />
              )}
              {badText && <p role="alert" className="text-xs text-amber-600">{t('stamp.badText')}</p>}
              {slider(t('stamp.opacity'), opacity, setOpacity, 5, 100, '%')}
              {slider(t('stamp.rotation'), rotate, setRotate, -90, 90, '°')}
            </>
          )}
          {slider(t('stamp.size'), size, setSize, useImage ? 10 : 8, useImage ? 100 : 120, useImage ? '%' : ' pt')}
          <div className="grid w-24 grid-cols-3 gap-1" role="group" aria-label={t('stamp.position')}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].filter((p) => !numbers || p < 3 || p > 5).map((p) => (
              <button key={p} type="button" aria-label={`${t('stamp.position')} ${p + 1}`} aria-pressed={position === p} onClick={() => setPosition(p)}
                className={`h-7 rounded border ${position === p ? 'border-accent bg-accent' : 'border-line bg-subtle'}`} />
            ))}
          </div>
          <label className="block">{t('split.input')}
            <input className={mono} placeholder="1-3, 5" value={range} onChange={(e) => setRange(e.target.value)} />
          </label>
          {count > 0 && !pages && <p role="alert" className="text-xs text-amber-600">{t('split.invalid')} <span className="font-mono tabular-nums">1–{count}</span></p>}
        </fieldset>
      }>
      <Dropzone accept="application/pdf,.pdf" onFiles={([next]) => load(next)} />
      {file && (
        <p className="flex justify-between gap-3">
          <span className="truncate">{file.name}</span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{count > 0 && `${count} ${t('split.pages')} · `}{formatBytes(file.size)}</span>
        </p>
      )}
      <JobStatus job={job} />
    </Workspace>
  );
}
