import { useEffect, useRef, useState } from 'react';
import type { Worker as OcrWorker } from 'tesseract.js';
import Dropzone from '../../components/common/Dropzone';
import ProgressBar from '../../components/common/ProgressBar';
import Workspace from '../../components/common/Workspace';
import { useI18n } from '../../context/I18nContext';
import { formatBytes } from '../../utils/formatBytes';
import { downloadBlob } from '../../utils/memory';
import { parseRanges } from '../../utils/pageRanges';
import { pdfjs } from '../../utils/pdfWorker';

const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

export default function OcrPdf() {
  const { t } = useI18n();
  const [files, setFiles] = useState<File[]>([]);
  const [count, setCount] = useState(0);
  const [range, setRange] = useState('');
  const [lang, setLang] = useState('eng');
  const [progress, setProgress] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const run = useRef(0);
  const engine = useRef<OcrWorker | null>(null);
  const task = useRef<ReturnType<typeof pdfjs.getDocument> | null>(null);

  // Bumping the run id makes any pending step bail out.
  const stop = () => {
    run.current++;
    void engine.current?.terminate();
    void task.current?.destroy();
    engine.current = null;
    task.current = null;
    setProgress(null);
  };
  useEffect(() => stop, []);

  const pdf = files[0] && isPdf(files[0]) ? files[0] : null;
  const pages = !pdf || !count ? null
    : range.trim() ? parseRanges(range, count)?.flat() ?? null
    : Array.from({ length: count }, (_, i) => i);
  const busy = progress !== null;
  const ready = files.length > 0 && (!pdf || pages !== null);

  const add = async (next: File[]) => {
    stop();
    const first = next.find(isPdf);
    setFiles(first ? [first] : next.filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type)));
    setCount(0);
    setRange('');
    setText('');
    setFailed(false);
    if (!first) return;
    const id = run.current;
    try {
      const loader = pdfjs.getDocument({ data: await first.arrayBuffer() });
      task.current = loader;
      const doc = await loader.promise;
      if (id === run.current) setCount(doc.numPages);
      await loader.destroy();
    } catch {
      if (id === run.current) setFailed(true);
    }
  };

  const recognize = async () => {
    stop();
    const id = run.current;
    setText('');
    setFailed(false);
    setCopied(false);
    setProgress(0);
    setLoading(true);
    try {
      const { default: Tesseract } = await import('tesseract.js');
      // Absolute URLs: the engine starts from a blob worker, which cannot resolve relative paths.
      const base = new URL(`${import.meta.env.BASE_URL}ocr`, document.baseURI).href;
      const items: (File | number)[] = pdf ? [...new Set(pages!)].sort((a, b) => a - b) : files;
      let done = 0;
      const worker = await Tesseract.createWorker(lang.split('+'), 1, {
        workerPath: `${base}/worker.min.js`,
        corePath: base,
        langPath: base,
        logger: (m) => {
          if (id === run.current && m.status === 'recognizing text') setProgress(((done + m.progress) / items.length) * 100);
        },
        errorHandler: () => {},
      });
      if (id !== run.current) return void worker.terminate();
      engine.current = worker;
      setLoading(false);
      const loader = pdf ? pdfjs.getDocument({ data: await pdf.arrayBuffer() }) : null;
      task.current = loader;
      const doc = await loader?.promise;
      const canvas = document.createElement('canvas');
      const output: string[] = [];
      for (const item of items) {
        let source: File | HTMLCanvasElement;
        if (typeof item === 'number') {
          const page = await doc!.getPage(item + 1);
          const size = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: Math.min(2.5, 3000 / Math.max(size.width, size.height)) });
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
          page.cleanup();
          source = canvas;
        } else source = item;
        const { data } = await worker.recognize(source);
        if (id !== run.current) return;
        output.push(data.text.trim());
        done++;
        setText(output.join('\n\n'));
      }
      stop();
    } catch {
      if (id !== run.current) return;
      stop();
      setFailed(true);
    }
  };

  const save = () => downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${files[0].name.replace(/\.[^.]+$/, '')}.txt`);
  const copy = () => navigator.clipboard.writeText(text).then(() => setCopied(true)).catch(() => {});
  const secondary = 'rounded border border-line bg-surface px-3 py-1 transition-colors duration-150 hover:border-strong';

  return (
    <Workspace title={t('tool.ocr-pdf.name')}
      action={<button className="btn-primary" disabled={!ready || busy} onClick={recognize}>{t('ocr.action')}</button>}
      settings={
        <fieldset className="space-y-3" disabled={busy}>
          <label className="block">{t('ocr.language')}
            <select className="field" value={lang} onChange={(e) => setLang(e.target.value)}>
              <option value="eng">{t('ocr.eng')}</option>
              <option value="ind">{t('ocr.ind')}</option>
              <option value="eng+ind">{t('ocr.both')}</option>
            </select>
          </label>
          {pdf && (
            <label className="block">{t('split.input')}
              <input className="field font-mono tabular-nums" placeholder="1-3, 5" value={range} onChange={(e) => setRange(e.target.value)} />
            </label>
          )}
          {count > 0 && !pages && <p role="alert" className="text-xs text-amber-600">{t('split.invalid')} <span className="font-mono tabular-nums">1–{count}</span></p>}
        </fieldset>
      }>
      <Dropzone accept="application/pdf,.pdf,image/png,image/jpeg,image/webp" onFiles={add} />
      {files.map((f, i) => (
        <p key={`${f.name}-${i}`} className="flex justify-between gap-3">
          <span className="truncate">{f.name}</span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{f === pdf && count > 0 && `${count} ${t('split.pages')} · `}{formatBytes(f.size)}</span>
        </p>
      ))}
      {busy && (
        <>
          {loading && <p role="status">{t('ocr.loading')}</p>}
          <ProgressBar value={progress} onCancel={stop} />
        </>
      )}
      {failed && <p role="alert" className="rounded-md border border-accent p-3">{t('ocr.error')}</p>}
      {text && (
        <div className="space-y-2">
          <textarea className="field h-80 resize-y" readOnly aria-label={t('ocr.result')} value={text} />
          <div className="flex gap-2">
            <button className={secondary} onClick={copy}>{t(copied ? 'ocr.copied' : 'ocr.copy')}</button>
            <button className={secondary} onClick={save}>{t('ocr.download')}</button>
          </div>
        </div>
      )}
    </Workspace>
  );
}
