export type Target = 'docx' | 'xlsx' | 'pptx';
export interface Item { s: string; x: number; y: number; w: number; h: number } // points, y grows downward
export interface PageData { width: number; height: number; items: Item[]; image?: string }
export type ExportJob = { target: Target; pages: PageData[] };
export type ExportReply = { type: 'done'; result: Blob } | { type: 'error' };

interface Cell { text: string; x: number; end: number }
interface Line { y: number; h: number; cells: Cell[] }

/** Groups text runs into lines, and splits a line into cells at wide gaps. */
function toLines(items: Item[]): Line[] {
  const rows: { y: number; h: number; items: Item[] }[] = [];
  for (const item of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(item.y - row.y) < Math.max(item.h, row.h) * 0.5) row.items.push(item);
    else rows.push({ y: item.y, h: item.h, items: [item] });
  }
  return rows.map(({ y, h, items: row }) => {
    const cells: Cell[] = [];
    for (const { s, x, w } of row.sort((a, b) => a.x - b.x)) {
      // Control characters are not allowed inside Office XML.
      const text = s.replace(/[\u0000-\u0008\u000B-\u001F]/g, '');
      const last = cells[cells.length - 1];
      if (last && x - last.end < h * 1.2) {
        const space = x - last.end > h * 0.2 && !last.text.endsWith(' ') && !text.startsWith(' ');
        last.text += (space ? ' ' : '') + text;
        last.end = x + w;
      } else if (text.trim()) cells.push({ text, x, end: x + w });
    }
    return { y, h, cells };
  }).filter((line) => line.cells.length);
}

async function toDocx(pages: PageData[]) {
  const { Document, Packer, Paragraph, TextRun } = await import('docx');
  const children = pages.flatMap((page, p) => {
    const lines = toLines(page.items);
    const right = Math.max(0, ...lines.map((l) => l.cells[l.cells.length - 1].end));
    const paragraphs: { text: string; size: number }[] = [];
    let previous: Line | undefined;
    for (const line of lines) {
      const text = line.cells.map((c) => c.text.trim()).join('\t');
      // Join wrapped lines: close together, same size, and the previous one ran to the right margin.
      const wrapped = previous && line.y - previous.y < line.h * 1.7 && Math.abs(line.h - previous.h) < 1
        && previous.cells.length === 1 && line.cells.length === 1 && previous.cells[0].end > right * 0.85;
      if (wrapped) paragraphs[paragraphs.length - 1].text += ` ${text}`;
      else paragraphs.push({ text, size: line.h });
      previous = line;
    }
    if (!paragraphs.length) paragraphs.push({ text: '', size: 11 });
    return paragraphs.map((para, i) => new Paragraph({
      pageBreakBefore: p > 0 && i === 0,
      spacing: { after: 120 },
      children: para.text.split('\t').map((part, j) => new TextRun({ text: j ? `\t${part}` : part, size: Math.round(Math.min(36, Math.max(8, para.size)) * 2) })),
    }));
  });
  return Packer.toBlob(new Document({ sections: [{ children }] }));
}

async function toXlsx(pages: PageData[]) {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  pages.forEach((page, p) => {
    const lines = toLines(page.items);
    // Cells that start at about the same x position share a column.
    const columns: number[] = [];
    let last = -Infinity;
    for (const x of lines.flatMap((l) => l.cells.map((c) => c.x)).sort((a, b) => a - b)) {
      if (x - last > 12) columns.push(x);
      last = x;
    }
    const rows = lines.map((line) => {
      const row: (string | number)[] = [];
      for (const cell of line.cells) {
        let i = columns.length - 1;
        while (i > 0 && columns[i] > cell.x) i--;
        const text = cell.text.trim();
        // Only unambiguous integers become numbers, so codes like 007 stay intact.
        row[i] = row[i] !== undefined ? `${row[i]} ${text}` : /^(0|-?[1-9]\d{0,14})$/.test(text) ? Number(text) : text;
      }
      return Array.from(row, (v) => v ?? '');
    });
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), `Page ${p + 1}`);
  });
  return new Blob([XLSX.write(book, { type: 'array', bookType: 'xlsx' })]);
}

async function toPptx(pages: PageData[]) {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const deck = new PptxGenJS();
  const [W, H] = [pages[0].width / 72, pages[0].height / 72];
  deck.defineLayout({ name: 'PDF', width: W, height: H });
  deck.layout = 'PDF';
  for (const page of pages) {
    const s = Math.min(W / (page.width / 72), H / (page.height / 72));
    const w = (page.width / 72) * s;
    const h = (page.height / 72) * s;
    deck.addSlide().addImage({ data: page.image!, x: (W - w) / 2, y: (H - h) / 2, w, h });
  }
  return (await deck.write({ outputType: 'blob' })) as Blob;
}

self.onmessage = async (e: MessageEvent<ExportJob>) => {
  try {
    const { target, pages } = e.data;
    const result = await { docx: toDocx, xlsx: toXlsx, pptx: toPptx }[target](pages);
    self.postMessage({ type: 'done', result } satisfies ExportReply);
  } catch {
    self.postMessage({ type: 'error' } satisfies ExportReply);
  }
};
