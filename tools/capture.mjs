// Takes the official screenshots: serves game/ locally, opens each ?shot= scene in headless
// Chromium at 1280x720, and saves a JPEG under 256 KiB into screenshots/ (or --out <dir>).
//   node tools/capture.mjs                       # the scenes in SHOTS below
//   node tools/capture.mjs --out _shots heavy parry   # chosen scenes into a scratch folder

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, sleep } from './browser.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'game');
const MAX_BYTES = 262144;
const SHOTS = [
  ['1-cover.jpg', 'heavy'],
  ['2-parry.jpg', 'parry'],
  ['3-throw.jpg', 'throw'],
  ['4-winner.jpg', 'ko'],
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.css': 'text/css' };

function serveGame(port) {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const file = normalize(join(GAME, decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/\/$/, '/index.html')));
      try {
        if (!file.startsWith(GAME) || !(await stat(file)).isFile()) throw new Error();
        res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
        res.end(await readFile(file));
      } catch {
        res.writeHead(404);
        res.end();
      }
    });
    server.listen(port, () => resolve(server));
  });
}

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outDir = outIndex >= 0 ? join(ROOT, args.splice(outIndex, 2)[1]) : join(ROOT, 'screenshots');
const chosen = args.length > 0 ? args.map((scene, i) => [`${i + 1}-${scene}.jpg`, scene]) : SHOTS;
mkdirSync(outDir, { recursive: true });

const port = 8791;
const server = await serveGame(port);
const page = await launchBrowser({ port: 9334 });
try {
  for (const [name, scene] of chosen) {
    await page.open(`http://127.0.0.1:${port}/index.html?shot=${scene}`);
    await sleep(600);
    let quality = 90;
    let image = await page.screenshot('jpeg', quality);
    while (image.length > MAX_BYTES && quality > 40) {
      quality -= 8;
      image = await page.screenshot('jpeg', quality);
    }
    writeFileSync(join(outDir, name), image);
    console.log(`${name}  scene=${scene}  q=${quality}  ${image.length} bytes`);
  }
  if (page.consoleErrors.length > 0) console.log('console errors:\n  ' + page.consoleErrors.join('\n  '));
  const outside = page.requests.filter((url) => !url.startsWith(`http://127.0.0.1:${port}/`) && !url.startsWith('data:') && url !== 'about:blank');
  if (outside.length > 0) console.log('requests outside game/:\n  ' + outside.join('\n  '));
} finally {
  await page.close();
  server.close();
}
