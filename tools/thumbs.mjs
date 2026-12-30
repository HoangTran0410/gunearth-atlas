#!/usr/bin/env node
/**
 * Draws the pictures of the viewer's grid: viewer/thumbs/<id>.webp (320 x 240, at most 12 kB) with the viewer's own Orbit camera.
 * Only models that are new or changed are drawn (viewer/thumbs/hashes.json remembers them). Run `npm run index` first.
 *
 *   npm i --no-save playwright-core        (once; uses the Google Chrome that is installed)
 *   node tools/thumbs.mjs                  missing and changed pictures
 *   node tools/thumbs.mjs eiffel-tower     only these, again
 *   node tools/thumbs.mjs --all            everything, again (after the renderer changed)
 *
 * PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core uses a copy installed somewhere else.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const load = (path) => JSON.parse(readFileSync(path, 'utf8'));
const [W, H, MAX] = [320, 240, 12000];
const OUT = join(ROOT, 'viewer', 'thumbs');
const models = load(join(ROOT, 'models', 'index.json')).models;
const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
mkdirSync(OUT, { recursive: true });
const hashFile = join(OUT, 'hashes.json');
const hashes = existsSync(hashFile) ? load(hashFile) : {};
const hashOf = (m) => createHash('sha1').update(readFileSync(join(ROOT, m.path ?? `models/${m.id}.json`))).digest('hex').slice(0, 12);

// pictures of models that are gone
for (const f of readdirSync(OUT)) if (f.endsWith('.webp') && !models.some((m) => `${m.id}.webp` === f)) rmSync(join(OUT, f));
for (const id of Object.keys(hashes)) if (!models.some((m) => m.id === id)) delete hashes[id];

const todo = models.filter((m) => (only.length ? only.includes(m.id) : args.includes('--all') || hashes[m.id] !== hashOf(m) || !existsSync(join(OUT, `${m.id}.webp`))));
const save = () => writeFileSync(hashFile, JSON.stringify(Object.fromEntries(Object.entries(hashes).sort()), null, 1) + '\n');
if (!todo.length) {
  save();
  console.log('all pictures are up to date');
  process.exit(0);
}

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = createServer((q, r) => {
  let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (p.endsWith('/')) p += 'index.html';
  try {
    const body = readFileSync(join(ROOT, p));
    r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? 'application/octet-stream' }).end(body);
  } catch { r.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ channel: 'chrome' });
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(`http://127.0.0.1:${server.address().port}/viewer/?thumbs`);
  await page.waitForFunction(() => window.thumbnail);
  for (const m of todo) {
    try {
      const url = await page.evaluate((a) => window.thumbnail(...a), [m.id, W, H, MAX]);
      const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
      writeFileSync(join(OUT, `${m.id}.webp`), bytes);
      hashes[m.id] = hashOf(m);
      if (bytes.length > MAX) console.log(`${m.id}: ${bytes.length} bytes, over ${MAX}`);
    } catch (e) {
      failed++;
      console.error(`${m.id}: ${e.message.split('\n')[0]}`);
    }
  }
} finally {
  save();
  await browser.close();
  server.close();
}
console.log(`${todo.length - failed} drawn, ${failed} failed`);
process.exit(failed ? 1 : 0);
