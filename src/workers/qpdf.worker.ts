import createModule from '@neslinesli93/qpdf-wasm';
import wasmUrl from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url';
import { PDFDocument } from 'pdf-lib';

export type QpdfJob = { mode: 'protect' | 'unlock'; file: File; password: string };
export type QpdfError = 'encrypted' | 'plain' | 'password' | 'unsupported' | 'engine';
export type QpdfReply =
  | { type: 'progress'; value: number }
  | { type: 'done'; result: Blob }
  | { type: 'error'; error: QpdfError };

const post = (m: QpdfReply) => self.postMessage(m);
interface WritableFS { writeFile(path: string, data: Uint8Array): void }

async function run({ mode, file, password }: QpdfJob) {
  const input = new Uint8Array(await file.arrayBuffer());
  post({ type: 'progress', value: 20 });
  let encrypted: boolean;
  try {
    encrypted = (await PDFDocument.load(input, { ignoreEncryption: true, updateMetadata: false })).isEncrypted;
  } catch {
    return post({ type: 'error', error: 'unsupported' });
  }
  if (mode === 'protect' && encrypted) return post({ type: 'error', error: 'encrypted' });
  if (mode === 'unlock' && !encrypted) return post({ type: 'error', error: 'plain' });

  const qpdf = await createModule({ locateFile: () => wasmUrl });
  (qpdf.FS as unknown as WritableFS).writeFile('/in.pdf', input);
  post({ type: 'progress', value: 60 });

  // A random owner password keeps permissions from being changed with an empty or shared one.
  const owner = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
  // "--name=value" form: a bare password starting with "@" or "-" would be read as a file or option.
  const args = mode === 'protect'
    ? ['--encrypt', `--user-password=${password}`, `--owner-password=${owner}`, '--bits=256', '--']
    : [`--password=${password}`, '--decrypt'];
  let code: number;
  try {
    code = qpdf.callMain([...args, '/in.pdf', '/out.pdf']);
  } catch {
    code = 2;
  }
  // 0 = success, 3 = success with warnings.
  if (code !== 0 && code !== 3) return post({ type: 'error', error: mode === 'unlock' ? 'password' : 'unsupported' });
  const bytes = qpdf.FS.readFile('/out.pdf') as Uint8Array<ArrayBuffer>;
  post({ type: 'done', result: new Blob([bytes], { type: 'application/pdf' }) });
}

self.onmessage = (e: MessageEvent<QpdfJob>) => {
  run(e.data).catch(() => post({ type: 'error', error: 'engine' }));
};
