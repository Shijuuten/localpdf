// Sums the gzipped size of everything index.html loads at startup, including static imports.
import { readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMIT = 200 * 1000;
const html = readFileSync('dist/index.html', 'utf8');
const queue = [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+\.(?:js|css))"/g)].map((m) => normalize(m[1]));
const seen = new Set();
let total = 0;
while (queue.length) {
  const file = queue.pop();
  if (seen.has(file)) continue;
  seen.add(file);
  const code = readFileSync(join('dist', file));
  const size = gzipSync(code).length;
  total += size;
  console.log(`${(size / 1000).toFixed(2).padStart(8)} kB  ${file}`);
  if (!file.endsWith('.js')) continue;
  // Static imports only: dynamic import() is loaded later, on demand.
  for (const m of code.toString().matchAll(/(?:\bfrom|\bimport)\s*["'](\.\/[^"']+\.js)["']/g)) queue.push(join(dirname(file), m[1]));
}
console.log(`${(total / 1000).toFixed(2).padStart(8)} kB  total (limit ${LIMIT / 1000} kB)`);
if (!seen.size || total > LIMIT) process.exit(1);
