import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// React Fast Refresh injects an inline script; allow it in dev only.
const devCsp: Plugin = {
  name: 'dev-csp',
  apply: 'serve',
  transformIndexHtml: (html) => html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"),
};

export default defineConfig({ base: './', worker: { format: 'es' }, optimizeDeps: { include: ['@neslinesli93/qpdf-wasm', 'tesseract.js', 'mammoth'] }, plugins: [react(), devCsp] });
