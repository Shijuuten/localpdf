import { useEffect, useRef, useState, type PointerEvent } from 'react';
import Dropzone from '../../components/common/Dropzone';
import JobStatus from '../../components/common/JobStatus';
import Workspace from '../../components/common/Workspace';
import { useI18n } from '../../context/I18nContext';
import { usePdfJob } from '../../hooks/usePdfJob';
import { formatBytes } from '../../utils/formatBytes';
import { downloadBlob } from '../../utils/memory';
import { pdfjs } from '../../utils/pdfWorker';

type Mode = 'draw' | 'type' | 'upload';
interface Signature { file: File; url: string; ratio: number } // ratio = height / width

/** Crops the transparent border so placement matches the visible ink. */
function trim(source: HTMLCanvasElement): Promise<Blob | null> {
  const { width, height } = source;
  const data = source.getContext('2d')!.getImageData(0, 0, width, height).data;
  let left = width, top = height, right = -1, bottom = -1;
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue;
    const x = ((i - 3) / 4) % width, y = Math.floor((i - 3) / 4 / width);
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right < 0) return Promise.resolve(null);
  const out = document.createElement('canvas');
  out.width = right - left + 1;
  out.height = bottom - top + 1;
  out.getContext('2d')!.drawImage(source, -left, -top);
  return new Promise((resolve) => out.toBlob(resolve, 'image/png'));
}

export default function SignPdf() {
  const { t } = useI18n();
  const job = usePdfJob();
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [aspect, setAspect] = useState(0); // page width / height, 0 until rendered
  const [mode, setMode] = useState<Mode>('draw');
  const [name, setName] = useState('');
  const [sig, setSig] = useState<Signature | null>(null);
  const [size, setSize] = useState(30);
  const [pos, setPos] = useState({ x: 0.6, y: 0.8 });
  const preview = useRef<HTMLCanvasElement>(null);
  const pad = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const grab = useRef<{ x: number; y: number } | null>(null);
  const latest = useRef(0);

  useEffect(() => () => { if (sig) URL.revokeObjectURL(sig.url); }, [sig]);

  useEffect(() => {
    setAspect(0);
    if (!file || !count) return;
    let stale = false;
    let task: ReturnType<typeof pdfjs.getDocument> | undefined;
    (async () => {
      const data = await file.arrayBuffer();
      if (stale) return;
      task = pdfjs.getDocument({ data });
      const current = await (await task.promise).getPage(page);
      const base = current.getViewport({ scale: 1 });
      const viewport = current.getViewport({ scale: Math.min(700 / base.width, 1000 / base.height) });
      const canvas = preview.current;
      if (stale || !canvas) return;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await current.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
      if (!stale) setAspect(base.width / base.height);
    })().catch(() => {});
    return () => { stale = true; void task?.destroy(); };
  }, [file, count, page]);

  const adopt = async (blob: Blob | null) => {
    const id = ++latest.current;
    if (!blob) return setSig(null);
    const bitmap = await createImageBitmap(blob).catch(() => null);
    if (!bitmap || id !== latest.current) return;
    const ratio = bitmap.height / bitmap.width;
    bitmap.close();
    setSig({ file: new File([blob], 'signature.png', { type: 'image/png' }), url: URL.createObjectURL(blob), ratio });
  };

  const clear = () => {
    setName('');
    pad.current?.getContext('2d')!.clearRect(0, 0, 600, 200);
    void adopt(null);
  };

  const type = async (value: string) => {
    setName(value);
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 240;
    const ctx = canvas.getContext('2d')!;
    ctx.font = '96px "Segoe Script", "Brush Script MT", cursive';
    ctx.fillStyle = '#1C1C19';
    ctx.textBaseline = 'middle';
    ctx.fillText(value, 40, 120, 1500);
    await adopt(await trim(canvas));
  };

  const stroke = (e: PointerEvent<HTMLCanvasElement>, begin: boolean) => {
    if (!begin && !drawing.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 600;
    const y = ((e.clientY - rect.top) / rect.height) * 200;
    const ctx = e.currentTarget.getContext('2d')!;
    if (begin) {
      drawing.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      ctx.lineWidth = 4;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1C1C19';
      ctx.beginPath();
      ctx.moveTo(x, y);
    }
    ctx.lineTo(x + 0.1, y);
    ctx.stroke();
  };
  const finish = async () => {
    if (!drawing.current) return;
    drawing.current = false;
    await adopt(await trim(pad.current!));
  };

  // Keep the whole signature on the page.
  const width = sig && aspect ? Math.min(size / 100, 1 / (sig.ratio * aspect)) : size / 100;
  const height = sig ? width * sig.ratio * aspect : 0;
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(max, 0));
  const x = clamp(pos.x, 1 - width);
  const y = clamp(pos.y, 1 - height);

  const drag = (e: PointerEvent<HTMLImageElement>) => {
    if (!grab.current) return;
    const rect = preview.current!.getBoundingClientRect();
    setPos({
      x: clamp((e.clientX - rect.left) / rect.width - grab.current.x, 1 - width),
      y: clamp((e.clientY - rect.top) / rect.height - grab.current.y, 1 - height),
    });
  };

  const load = async (next: File) => {
    setFile(next);
    setCount(0);
    setPage(1);
    setCount((await job.run({ type: 'count', file: next })) as number);
  };

  const sign = async () => {
    const result = await job.run({
      type: 'stamp', file: file!, pages: [page - 1],
      stamp: { image: sig!.file, start: 1, size: width * 100, opacity: 100, rotate: 0, position: 0, at: { x, y } },
    });
    downloadBlob(result as Blob, `${file!.name.replace(/\.pdf$/i, '')}_signed.pdf`);
  };

  return (
    <Workspace title={t('tool.sign-pdf.name')}
      action={<button className="btn-primary" disabled={!sig || !aspect || job.busy} onClick={sign}>{t('stamp.action')}</button>}
      settings={
        <fieldset className="space-y-3" disabled={job.busy}>
          <div className="flex gap-3 border-b border-line">
            {(['draw', 'type', 'upload'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => { clear(); setMode(m); }}
                className={`border-b-2 px-1 py-1 ${mode === m ? 'border-accent font-medium' : 'border-transparent text-muted'}`}>{t(`sign.${m}`)}</button>
            ))}
          </div>
          {mode === 'draw' && (
            <canvas ref={pad} width={600} height={200} aria-label={t('sign.draw')} className="w-full touch-none rounded border border-strong bg-white"
              onPointerDown={(e) => stroke(e, true)} onPointerMove={(e) => stroke(e, false)} onPointerUp={finish} onPointerCancel={finish} />
          )}
          {mode === 'type' && <input className="field" aria-label={t('sign.type')} placeholder={t('sign.name')} maxLength={60} value={name} onChange={(e) => type(e.target.value)} />}
          {mode === 'upload' && <input type="file" accept="image/png" aria-label={t('sign.upload')} className="w-full text-xs" onChange={(e) => adopt(e.target.files?.[0] ?? null)} />}
          {mode !== 'upload' && <button type="button" className="rounded border border-line px-3 py-1" onClick={clear}>{t('sign.clear')}</button>}
          <label className="block">
            <span className="flex justify-between">{t('stamp.size')}<span className="font-mono tabular-nums">{size}%</span></span>
            <input type="range" className="w-full accent-accent" min={10} max={80} value={size} onChange={(e) => setSize(Number(e.target.value))} />
          </label>
          {count > 0 && (
            <label className="block">
              <span className="flex justify-between">{t('sign.page')}<span className="font-mono tabular-nums">{page} / {count}</span></span>
              <input type="number" className="field font-mono tabular-nums" min={1} max={count} value={page}
                onChange={(e) => setPage(Math.min(count, Math.max(1, Math.floor(Number(e.target.value)) || 1)))} />
            </label>
          )}
        </fieldset>
      }>
      <Dropzone accept="application/pdf,.pdf" onFiles={([next]) => load(next)} />
      {file && (
        <p className="flex justify-between gap-3">
          <span className="truncate">{file.name}</span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{formatBytes(file.size)}</span>
        </p>
      )}
      <JobStatus job={job} />
      {file && count > 0 && (
        <div className="relative mx-auto w-fit max-w-full overflow-hidden border border-line">
          <canvas ref={preview} className="block h-auto max-w-full bg-white" />
          {sig && aspect > 0 && (
            <img src={sig.url} alt={t('sign.signature')} draggable={false} tabIndex={0}
              className="absolute cursor-move touch-none outline-dashed outline-1 outline-accent"
              style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%` }}
              onPointerDown={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const sheet = preview.current!.getBoundingClientRect();
                grab.current = { x: (e.clientX - rect.left) / sheet.width, y: (e.clientY - rect.top) / sheet.height };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={drag} onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}
              onKeyDown={(e) => {
                const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
                if (!step) return;
                e.preventDefault();
                setPos({ x: x + step[0] / 100, y: y + step[1] / 100 });
              }} />
          )}
        </div>
      )}
    </Workspace>
  );
}
