import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';

export type OfficeKind = 'docx' | 'xlsx' | 'pptx';
export type OfficeJob = { kind: OfficeKind; file: File };
export type OfficeReply =
  | { type: 'progress'; value: number }
  | { type: 'done'; result: Blob; pages: number; replaced: number; skipped: number }
  | { type: 'error' };

type Block =
  | { type: 'text'; text: string; size?: number; bold?: boolean; indent?: number }
  | { type: 'table'; rows: string[][] }
  | { type: 'image'; mime: string; data: string }
  | { type: 'page' };

const MAX_ROWS = 5000;
const MAX_COLS = 10;
// Stand-ins for symbols the built-in PDF font lacks. Characters it has (quotes, dashes, ×, ÷) are kept.
const FALLBACK: Record<string, string> = {
  '≤': '<=', '≥': '>=', '≠': '!=', '≈': '~', '−': '-', '‐': '-', '‑': '-', '‒': '–', '―': '—',
  '→': '->', '←': '<-', '↔': '<->', '⇒': '=>', '✓': 'v', '✔': 'v', '✗': 'x', '✘': 'x', '●': '•', '▪': '•', '◦': '•', '∙': '·',
  '\u2002': ' ', '\u2003': ' ', '\u2009': ' ', '\u202F': ' ', '\u200B': '', '\uFEFF': '',
};
const post = (m: OfficeReply) => self.postMessage(m);
const decode = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
  if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[e.toLowerCase()];
});

/** Reads mammoth's small, well-formed HTML. Workers have no DOMParser. */
function fromHtml(html: string): Block[] {
  const blocks: Block[] = [];
  const lists: { ordered: boolean; n: number }[] = [];
  let text = '', prefix = '', size = 11, bold = false;
  let rows: string[][] | null = null;
  let tables = 0;
  const flush = () => {
    if (text.trim()) blocks.push({ type: 'text', text: prefix + text.trim(), size, bold, indent: lists.length * 16 });
    text = ''; prefix = ''; size = 11; bold = false;
  };
  for (const [, close, tag, attrs, plain] of html.matchAll(/<(\/?)(\w+)([^>]*)>|([^<]+)/g)) {
    if (plain) { text += decode(plain); continue; }
    if (tag === 'br') text += '\n';
    else if (tag === 'img') {
      const src = /src="data:(image\/[\w+.-]+);base64,([^"]+)"/.exec(attrs);
      if (src) { if (!rows) flush(); blocks.push({ type: 'image', mime: src[1], data: src[2] }); }
    } else if (tag === 'table') {
      // Nested tables are flattened into the outer one.
      if (!close) { if (!tables++) { flush(); rows = []; } }
      else if (!--tables) { blocks.push({ type: 'table', rows: rows! }); rows = null; text = ''; }
    } else if (rows) {
      if (tag === 'tr' && !close) rows.push([]);
      else if (tag === 'td' || tag === 'th') {
        if (close) rows[rows.length - 1].push(text.trim());
        text = '';
      } else if (tag === 'p' && close) text += '\n';
    } else if (tag === 'ul' || tag === 'ol') {
      flush();
      if (close) lists.pop(); else lists.push({ ordered: tag === 'ol', n: 0 });
    } else if (tag === 'li') {
      flush();
      const list = lists[lists.length - 1];
      if (!close && list) prefix = list.ordered ? `${++list.n}. ` : '• ';
    } else if (/^h[1-6]$/.test(tag)) {
      flush();
      if (!close) { size = Math.max(12, 22 - 2 * Number(tag[1])); bold = true; }
    } else if (tag === 'p') {
      if (close) flush();
    }
  }
  flush();
  return blocks;
}

async function parse({ kind, file }: OfficeJob): Promise<{ blocks: Block[]; landscape: boolean; skipped: number }> {
  const data = await file.arrayBuffer();
  if (kind === 'docx') {
    const mod = await import('mammoth');
    const { value } = await (mod.default ?? mod).convertToHtml({ arrayBuffer: data });
    return { blocks: fromHtml(value), landscape: false, skipped: 0 };
  }
  const blocks: Block[] = [];
  let skipped = 0;
  if (kind === 'xlsx') {
    const XLSX = await import('xlsx');
    const book = XLSX.read(data, { type: 'array', sheetRows: MAX_ROWS + 1 });
    for (const name of book.SheetNames) {
      const all = XLSX.utils.sheet_to_json<string[]>(book.Sheets[name], { header: 1, raw: false, defval: '', blankrows: false });
      if (all.length > MAX_ROWS) skipped++;
      const cells = all.slice(0, MAX_ROWS).map((r) => r.map((v) => String(v ?? '')));
      const filled = (v: string) => v.trim() !== '';
      // Formatting can stretch the used range far past the data.
      while (cells.length && !cells[cells.length - 1].some(filled)) cells.pop();
      const rows = cells.filter((r) => r.some(filled));
      const width = rows.reduce((max, r) => Math.max(max, r.reduce((last, v, i) => (filled(v) ? i + 1 : last), 0)), 0);
      // Wide sheets are split into groups of columns so text stays readable.
      for (let from = 0; from < width; from += MAX_COLS) {
        const chunk = rows.map((r) => Array.from({ length: Math.min(MAX_COLS, width - from) }, (_, i) => r[from + i] ?? ''))
          .filter((r) => r.some(filled));
        if (!chunk.length) continue;
        if (blocks.length) blocks.push({ type: 'page' });
        blocks.push({ type: 'text', text: name, size: 13, bold: true });
        blocks.push({ type: 'table', rows: chunk });
      }
    }
    return { blocks, landscape: true, skipped };
  }
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(data);
  const read = (path: string) => zip.file(path)!.async('string');
  const rels = new Map<string, string>();
  for (const [tag] of (await read('ppt/_rels/presentation.xml.rels')).matchAll(/<Relationship\b[^>]*>/g)) {
    rels.set(/\bId="([^"]+)"/.exec(tag)![1], /\bTarget="([^"]+)"/.exec(tag)![1].replace(/^\/?(ppt\/)?/, 'ppt/'));
  }
  // sldIdLst holds the order the slides are shown in.
  const ids = [...(await read('ppt/presentation.xml')).matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map((m) => m[1]);
  for (const id of ids) {
    if (blocks.length) blocks.push({ type: 'page' });
    for (const [para] of (await read(rels.get(id)!)).matchAll(/<a:p>[\s\S]*?<\/a:p>/g)) {
      const text = [...para.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decode(m[1])).join('');
      blocks.push({ type: 'text', text, size: 14 });
    }
    // A slide without text still gets its own page.
    blocks.push({ type: 'text', text: '' });
  }
  return { blocks, landscape: true, skipped };
}

async function render(blocks: Block[], landscape: boolean) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const strong = await doc.embedFont(StandardFonts.HelveticaBold);
  const supported = new Set(regular.getCharacterSet());
  const [W, H] = landscape ? [841.89, 595.28] : [595.28, 841.89];
  const M = 48;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M, replaced = 0, skipped = 0;
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  const room = (h: number) => { if (y - h < M && y < H - M) newPage(); };
  const clean = (s: string) => Array.from(s.replace(/\t/g, '    ').replace(/\r/g, ''), (c) => {
    if (c === '\n' || supported.has(c.codePointAt(0)!)) return c;
    const fallback = FALLBACK[c];
    if (fallback !== undefined) return fallback;
    replaced++;
    return '?';
  }).join('');
  const wrap = (s: string, font: PDFFont, size: number, max: number) => s.split('\n').flatMap((para) => {
    const lines: string[] = [];
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= max) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      // Break words that are wider than the column.
      for (const c of word) {
        if (line && font.widthOfTextAtSize(line + c, size) > max) { lines.push(line); line = ''; }
        line += c;
      }
    }
    return [...lines, line];
  });
  const draw = (text: string, x: number, top: number, size: number, font: PDFFont) =>
    page.drawText(text, { x, y: top - size, size, font, color: rgb(0.11, 0.11, 0.1) });

  for (const [n, block] of blocks.entries()) {
    if (block.type === 'page') newPage();
    else if (block.type === 'text') {
      const size = block.size ?? 11;
      const font = block.bold ? strong : regular;
      const x = M + (block.indent ?? 0);
      for (const line of wrap(clean(block.text), font, size, W - M - x)) {
        room(size * 1.35);
        draw(line, x, y, size, font);
        y -= size * 1.35;
      }
      y -= size * 0.4;
    } else if (block.type === 'image') {
      if (!/png|jpe?g/.test(block.mime)) { skipped++; continue; }
      const bytes = Uint8Array.from(atob(block.data), (c) => c.charCodeAt(0));
      const image: PDFImage = block.mime === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const s = Math.min(0.75, (W - M * 2) / image.width, (H - M * 2) / image.height);
      room(image.height * s);
      y -= image.height * s;
      page.drawImage(image, { x: M, y, width: image.width * s, height: image.height * s });
      y -= 8;
    } else {
      const cols = block.rows.reduce((max, r) => Math.max(max, r.length), 0);
      if (!cols) continue;
      const weights = Array.from({ length: cols }, (_, i) => block.rows.reduce((max, r) => Math.max(max, Math.min(r[i]?.length ?? 0, 40)), 6));
      const sum = weights.reduce((a, b) => a + b, 0);
      const widths = weights.map((w) => (w / sum) * (W - M * 2));
      for (const row of block.rows) {
        const cells = widths.map((w, i) => wrap(clean(row[i] ?? ''), regular, 9, w - 8));
        const total = cells.reduce((max, c) => Math.max(max, c.length), 1);
        const perPage = Math.floor((H - M * 2 - 8) / 12);
        // Rows taller than a page continue on the next one.
        for (let from = 0; from < total; from += perPage) {
          const height = Math.min(perPage, total - from) * 12 + 6;
          room(height);
          let x = M;
          cells.forEach((lines, i) => {
            page.drawRectangle({ x, y: y - height, width: widths[i], height, borderWidth: 0.5, borderColor: rgb(0.75, 0.75, 0.72) });
            lines.slice(from, from + perPage).forEach((line, j) => draw(line, x + 4, y - 3 - j * 12, 9, regular));
            x += widths[i];
          });
          y -= height;
        }
      }
      y -= 10;
    }
    if (n % 20 === 0) post({ type: 'progress', value: 30 + (n / blocks.length) * 65 });
  }
  return { bytes: await doc.save(), pages: doc.getPageCount(), replaced, skipped };
}

self.onmessage = async (e: MessageEvent<OfficeJob>) => {
  try {
    post({ type: 'progress', value: 5 });
    const parsed = await parse(e.data);
    post({ type: 'progress', value: 30 });
    const out = await render(parsed.blocks, parsed.landscape);
    post({
      type: 'done', result: new Blob([out.bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }),
      pages: out.pages, replaced: out.replaced, skipped: out.skipped + parsed.skipped,
    });
  } catch {
    post({ type: 'error' });
  }
};
