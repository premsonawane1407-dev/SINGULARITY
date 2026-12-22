// Bundle-size guard: fails the build when the production files grow past their budget, and when something that
// must not be shipped (a source map) is in dist/. Run after `npm run build`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const BUDGET = {
  totalJsGzipKB: 350, // all JavaScript together, gzip (1.0.0: 281; with the game and its new places: 327, of which 26 load on visiting)
  largestJsRawKB: 640, // three.js is the largest single file (1.0.0: 568)
  cssGzipKB: 12, // (1.0.0: 5.8; with the game: 11.4)
};

const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
const files = walk(dist);
const js = files.filter((f) => f.endsWith('.js') && !f.endsWith('sw.js'));
const css = files.filter((f) => f.endsWith('.css'));
const kb = (n) => n / 1024;
const gz = (f) => gzipSync(readFileSync(f)).length;

const totalJsGzip = kb(js.reduce((s, f) => s + gz(f), 0));
const largestJsRaw = kb(Math.max(...js.map((f) => statSync(f).size)));
const cssGzip = kb(css.reduce((s, f) => s + gz(f), 0));
const maps = files.filter((f) => f.endsWith('.map'));

const rows = [
  ['JavaScript, gzip', totalJsGzip, BUDGET.totalJsGzipKB],
  ['largest JavaScript file, raw', largestJsRaw, BUDGET.largestJsRawKB],
  ['CSS, gzip', cssGzip, BUDGET.cssGzipKB],
];
let failed = false;
for (const [name, value, limit] of rows) {
  const ok = value <= limit;
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${value.toFixed(1)} kB (budget ${limit} kB)`);
}
if (maps.length > 0) {
  failed = true;
  console.log(`FAIL source maps shipped: ${maps.map((m) => m.split(/[\\/]/).pop()).join(', ')}`);
} else console.log('ok   no source maps');
process.exit(failed ? 1 : 0);
