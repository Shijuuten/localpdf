import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../components/common/Dropzone';
import JobStatus from '../../components/common/JobStatus';
import ProgressBar from '../../components/common/ProgressBar';
import Workspace from '../../components/common/Workspace';
import { useI18n } from '../../context/I18nContext';
import { usePdfJob } from '../../hooks/usePdfJob';
import { formatBytes } from '../../utils/formatBytes';
import { downloadBlob } from '../../utils/memory';
import { pdfjs } from '../../utils/pdfWorker';

export default function CompressPdf() {
  const { t } = useI18n();
  const job = usePdfJob();
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'basic' | 'strong'>('basic');
  const [quality, setQuality] = useState(70);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<Blob | null>(null);
  const run = useRef(0);
  useEffect(() => () => { run.current++; }, []);
  const clear = () => { run.current++; job.reset(); setProgress(null); setFailed(false); setResult(null); };

  const strong = async (source: File, id: number) => {
    let task: ReturnType<typeof pdfjs.getDocument> | undefined;
    try {
      setProgress(0);
      const { PDFDocument } = await import('pdf-lib');
      task = pdfjs.getDocument({ data: await source.arrayBuffer() });
      const doc = await task.promise;
      const out = await PDFDocument.create();
      const canvas = document.createElement('canvas');
      for (let i = 1; i <= doc.numPages; i++) {
        if (id !== run.current) return;
        const page = await doc.getPage(i);
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(1.5, 4096 / Math.max(size.width, size.height)) });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality / 100));
        page.cleanup();
        if (!blob) throw new Error('render');
        const image = await out.embedJpg(await blob.arrayBuffer());
        out.addPage([size.width, size.height]).drawImage(image, { x: 0, y: 0, width: size.width, height: size.height });
        setProgress((i / doc.numPages) * 95);
      }
      const bytes = (await out.save()) as Uint8Array<ArrayBuffer>;
      if (id === run.current) setResult(new Blob([bytes], { type: 'application/pdf' }));
    } catch {
      if (id === run.current) setFailed(true);
    } finally {
      await task?.destroy();
      if (id === run.current) setProgress(null);
    }
  };

  const compress = async () => {
    clear();
    if (mode === 'strong') return strong(file!, run.current);
    setResult((await job.run({ type: 'optimize', file: file! })) as Blob);
  };

  const busy = progress !== null || job.busy;
  const change = file && result ? Math.round((result.size / file.size - 1) * 1000) / 10 : 0;
  return (
    <Workspace title={t('tool.compress-pdf.name')}
      settings={<>
        <fieldset className="space-y-2" disabled={busy}>
          {(['basic', 'strong'] as const).map((m) => (
            <label key={m} className="flex gap-2">
              <input type="radio" name="mode" className="accent-accent" checked={mode === m} onChange={() => { clear(); setMode(m); }} />
              {t(`cpdf.${m}`)}
            </label>
          ))}
          {mode === 'strong' && (
            <>
              <label className="flex items-center justify-between gap-2">{t('p2i.quality')}
                <input type="range" className="accent-accent" min={30} max={90} value={quality} onChange={(e) => { clear(); setQuality(Number(e.target.value)); }} />
                <span className="font-mono tabular-nums">{quality}%</span>
              </label>
              <p className="text-xs text-amber-600">{t('cpdf.warning')}</p>
            </>
          )}
        </fieldset>
      </>}
      action={<button className="btn-primary" disabled={!file || busy} onClick={compress}>{t('compress.action')}</button>}>
      <Dropzone accept="application/pdf,.pdf" onFiles={([next]) => { clear(); setFile(next); }} />
      {file && <p className="flex justify-between gap-3"><span className="truncate">{file.name}</span><span className="font-mono text-xs tabular-nums text-muted">{formatBytes(file.size)}</span></p>}
      {progress !== null && <ProgressBar value={progress} onCancel={clear} />}
      {failed && <p role="alert">{t('error.read')}</p>}
      <JobStatus job={job} />
      {file && result && (
        <div className="space-y-2 rounded-md border border-line bg-surface p-3">
          <p className="font-mono tabular-nums">{formatBytes(file.size)} → {formatBytes(result.size)} ({change > 0 ? '+' : ''}{change}%)</p>
          {result.size >= file.size && <p role="alert" className="text-amber-600">{t('cpdf.notSmaller')}</p>}
          <button className="rounded border border-line px-3 py-1" onClick={() => downloadBlob(result, `${file.name.replace(/\.pdf$/i, '')}_compressed.pdf`)}>{t('compress.download')}</button>
        </div>
      )}
    </Workspace>
  );
}
