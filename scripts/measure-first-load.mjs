#!/usr/bin/env node
/**
 * First-load JS per route (DOD M7): fetches each page from a running production
 * server (`next start` or a Preview), collects every `<script src>` and sums their
 * gzip sizes. Next 16 no longer prints route sizes in `next build`.
 *
 *   node scripts/measure-first-load.mjs [baseUrl] [path ...]
 * Defaults: http://localhost:3000, /i/seedguest001, …/upload, /w/ana-i-marko/galerija.
 * Exits 1 when `/i/:token` exceeds 250 KB gzip.
 */
import { gzipSync } from 'node:zlib';

const [base = 'http://localhost:3000', ...rest] = process.argv.slice(2);
const paths = rest.length
  ? rest
  : ['/i/seedguest001', '/i/seedguest001/upload', '/w/ana-i-marko/galerija', '/', '/app'];
const LIMIT_KB = 250;
const sizes = new Map();

const gzipSize = async (url) => {
  if (!sizes.has(url)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    sizes.set(url, gzipSync(Buffer.from(await response.arrayBuffer()), { level: 9 }).length);
  }
  return sizes.get(url);
};

let failed = false;
for (const path of paths) {
  const page = await fetch(new URL(path, base), { redirect: 'manual' });
  if (page.status >= 300) {
    process.stdout.write(`${path.padEnd(32)} ${page.status} (skipped)\n`);
    continue;
  }
  const html = await page.text();
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((match) => new URL(match[1], base).href);
  let total = 0;
  for (const script of new Set(scripts)) total += await gzipSize(script);
  const kb = total / 1024;
  const over = path.startsWith('/i/') && !path.includes('/upload') && !path.includes('/galerija') && kb > LIMIT_KB;
  failed ||= over;
  process.stdout.write(
    `${path.padEnd(32)} ${kb.toFixed(1).padStart(7)} KB gzip, ${new Set(scripts).size} scripts${over ? '  > limit' : ''}\n`,
  );
}
process.exit(failed ? 1 : 0);
