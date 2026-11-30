// LAST FRAME — hand-in program (Node 22.18+, standard library only).
//
// The game itself is the static folder game/ (open game/index.html in desktop Chrome, or serve it with
// `node serve.ts`). This program copies game/ and screenshots/ into the output directory and writes
// dossier.json with the make.fun library in vendor/, which the judge reads.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The scorer's caps for this bounty: 4 screenshots of 256 KiB, 993 game entries, 48 MiB, 1000-byte paths. */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy one folder of the repository into the output directory (an empty folder when the source is missing). */
function copyFolder(name: string): void {
  const from = join(ROOT, name);
  const to = join(OUTPUT, name);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

/** One line per screenshot over its cap, so a bad hand-in says why before it is entered. */
function screenshotProblems(): string[] {
  const dir = join(OUTPUT, 'screenshots');
  const problems: string[] = [];
  const shots = readdirSync(dir).filter((name) => !name.startsWith('.')).sort();
  if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (3 or 4 needed)`);
  for (const name of shots) {
    const bytes = statSync(join(dir, name)).size;
    if (bytes > CAPS.screenshots!.max_bytes!) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
  }
  return problems;
}

function handIn(): void {
  mkdirSync(OUTPUT, { recursive: true });
  copyFolder('game');
  copyFolder('screenshots');
  try {
    writeFileSync(join(OUTPUT, 'dossier.json'), buildDossier(OUTPUT, CAPS));
    console.log(`LAST FRAME handed in to ${OUTPUT}`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    for (const line of screenshotProblems()) console.error(`  ${line}`);
    process.exitCode = 1;
  }
}

handIn();
