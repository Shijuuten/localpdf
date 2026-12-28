import { PDFDocument, PDFName, PDFRef, StandardFonts, degrees, rgb } from 'pdf-lib';

export interface ImageOptions { size: 'a4' | 'letter' | 'fit'; orientation: 'auto' | 'portrait' | 'landscape'; margin: number }

export interface CompressOptions { format: 'keep' | 'image/jpeg' | 'image/png' | 'image/webp'; quality: number; maxSide: number }

export interface Stamp {
  text?: string; image?: File; format?: '{n}' | '{n} / {N}'; start: number;
  size: number; opacity: number; rotate: number; position: number; // position: 0-8, row by row from top left
  at?: { x: number; y: number }; // top left as a fraction of the visible page; overrides position
}

export type Job =
  | { type: 'stamp'; file: File; pages: number[]; stamp: Stamp }
  | { type: 'compress'; files: File[]; options: CompressOptions }
  | { type: 'images'; files: File[]; options: ImageOptions }
  | { type: 'count'; file: File }
  | { type: 'organize'; file: File; pages: { index: number; rotate: number }[] }
  | { type: 'optimize'; file: File }
  | { type: 'merge'; files: File[] }
  | { type: 'split'; file: File; groups: number[][]; zip: boolean };

export type Reply =
  | { type: 'progress'; value: number }
  | { type: 'done'; result: number | Blob | Blob[] }
  | { type: 'error'; encrypted: boolean; file: string };

const post = (m: Reply) => self.postMessage(m);
let current = '';

const open = async (file: File) => {
  current = file.name;
  return PDFDocument.load(await file.arrayBuffer());
};
const append = async (out: PDFDocument, src: PDFDocument, pages: number[]) =>
  (await out.copyPages(src, pages)).forEach((p) => out.addPage(p));
const toBlob = async (doc: PDFDocument) => new Blob([(await doc.save()) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });

async function fromImages(files: File[], { size, orientation, margin }: ImageOptions) {
  const out = await PDFDocument.create();
  for (const [i, file] of files.entries()) {
    current = file.name;
    const bitmap = await createImageBitmap(file);
    const png = file.type === 'image/png';
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d')!;
    if (!png) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type: png ? 'image/png' : 'image/jpeg', quality: 0.92 });
    const bytes = await blob.arrayBuffer();
    const image = png ? await out.embedPng(bytes) : await out.embedJpg(bytes);

    let width = image.width * 0.75 + margin * 2; // px at 96 dpi -> points
    let height = image.height * 0.75 + margin * 2;
    if (size !== 'fit') {
      const [short, long] = size === 'a4' ? [595.28, 841.89] : [612, 792];
      const landscape = orientation === 'auto' ? image.width > image.height : orientation === 'landscape';
      [width, height] = landscape ? [long, short] : [short, long];
    }
    const s = Math.min((width - margin * 2) / image.width, (height - margin * 2) / image.height);
    const w = image.width * s;
    const h = image.height * s;
    out.addPage([width, height]).drawImage(image, { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h });
    post({ type: 'progress', value: ((i + 1) / files.length) * 95 });
  }
  return toBlob(out);
}

async function compress(files: File[], { format, quality, maxSide }: CompressOptions) {
  const results: Blob[] = [];
  for (const [i, file] of files.entries()) {
    current = file.name;
    const bitmap = await createImageBitmap(file);
    const scale = maxSide ? Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height)) : 1;
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    const ctx = canvas.getContext('2d')!;
    const type = format === 'keep' ? file.type : format;
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type, quality: quality / 100 });
    // Never hand back a bigger file when neither format nor dimensions changed.
    results.push(scale === 1 && type === file.type && blob.size >= file.size ? file : blob);
    post({ type: 'progress', value: ((i + 1) / files.length) * 100 });
  }
  return results;
}

async function stamp(file: File, pages: number[], s: Stamp) {
  const doc = await open(file);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bytes = s.image && (await s.image.arrayBuffer());
  const image = bytes ? (s.image!.type === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes)) : null;
  const total = s.start + pages.length - 1;
  for (const [i, index] of pages.entries()) {
    const page = doc.getPage(index);
    const box = page.getCropBox();
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    // W × H is the page as the reader sees it.
    const [W, H] = angle % 180 ? [box.height, box.width] : [box.width, box.height];
    const text = s.format ? s.format.replace('{n}', String(s.start + i)).replace('{N}', String(total)) : s.text ?? '';
    const w = image ? (W * s.size) / 100 : font.widthOfTextAtSize(text, s.size);
    const h = image ? (w * image.height) / image.width : s.size * 0.72;
    const rad = (s.rotate * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const bw = Math.abs(w * cos) + Math.abs(h * sin);
    const bh = Math.abs(w * sin) + Math.abs(h * cos);
    const cx = s.at ? s.at.x * W + w / 2 : [24 + bw / 2, W / 2, W - 24 - bw / 2][s.position % 3];
    const cy = s.at ? H * (1 - s.at.y) - h / 2 : [H - 24 - bh / 2, H / 2, 24 + bh / 2][Math.floor(s.position / 3)];
    const vx = cx - (w / 2) * cos + (h / 2) * sin;
    const vy = cy - (w / 2) * sin - (h / 2) * cos;
    const [x, y] = angle === 90 ? [box.width - vy, vx]
      : angle === 180 ? [box.width - vx, box.height - vy]
      : angle === 270 ? [vy, box.height - vx]
      : [vx, vy];
    const common = { x: box.x + x, y: box.y + y, rotate: degrees(s.rotate + angle), opacity: s.opacity / 100 };
    if (image) page.drawImage(image, { ...common, width: w, height: h });
    else page.drawText(text, { ...common, size: s.size, font, color: rgb(0.11, 0.11, 0.1) });
    post({ type: 'progress', value: ((i + 1) / pages.length) * 90 });
  }
  return toBlob(doc);
}

async function run(job: Job): Promise<number | Blob | Blob[]> {
  if (job.type === 'stamp') return stamp(job.file, job.pages, job.stamp);
  if (job.type === 'images') return fromImages(job.files, job.options);
  if (job.type === 'compress') return compress(job.files, job.options);
  if (job.type === 'count') return (await open(job.file)).getPageCount();
  if (job.type === 'optimize') {
    current = job.file.name;
    const doc = await PDFDocument.load(await job.file.arrayBuffer(), { updateMetadata: false });
    const { context, catalog } = doc;
    const meta = catalog.get(PDFName.of('Metadata'));
    if (meta instanceof PDFRef) context.delete(meta);
    catalog.delete(PDFName.of('Metadata'));
    const info = context.trailerInfo.Info;
    if (info instanceof PDFRef) context.delete(info);
    delete context.trailerInfo.Info;
    return toBlob(doc);
  }
  if (job.type === 'merge') {
    const out = await PDFDocument.create();
    for (const [i, file] of job.files.entries()) {
      const src = await open(file);
      await append(out, src, src.getPageIndices());
      post({ type: 'progress', value: ((i + 1) / job.files.length) * 95 });
    }
    return toBlob(out);
  }
  if (job.type === 'organize') {
    const src = await open(job.file);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, job.pages.map((p) => p.index));
    copied.forEach((page, i) => {
      page.setRotation(degrees((page.getRotation().angle + job.pages[i].rotate) % 360));
      out.addPage(page);
    });
    return toBlob(out);
  }
  const src = await open(job.file);
  if (!job.zip) {
    const out = await PDFDocument.create();
    await append(out, src, job.groups.flat());
    return toBlob(out);
  }
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const base = job.file.name.replace(/\.pdf$/i, '');
  for (const [i, pages] of job.groups.entries()) {
    const out = await PDFDocument.create();
    await append(out, src, pages);
    const label = pages.length > 1 ? `${pages[0] + 1}-${pages[pages.length - 1] + 1}` : `${pages[0] + 1}`;
    zip.file(`${base}_${i + 1}_p${label}.pdf`, await out.save());
    post({ type: 'progress', value: ((i + 1) / job.groups.length) * 90 });
  }
  return zip.generateAsync({ type: 'blob' });
}

self.onmessage = async (e: MessageEvent<Job>) => {
  try {
    post({ type: 'done', result: await run(e.data) });
  } catch (err) {
    post({ type: 'error', encrypted: String(err).includes('encrypted'), file: current });
  }
};
