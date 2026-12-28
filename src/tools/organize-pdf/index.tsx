import Workspace from '../../components/common/Workspace';
import { ArrowLeft, ArrowRight, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../components/common/Dropzone';
import JobStatus from '../../components/common/JobStatus';
import ProgressBar from '../../components/common/ProgressBar';
import { useI18n } from '../../context/I18nContext';
import { usePdfJob } from '../../hooks/usePdfJob';
import { downloadBlob, useObjectUrls } from '../../utils/memory';
import { pdfjs } from '../../utils/pdfWorker';

interface Page { index: number; rotate: number; url: string }
const THUMB = 180;

export default function OrganizePdf() {
  const { t } = useI18n();
  const job = usePdfJob();
  const urls = useObjectUrls();
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [loading, setLoading] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const run = useRef(0); // bumping it abandons the current thumbnail loop
  useEffect(() => () => { run.current++; }, []);

  const clear = () => {
    run.current++;
    urls.revokeAll();
    setPages([]);
    setFile(null);
    setLoading(null);
    setFailed(false);
    job.reset();
  };

  const load = async ([next]: File[]) => {
    clear();
    const id = run.current;
    const count = (await job.run({ type: 'count', file: next })) as number;
    if (id !== run.current) return;
    setFile(next);
    setLoading(0);
    let task: ReturnType<typeof pdfjs.getDocument> | undefined;
    try {
      const data = await next.arrayBuffer();
      if (id !== run.current) return;
      task = pdfjs.getDocument({ data });
      const doc = await task.promise;
      const canvas = document.createElement('canvas');
      for (let i = 0; i < count && id === run.current; i++) {
        const page = await doc.getPage(i + 1);
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: THUMB / Math.max(size.width, size.height) });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.7));
        page.cleanup();
        if (id !== run.current) break;
        if (!blob) throw new Error('thumbnail');
        const url = urls.create(blob);
        setPages((list) => [...list, { index: i, rotate: 0, url }]);
        setLoading(((i + 1) / count) * 100);
      }
    } catch {
      if (id === run.current) setFailed(true);
    } finally {
      await task?.destroy();
      if (id === run.current) setLoading(null);
    }
  };

  const move = (from: number, to: number) => setPages((list) => {
    if (to < 0 || to >= list.length) return list;
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
  });
  const rotate = (i: number, by: number) =>
    setPages((list) => list.map((p, n) => (n === i ? { ...p, rotate: (p.rotate + by + 360) % 360 } : p)));
  const remove = (i: number) => {
    urls.revoke(pages[i].url);
    setPages((list) => list.filter((_, n) => n !== i));
  };

  const save = async () => {
    const result = await job.run({ type: 'organize', file: file!, pages: pages.map(({ index, rotate }) => ({ index, rotate })) });
    downloadBlob(result as Blob, `${file!.name.replace(/\.pdf$/i, '')}_organized.pdf`);
  };

  const locked = loading !== null || job.busy;
  return (
    <Workspace title={t('tool.organize-pdf.name')}
      action={<button className="btn-primary"
        disabled={!pages.length || locked} onClick={save}>{t('organize.action')}</button>}>
      <Dropzone accept="application/pdf,.pdf" onFiles={load} />
      {loading !== null && <ProgressBar value={loading} onCancel={clear} />}
      {failed && <p role="alert">{t('error.read')}</p>}
      <JobStatus job={job} />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {pages.map((p, i) => {
          const label = `${t('organize.page')} ${p.index + 1}`;
          const actions = [
            { key: 'organize.left', icon: ArrowLeft, run: () => move(i, i - 1), off: i === 0 },
            { key: 'organize.right', icon: ArrowRight, run: () => move(i, i + 1), off: i === pages.length - 1 },
            { key: 'organize.ccw', icon: RotateCcw, run: () => rotate(i, -90), off: false },
            { key: 'organize.cw', icon: RotateCw, run: () => rotate(i, 90), off: false },
            { key: 'file.remove', icon: Trash2, run: () => remove(i), off: false },
          ] as const;
          return (
            <li key={p.index} draggable={!locked} className="rounded-md border border-line bg-surface p-2"
              onDragStart={(e) => { e.dataTransfer.setData('text/plain', label); setDrag(i); }}
              onDragEnd={() => setDrag(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); if (drag !== null && !locked) move(drag, i); }}>
              <div className="grid aspect-square place-items-center overflow-hidden">
                <img src={p.url} alt={label} draggable={false} className="max-h-full max-w-full" style={{ transform: `rotate(${p.rotate}deg)` }} />
              </div>
              <p className="my-1 text-center font-mono text-xs tabular-nums">{label}</p>
              <div className="flex justify-between">
                {actions.map(({ key, icon: Icon, run, off }) => (
                  <button key={key} className="p-1 disabled:opacity-30" aria-label={`${t(key)}: ${label}`} title={t(key)}
                    disabled={off || locked} onClick={run}><Icon size={16} /></button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      
    </Workspace>
  );
}
