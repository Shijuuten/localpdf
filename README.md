# LocalPDF

PDF and image tools that run entirely in your browser. Files are processed on your device and are never uploaded.

<!-- After deploying, replace USERNAME and remove this comment. -->
**Live demo:** https://Shijuuten.github.io/localpdf/

## Tools

| Category | Tools |
| :--- | :--- |
| PDF | Merge, Split, Organize (reorder, rotate, delete) |
| Optimize | Compress PDF, Compress Image |
| Convert | Images to PDF, PDF to Images, OCR, Office and PDF |
| Edit and sign | Watermark, Page Numbers, Sign PDF |
| Security | Protect and Unlock PDF |

The interface is available in English and Bahasa Indonesia, with light and dark themes.

## Privacy

- No backend, database, analytics, or external processing APIs.
- A Content Security Policy restricts network connections to the app’s own origin.
- OCR engine and language data are served with the app, not from a CDN. The browser may cache the language data.

To verify, open DevTools → Network, run any tool, and confirm that no request contains your file.

## Getting started

Requires Node.js 20 or newer.

```bash
git clone https://github.com/USERNAME/localpdf.git
cd localpdf
npm install
npm run dev
```

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Starts the development server |
| `npm run build` | Type-checks and builds into `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm run check:size` | Checks that the startup bundle is under 200 kB gzipped (run after `build`) |

The `dev` and `build` commands first copy the OCR files from `node_modules` into `public/ocr/`.

## Tech stack

- React, TypeScript, Vite, Tailwind CSS, lucide-react
- PDF: pdf-lib, PDF.js, qpdf (WebAssembly)
- OCR: Tesseract.js (English and Indonesian)
- Office: mammoth, docx, SheetJS, PptxGenJS, JSZip

Heavy libraries load only when the tool that needs them is used.

SheetJS is installed from its official CDN (`cdn.sheetjs.com`) because the `xlsx` package on the npm registry is outdated. Do not replace it with `npm install xlsx`.

## Project structure

```text
src/
  components/   Layout and shared UI
  context/      Language and theme
  locales/      en.json, id.json
  tools/        One folder per tool
  utils/        Shared helpers
  workers/      Web Workers for heavy processing
scripts/        OCR asset copy and bundle size check
public/         Manifest and icons
```

## Known limitations

- **Office to PDF:** handles basic documents only. Fonts and complex layouts differ from Microsoft Office. PowerPoint converts as text only, and hidden sheets or slides may be included.
- **PDF to Office:** Word and Excel output recovers text only. PowerPoint output is one image per slide.
- **Text in PDFs:** watermarks and Office to PDF support Latin characters only.
- **Strong compression:** turns pages into images, so text can no longer be selected.
- **Offline use:** the app has a web manifest but no service worker, so it does not work offline.
- **Large files:** very large documents may be slow or run out of memory on low-end devices.

## Deployment

The build is a static site. On GitHub Pages, set **Settings → Pages → Source** to **GitHub Actions** and use a workflow that runs `npm ci` and `npm run build`, then publishes `dist/`.
