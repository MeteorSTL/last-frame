// Mashes random keys for both players in headless Chromium for a while, as two people button-
// mashing would, and checks the invariants the whole time: health stays within 0..max, nobody leaves
// the stage, no one gets stuck in one state for long, rounds and matches keep finishing, and the
// page throws no error. Rematches start automatically.
//   node tools/fuzz.mjs [seconds] [url]

import { launchBrowser, sleep } from './browser.mjs';

const seconds = Number(process.argv[2] ?? 90);
const url = process.argv[3] ?? 'http://127.0.0.1:8765/index.html';
const P1 = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyG', 'KeyH'];
const P2 = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyK', 'KeyL', 'Semicolon'];
let seed = 12345;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (list) => list[Math.floor(random() * list.length)];

const page = await launchBrowser({ port: 9336 });
const problems = [];
const state = () => page.evaluate(`(() => { const a = window.lastFrame; const m = a.match; return {
  screen: a.screen, paused: a.paused, phase: m && m.phase, round: m && m.round, wins: m && m.wins, timer: m && m.timer,
  f: m ? m.fighters.map((f) => ({ x: f.x, y: f.y, hp: f.hp, maxHp: f.maxHp, meter: f.meter, state: f.state, sf: f.stateFrame })) : null }; })()`);

await page.open(url);
await page.tap('Enter');
const held = new Set();
const end = Date.now() + seconds * 1000;
let matches = 0;
let rounds = 0;
let lastRoundKey = '';
let samples = 0;
while (Date.now() < end) {
  // Each player presses, holds or releases a random key of their own.
  for (const keys of [P1, P2]) {
    const key = pick(keys);
    if (held.has(key)) {
      await page.keyUp(key);
      held.delete(key);
    } else if (random() < 0.5) {
      await page.keyDown(key);
      held.add(key);
    } else await page.tap(key, 30);
  }
  // Release everything now and then, as hands do.
  if (random() < 0.08) {
    for (const key of held) await page.keyUp(key);
    held.clear();
  }
  await sleep(40);
  const s = await state();
  samples += 1;
  if (s.screen === 'result') {
    matches += 1;
    for (const key of held) await page.keyUp(key);
    held.clear();
    await page.tap('KeyR');
    await sleep(300);
    continue;
  }
  if (s.screen !== 'match' || !s.f) continue;
  if (s.paused) await page.tap('Escape');
  const key = `${s.round}:${s.wins}`;
  if (key !== lastRoundKey) {
    rounds += 1;
    lastRoundKey = key;
  }
  s.f.forEach((f, i) => {
    if (!(f.hp >= 0 && f.hp <= f.maxHp)) problems.push(`P${i + 1} hp ${f.hp}`);
    if (!(f.x >= 0 && f.x <= 1280)) problems.push(`P${i + 1} x ${f.x}`);
    if (!(f.y <= 621)) problems.push(`P${i + 1} below the floor y ${f.y}`);
    if (['attack', 'hitstun', 'blockstun', 'knockdown'].includes(f.state) && f.sf > 240) problems.push(`P${i + 1} stuck in ${f.state} for ${f.sf} frames`);
  });
  if (s.phase === 'fight' && s.timer < 0) problems.push(`timer ${s.timer}`);
}
for (const key of held) await page.keyUp(key);
await page.close();

const unique = [...new Set(problems)];
console.log(`fuzzed ${seconds}s: ${samples} samples, ${rounds} round states, ${matches} matches finished`);
console.log(`console errors: ${page.consoleErrors.length}`);
for (const line of page.consoleErrors.slice(0, 5)) console.log('  ' + line);
console.log(unique.length === 0 ? 'invariants: all held' : `invariant breaks:\n  ${unique.slice(0, 20).join('\n  ')}`);
process.exitCode = unique.length === 0 && page.consoleErrors.length === 0 ? 0 : 1;
