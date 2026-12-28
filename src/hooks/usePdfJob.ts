import { useCallback, useEffect, useRef, useState } from 'react';
import type { Job, Reply } from '../workers/pdf.worker';

export interface JobError { encrypted: boolean; file: string }

export function usePdfJob() {
  const worker = useRef<Worker | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<JobError | null>(null);

  const stop = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
    setProgress(null);
  }, []);
  useEffect(() => stop, [stop]);

  /** Resolves with the result, or never resolves when cancelled or failed. */
  const run = useCallback((job: Job) => new Promise<number | Blob | Blob[]>((resolve) => {
    stop();
    setError(null);
    setProgress(0);
    const w = new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    const fail = (e: JobError) => { stop(); setError(e); };
    w.onerror = () => fail({ encrypted: false, file: '' });
    w.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'progress') setProgress(data.value);
      else if (data.type === 'error') fail(data);
      else { stop(); resolve(data.result); }
    };
    w.postMessage(job);
  }), [stop]);

  const reset = useCallback(() => { stop(); setError(null); }, [stop]);
  return { run, cancel: stop, reset, progress, error, busy: progress !== null };
}
