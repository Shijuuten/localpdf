import Workspace from '../../components/common/Workspace';
import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../components/common/Dropzone';
import JobStatus from '../../components/common/JobStatus';
import ProgressBar from '../../components/common/ProgressBar';
import { useI18n } from '../../context/I18nContext';
import { usePdfJob } from '../../hooks/usePdfJob';
import { downloadBlob } from '../../utils/memory';
import { parseRanges } from '../../utils/pageRanges';
import { pdfjs } from '../../utils/pdfWorker';

const MAX_SIDE = 4096; // larger canvases can crash low-memory devices

export default function PdfToImages() {
  const { t } = useI18n();
  const job = usePdfJob();
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(0);
  const [input, setInput] = useState('');
  const [format, setFormat] = useState<'jpg' | 'png'>('jpg');
  const [scale, setScale] = useState(2);
  const [quality, setQuality] = useState(85);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const run = useRef(0);
  useEffect(() => () => { run.current++; }, []);

  const selected = input.trim()
    ? parseRanges(input, count)?.flat()
    : Array.from({ length: count }, (_, i) => i);
  const cancel = () => { run.current++; setProgress(null); };

  const pick = async ([next]: File[]) => {
    cancel();
    setFailed(false);
    setFile(null);
    setCount(0);
    setInput('');
    const id = run.current;
    const total = (await job.run({ type: 'count', file: next })) as number;
    if (id !== run.current) return;
    setFile(next);
    setCount(total);
  };

  const convert = async () => {
    const id = ++run.current;
    const list = [...new Set(selected!)];
    setFailed(false);
    setProgress(0);
    let task: ReturnType<typeof pdfjs.getDocument> | undefined;
    try {
      const zip = list.length > 1 ? new (await import('jszip')).default() : null;
      task = pdfjs.getDocument({ data: await file!.arrayBuffer() });
      const doc = await task.promise;
      const base = file!.name.replace(/\.pdf$/i, '');
      const canvas = document.createElement('canvas');
      for (const [n, index] of list.entries()) {
        if (id !== run.current) return;
        const page = await doc.getPage(index + 1);
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(scale, MAX_SIDE / Math.max(size.width, size.height)) });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
        const blob = await new Promise<Blob | null>((res) =>
          canvas.toBlob(res, format === 'jpg' ? 'image/jpeg' : 'image/png', quality / 100));
        page.cleanup();
        if (!blob) throw new Error('render');
        if (id !== run.current) return;
        const name = `${base}_p${index + 1}.${format}`;
        if (zip) zip.file(name, blob);
        else downloadBlob(blob, name);
        setProgress(((n + 1) / list.length) * 90);
      }
      if (zip) {
        const out = await zip.generateAsync({ type: 'blob' });
        if (id === run.current) downloadBlob(out, `${base}_images.zip`);
      }
    } catch {
      if (id === run.current) setFailed(true);
    } finally {
      await task?.destroy();
      if (id === run.current) setProgress(null);
    }
  };

  const busy = progress !== null || job.busy;
  return (
    <Workspace title={t('tool.pdf-to-images.name')}
      settings={<>
      {file && (
        <fieldset className="space-y-3" disabled={busy}>
          <p className="w-full">{file.name} (<span className="font-mono tabular-nums">{count}</span> {t('split.pages')})</p>
          <label className="block space-y-1">{t('p2i.pages')}
            <input className="field font-mono tabular-nums" value={input} onChange={(e) => setInput(e.target.value)} placeholder="1-3, 5" />
          </label>
          <label className="block space-y-1">{t('p2i.format')}
            <select className="field" value={format} onChange={(e) => setFormat(e.target.value as 'jpg' | 'png')}>
              <option value="jpg">JPG</option>
              <option value="png">PNG</option>
            </select>
          </label>
          <label className="block space-y-1">{t('p2i.scale')}
            <select className="field" value={scale} onChange={(e) => setScale(Number(e.target.value))}>
              {[1, 2, 3].map((s) => <option key={s} value={s}>{s}×</option>)}
            </select>
          </label>
          {format === 'jpg' && (
            <label className="flex items-center justify-between gap-2">{t('p2i.quality')} <span className="font-mono tabular-nums">{quality}%</span>
              <input type="range" className="accent-accent" min={40} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
            </label>
          )}
          {!selected && <p role="alert" className="w-full">{t('split.invalid')} 1–{count}.</p>}
        </fieldset>
      )}
      </>}
      action={<button className="btn-primary"
        disabled={!file || !selected || busy} onClick={convert}>{t('p2i.action')}</button>}>
      <Dropzone accept="application/pdf,.pdf" onFiles={pick} />
      {progress !== null && <ProgressBar value={progress} onCancel={cancel} />}
      {failed && <p role="alert">{t('error.read')}</p>}
      <JobStatus job={job} />
      
    </Workspace>
  );
}
