// Compressed-size budgets for the initial page and the newly deferred Python
// path. The historical 35/10 KiB limits continue to govern the index entry and
// its CSS; putting lazy Pyodide code into that initial budget would erase the
// distinction this rollout is required to measure. Deferred component/runtime
// chunks have their own fail-closed caps instead of disappearing from the gate.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const BUDGETS = {
  'initial JS': 35 * 1024,
  'initial CSS': 10 * 1024,
  'deferred Challenge JS': 5 * 1024,
  'deferred Challenge CSS': 5 * 1024,
  'deferred Python loader JS': 10 * 1024,
}; // gzip bytes
const assetsDir = join('dist', 'assets');

let files;
try {
  files = readdirSync(assetsDir);
} catch {
  console.error('No dist/assets — run `npm run build` first.');
  process.exit(1);
}

const totals = Object.fromEntries(Object.keys(BUDGETS).map((key) => [key, 0]));
const seen = Object.fromEntries(Object.keys(BUDGETS).map((key) => [key, 0]));
for (const f of files) {
  const bucket = /^index-.*\.js$/.test(f) ? 'initial JS'
    : /^index-.*\.css$/.test(f) ? 'initial CSS'
      : /^student-challenge-.*\.js$/.test(f) ? 'deferred Challenge JS'
        : /^student-challenge-.*\.css$/.test(f) ? 'deferred Challenge CSS'
          : /^runtime-.*\.js$/.test(f) ? 'deferred Python loader JS'
            : null;
  if (!bucket) continue;
  const gz = gzipSync(readFileSync(join(assetsDir, f))).length;
  totals[bucket] += gz;
  seen[bucket] += 1;
  console.log(`  ${f}: ${(gz / 1024).toFixed(2)} kB gzip`);
}

let failed = false;
for (const [bucket, used] of Object.entries(totals)) {
  const budget = BUDGETS[bucket];
  const exactCount = bucket.startsWith('initial ') ? 1 : null;
  const present = exactCount === null ? seen[bucket] >= 1 : seen[bucket] === exactCount;
  const ok = present && used <= budget;
  failed ||= !ok;
  console.log(
    `${ok ? 'OK  ' : 'FAIL'} ${bucket}: ${(used / 1024).toFixed(2)} kB / ${(budget / 1024).toFixed(0)} kB gzip budget (${seen[bucket]} chunk${seen[bucket] === 1 ? '' : 's'})`,
  );
}
process.exit(failed ? 1 : 0);
