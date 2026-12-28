import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../components/common/Dropzone';
import ProgressBar from '../../components/common/ProgressBar';
import Workspace from '../../components/common/Workspace';
import { useI18n } from '../../context/I18nContext';
import { formatBytes } from '../../utils/formatBytes';
import { downloadBlob } from '../../utils/memory';
import type { QpdfError, QpdfJob, QpdfReply } from '../../workers/qpdf.worker';

export default function ProtectUnlock() {
  const { t } = useI18n();
  const [mode, setMode] = useState<QpdfJob['mode']>('protect');
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<QpdfError | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const worker = useRef<Worker | null>(null);

  const stop = () => {
    worker.current?.terminate();
    worker.current = null;
    setProgress(null);
  };
  useEffect(() => () => worker.current?.terminate(), []);
  const reset = () => {
    stop();
    setPassword('');
    setConfirm('');
    setError(null);
    setDone(null);
  };

  const protect = mode === 'protect';
  const mismatch = protect && confirm !== '' && confirm !== password;
  // Unlock allows an empty password: some PDFs are encrypted only to restrict permissions.
  const ready = file && (!protect || (password !== '' && password === confirm));
  const busy = progress !== null;

  const submit = () => {
    if (!ready || busy) return;
    const job: QpdfJob = { mode, file, password };
    reset();
    setProgress(0);
    const w = new Worker(new URL('../../workers/qpdf.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onerror = () => { stop(); setError('engine'); };
    w.onmessage = ({ data }: MessageEvent<QpdfReply>) => {
      if (data.type === 'progress') return setProgress(data.value);
      stop();
      if (data.type === 'error') return setError(data.error);
      setDone(data.result.size);
      downloadBlob(data.result, `${job.file.name.replace(/\.pdf$/i, '')}_${job.mode === 'protect' ? 'protected' : 'unlocked'}.pdf`);
    };
    w.postMessage(job);
  };

  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="block">{label}
      <input type="password" className="field" autoComplete="new-password" value={value}
        onChange={(e) => set(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
    </label>
  );

  return (
    <Workspace title={t('tool.protect-unlock-pdf.name')}
      action={<button className="btn-primary" disabled={!ready || busy} onClick={submit}>{t(`qpdf.${mode}Action`)}</button>}
      settings={
        <fieldset className="space-y-3" disabled={busy}>
          <div className="flex gap-3 border-b border-line">
            {(['protect', 'unlock'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => { reset(); setMode(m); }}
                className={`border-b-2 px-1 py-1 ${mode === m ? 'border-accent font-medium' : 'border-transparent text-muted'}`}>{t(`qpdf.${m}`)}</button>
            ))}
          </div>
          {field(t('qpdf.password'), password, setPassword)}
          {protect && field(t('qpdf.confirm'), confirm, setConfirm)}
          {mismatch && <p role="alert" className="text-xs text-amber-600">{t('qpdf.mismatch')}</p>}
        </fieldset>
      }>
      <Dropzone accept="application/pdf,.pdf" onFiles={([next]) => { reset(); setFile(next); }} />
      {file && (
        <p className="flex justify-between gap-3">
          <span className="truncate">{file.name}</span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{formatBytes(file.size)}</span>
        </p>
      )}
      {progress !== null && <ProgressBar value={progress} onCancel={reset} />}
      {error && <p role="alert" className="rounded-md border border-accent p-3">{t(`qpdf.error.${error}`)}</p>}
      {done !== null && <p role="status">{t('qpdf.done')} <span className="font-mono tabular-nums">{formatBytes(done)}</span></p>}
    </Workspace>
  );
}
