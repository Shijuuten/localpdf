import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../components/common/Dropzone';
import ProgressBar from '../../components/common/ProgressBar';
import Workspace from '../../components/common/Workspace';
import { useI18n } from '../../context/I18nContext';
import { formatBytes } from '../../utils/formatBytes';
import { downloadBlob } from '../../utils/memory';
import { extractPages } from '../../utils/pdfExtract';
import { pdfjs } from '../../utils/pdfWorker';
import type { ExportReply, Target } from '../../workers/pdfExport.worker';
import type { OfficeJob, OfficeKind, OfficeReply } from '../../workers/office.worker';

type Done = Extract<OfficeReply, { type: 'done' }>;

export default function OfficeConvert() {
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [target, setTarget] = useState<Target>('docx');
  const [noText, setNoText] = useState(false);
  const worker = useRef<Worker | null>(null);
  const run = useRef(0);
  const task = useRef<ReturnType<typeof pdfjs.getDocument> | null>(null);

  const stop = () => {
    run.current++;
    void task.current?.destroy();
    task.current = null;
    worker.current?.terminate();
    worker.current = null;
    setProgress(null);
  };
  useEffect(() => stop, []);

  const kind = file && (/\.(docx|xlsx|pptx)$/i.exec(file.name)?.[1].toLowerCase() as OfficeKind | undefined);

  const isPdf = !!file && /\.pdf$/i.test(file.name);
  const reset = () => { stop(); setFailed(false); setNoText(false); setDone(null); };

  const fromPdf = async (source: File) => {
    reset();
    const id = run.current;
    setProgress(0);
    const fail = () => { if (id === run.current) { stop(); setFailed(true); } };
    try {
      const loader = pdfjs.getDocument({ data: await source.arrayBuffer() });
      task.current = loader;
      const doc = await loader.promise;
      const pages = await extractPages(doc, target, (n) => { if (id === run.current) setProgress((n / doc.numPages) * 80); }, () => id !== run.current);
      if (id !== run.current) return;
      if (target !== 'pptx' && !pages.some((p) => p.items.some((i) => i.s.trim()))) {
        stop();
        return setNoText(true);
      }
      setProgress(85);
      const w = new Worker(new URL('../../workers/pdfExport.worker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      w.onerror = fail;
      w.onmessage = ({ data }: MessageEvent<ExportReply>) => {
        if (data.type === 'error') return fail();
        stop();
        setDone({ type: 'done', result: data.result, pages: pages.length, replaced: 0, skipped: 0 });
        downloadBlob(data.result, source.name.replace(/\.pdf$/i, `.${target}`));
      };
      w.postMessage({ target, pages });
    } catch {
      fail();
    }
  };

  const convert = () => {
    if (isPdf) return void fromPdf(file!);
    stop();
    setFailed(false);
    setDone(null);
    setProgress(0);
    const job: OfficeJob = { kind: kind!, file: file! };
    const w = new Worker(new URL('../../workers/office.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    const fail = () => { stop(); setFailed(true); };
    w.onerror = fail;
    w.onmessage = ({ data }: MessageEvent<OfficeReply>) => {
      if (data.type === 'progress') return setProgress(data.value);
      if (data.type === 'error') return fail();
      stop();
      setDone(data);
      downloadBlob(data.result, job.file.name.replace(/\.\w+$/, '.pdf'));
    };
    w.postMessage(job);
  };

  return (
    <Workspace title={t('tool.office-convert.name')}
      action={<button className="btn-primary" disabled={(!kind && !isPdf) || progress !== null} onClick={convert}>{t(isPdf ? 'office.convert' : 'office.action')}</button>}
      settings={isPdf ? (
        <label className="block">{t('office.target')}
          <select className="field" value={target} disabled={progress !== null} onChange={(e) => { reset(); setTarget(e.target.value as Target); }}>
            <option value="docx">Word (.docx)</option>
            <option value="xlsx">Excel (.xlsx)</option>
            <option value="pptx">PowerPoint (.pptx)</option>
          </select>
        </label>
      ) : undefined}>
      <Dropzone accept=".docx,.xlsx,.pptx,.pdf" onFiles={([next]) => { reset(); setFile(next); }} />
      <p className="text-xs text-muted">{isPdf ? t(`office.from.${target}`) : <>{t('office.note')}{kind === 'pptx' && ` ${t('office.pptxNote')}`}</>}</p>
      {file && (
        <p className="flex justify-between gap-3">
          <span className="truncate">{file.name}</span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{formatBytes(file.size)}</span>
        </p>
      )}
      {file && !kind && !isPdf && <p role="alert" className="text-amber-600">{t('office.type')}</p>}
      {progress !== null && <ProgressBar value={progress} onCancel={stop} />}
      {failed && <p role="alert" className="rounded-md border border-accent p-3">{t('error.read')}</p>}
      {noText && <p role="alert" className="text-amber-600">{t('office.noText')}</p>}
      {done && (
        <div role="status" className="space-y-1 rounded-md border border-line bg-surface p-3">
          <p className="font-mono tabular-nums">{done.pages} {t('split.pages')} · {formatBytes(done.result.size)}</p>
          {done.replaced > 0 && <p className="text-amber-600">{t('office.replaced')} <span className="font-mono tabular-nums">{done.replaced}</span></p>}
          {done.skipped > 0 && <p className="text-amber-600">{t('office.skipped')}</p>}
        </div>
      )}
    </Workspace>
  );
}
