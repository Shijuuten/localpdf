import type { PageData, Target } from '../workers/pdfExport.worker';
import { pdfjs } from './pdfWorker';

/** Reads text positions (DOCX, XLSX) or page images (PPTX), one page at a time. */
export async function extractPages(
  doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>,
  target: Target,
  onPage: (done: number) => void,
  cancelled: () => boolean,
) {
  const pages: PageData[] = [];
  const canvas = document.createElement('canvas');
  for (let n = 1; n <= doc.numPages; n++) {
    if (cancelled()) break;
    const page = await doc.getPage(n);
    const view = page.getViewport({ scale: 1 });
    const data: PageData = { width: view.width, height: view.height, items: [] };
    if (target === 'pptx') {
      const viewport = page.getViewport({ scale: Math.min(1.5, 2400 / Math.max(view.width, view.height)) });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
      data.image = canvas.toDataURL('image/jpeg', 0.85);
    } else {
      for (const item of (await page.getTextContent()).items) {
        if (!('str' in item) || !item.str) continue;
        const [, , c, d, x, y] = pdfjs.Util.transform(view.transform, item.transform);
        data.items.push({ s: item.str, x, y, w: item.width, h: Math.hypot(c, d) });
      }
    }
    page.cleanup();
    pages.push(data);
    onPage(n);
  }
  return pages;
}
