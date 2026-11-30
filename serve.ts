// Local static server for play-testing LAST FRAME: `node serve.ts` then open http://localhost:8080
// (PORT=9000 node serve.ts for another port). It only serves files under game/; the game needs no server.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_DIR = join(dirname(fileURLToPath(import.meta.url)), 'game');
const PORT = Number(process.env.PORT ?? 8080);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
};

/** Map a request path to a file inside game/, or null when it would climb out of it. */
function resolveGameFile(urlPath: string): string | null {
  const clean = decodeURIComponent(urlPath.split('?')[0] ?? '/');
  const file = normalize(join(GAME_DIR, clean.endsWith('/') ? clean + 'index.html' : clean));
  return file === GAME_DIR || file.startsWith(GAME_DIR + sep) ? file : null;
}

createServer(async (req, res) => {
  const file = resolveGameFile(req.url ?? '/');
  try {
    if (file === null || !(await stat(file)).isFile()) throw new Error('not found');
    res.writeHead(200, { 'content-type': MIME_TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  }
}).listen(PORT, () => console.log(`LAST FRAME on http://localhost:${PORT}`));
