// Copies the OCR worker, engine and language data into public/ so nothing comes from a CDN.
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('public/ocr', { recursive: true });
const files = [
  'tesseract.js/dist/worker.min.js',
  ...['', '-simd', '-relaxedsimd'].map((v) => `tesseract.js-core/tesseract-core${v}-lstm.wasm.js`),
  ...['eng', 'ind'].map((l) => `@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`),
];
for (const file of files) copyFileSync(`node_modules/${file}`, `public/ocr/${file.split('/').pop()}`);
