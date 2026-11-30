// Plays LAST FRAME in headless Chromium with real key presses, the way two people at one keyboard
// would, and checks the acceptance list: start from the title, both pick fighters, both move at the
// same time, each lands a hit, a blow out of range misses, a round and the match end with a winner,
// a lost focus releases held keys, and a rematch starts clean. Prints PASS/FAIL lines and saves a
// few frames into _shots/playtest/.
//   node tools/playtest.mjs [url]

import { mkdirSync, writeFileSync } from 'node:fs';
import { launchBrowser, sleep } from './browser.mjs';

const url = process.argv[2] ?? 'http://127.0.0.1:8765/index.html';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const page = await launchBrowser({ port: 9335 });
mkdirSync('_shots/playtest', { recursive: true });
const snap = async (name) => writeFileSync(`_shots/playtest/${name}.jpg`, await page.screenshot('jpeg', 80));
const state = () => page.evaluate(`(() => { const a = window.lastFrame; const m = a.match; return {
  screen: a.screen, paused: a.paused,
  phase: m && m.phase, round: m && m.round, wins: m && m.wins, matchWinner: m && m.matchWinner, timer: m && m.timer,
  f: m ? m.fighters.map((f) => ({ x: Math.round(f.x), y: Math.round(f.y), hp: f.hp, state: f.state, facing: f.facing })) : null }; })()`);
const waitFor = async (predicate, ms = 8000) => {
  const end = Date.now() + ms;
  let s = await state();
  while (!predicate(s) && Date.now() < end) {
    await sleep(100);
    s = await state();
  }
  return s;
};

try {
  await page.open(url);
  let s = await state();
  check('title screen shows', s.screen === 'title', s.screen);
  await snap('1-title');
  await page.click(640, 393);
  s = await waitFor((x) => x.screen === 'select', 2000);
  check('clicking FIGHTER SELECT opens fighter select', s.screen === 'select');
  await snap('1b-select');
  await page.tap('KeyF');
  await page.tap('KeyK');
  s = await waitFor((x) => x.screen === 'match', 3000);
  check('both players ready starts the match', s.screen === 'match');
  s = await waitFor((x) => x.phase === 'fight', 5000);
  check('round intro gives way to the fight', s.phase === 'fight');
  await snap('2-fight-start');

  // Out of range: both swing from where they start.
  const start = s;
  await page.tap('KeyF');
  await page.tap('KeyK');
  await sleep(500);
  s = await state();
  check('attacks from across the stage miss', s.f[0].hp === start.f[0].hp && s.f[1].hp === start.f[1].hp, `gap ${Math.abs(start.f[0].x - start.f[1].x)}`);

  // Both walk in at once.
  await page.keyDown('KeyD');
  await page.keyDown('ArrowLeft');
  await sleep(400);
  s = await state();
  check('P1 and P2 move at the same time', s.f[0].x > start.f[0].x && s.f[1].x < start.f[1].x, `${start.f[0].x}->${s.f[0].x}, ${start.f[1].x}->${s.f[1].x}`);
  s = await waitFor((x) => Math.abs(x.f[0].x - x.f[1].x) < 110, 4000);
  await page.keyUp('KeyD');
  await page.keyUp('ArrowLeft');

  // Lost focus while a key is held: the fighter must stop.
  await page.keyDown('KeyA');
  await sleep(150);
  await page.send('Runtime.evaluate', { expression: 'window.dispatchEvent(new Event("blur"))' });
  await sleep(200);
  const afterBlur = await state();
  await sleep(300);
  const later = await state();
  check('blur releases held keys', afterBlur.f[0].x === later.f[0].x, `x ${afterBlur.f[0].x} -> ${later.f[0].x}`);
  check('blur pauses the match', later.paused === true);
  await snap('2b-paused');
  await page.keyUp('KeyA');
  // A key pressed inside the pause menu must not carry into the fight after resuming.
  await page.keyDown('KeyD');
  await page.tap('Escape');
  s = await waitFor((x) => x.paused === false, 1000);
  await sleep(300);
  const resumed = await state();
  await page.keyUp('KeyD');
  check('keys held through the pause do not walk after resume', resumed.f[0].x === s.f[0].x, `x ${s.f[0].x} -> ${resumed.f[0].x}`);

  // Close in again and trade: P1 jabs, then P2 jabs.
  await page.keyDown('KeyD');
  s = await waitFor((x) => Math.abs(x.f[0].x - x.f[1].x) < 112, 3000);
  await page.keyUp('KeyD');
  const before = await state();
  await page.tap('KeyF');
  await sleep(350);
  s = await state();
  check('P1 lands a hit', s.f[1].hp < before.f[1].hp, `P2 hp ${before.f[1].hp} -> ${s.f[1].hp}`);
  await snap('3-p1-hit');
  await sleep(300);
  const before2 = await state();
  await page.tap('KeyK');
  await sleep(350);
  s = await state();
  check('P2 lands a hit', s.f[0].hp < before2.f[0].hp, `P1 hp ${before2.f[0].hp} -> ${s.f[0].hp}`);

  // P2 holds guard; P1 walks in and throws with F+G pressed together.
  await page.keyDown('ArrowDown');
  await page.keyDown('KeyD');
  s = await waitFor((x) => Math.abs(x.f[0].x - x.f[1].x) < 112, 3000);
  await page.keyUp('KeyD');
  await sleep(300);
  const beforeThrow = await state();
  await page.keyDown('KeyF');
  await page.keyDown('KeyG');
  await sleep(60);
  await page.keyUp('KeyF');
  await page.keyUp('KeyG');
  await sleep(250);
  s = await state();
  await snap('3b-throw');
  await page.keyUp('ArrowDown');
  check('F+G throws a guarding P2', s.f[1].hp < beforeThrow.f[1].hp, `P2 hp ${beforeThrow.f[1].hp} -> ${s.f[1].hp}, state ${s.f[1].state}`);
  await sleep(900);

  // Jump-in: P1 jumps toward P2 and swings in the air.
  await sleep(600);
  const beforeAir = await state();
  await page.keyDown('KeyD');
  await page.tap('KeyW', 40);
  await sleep(140);
  await page.tap('KeyF', 40);
  await sleep(120);
  await snap('3c-air');
  await page.keyUp('KeyD');
  await sleep(500);
  s = await state();
  check('P1 jump-in air attack lands', s.f[1].hp < beforeAir.f[1].hp, `P2 hp ${beforeAir.f[1].hp} -> ${s.f[1].hp}`);
  await sleep(600);

  // P1 presses until the round ends; P2 stands still.
  const round = s.round;
  for (let i = 0; i < 200; i += 1) {
    s = await state();
    if (s.phase !== 'fight') break;
    if (Math.abs(s.f[0].x - s.f[1].x) > 112) {
      await page.keyDown('KeyD');
      await sleep(120);
      continue;
    }
    await page.keyUp('KeyD');
    await page.tap(i % 3 === 2 ? 'KeyG' : 'KeyF', 40);
    await sleep(180);
  }
  await page.keyUp('KeyD');
  s = await waitFor((x) => x.phase === 'roundEnd' || x.phase === 'intro' || x.round > round, 3000);
  check('round ends with P1 ahead', s.wins && s.wins[0] >= 1, `wins ${s.wins}`);
  await snap('4-round-end');
  const hpAtEnd = s.f.map((f) => f.hp);
  await page.tap('KeyK');
  await page.tap('KeyF');
  await sleep(300);
  s = await state();
  check('no damage after the round ends', s.phase !== 'roundEnd' || s.f.every((f, i) => f.hp === hpAtEnd[i]));

  // Let P2 win the next round.
  s = await waitFor((x) => x.phase === 'fight', 6000);
  for (let i = 0; i < 400; i += 1) {
    s = await state();
    if (s.screen !== 'match' || s.phase === 'matchEnd') break;
    if (s.phase !== 'fight') { await sleep(150); continue; }
    if (Math.abs(s.f[0].x - s.f[1].x) > 112) {
      await page.keyDown('ArrowLeft');
      await sleep(120);
      continue;
    }
    await page.keyUp('ArrowLeft');
    await page.tap(i % 3 === 2 ? 'KeyL' : 'KeyK', 40);
    await sleep(180);
  }
  await page.keyUp('ArrowLeft');
  s = await state();
  console.log('      after P2 loop:', JSON.stringify(s));
  check('P2 can win a round', s.wins && s.wins[1] >= 1, `wins ${s.wins}`);
  s = await waitFor((x) => x.screen === 'result' || x.phase === 'matchEnd', 30000);
  s = await waitFor((x) => x.screen === 'result', 6000);
  check('match ends on the result screen with a winner', s.screen === 'result' && s.matchWinner !== null, `winner ${s.matchWinner}`);
  await sleep(900);
  await snap('5-result');
  await page.tap('KeyR');
  s = await waitFor((x) => x.screen === 'match', 2000);
  check('R starts a clean rematch', s.screen === 'match' && s.round === 1 && s.wins[0] === 0 && s.wins[1] === 0 && s.f.every((f) => f.hp > 0));
} catch (err) {
  check('play-test ran to the end', false, err.message);
} finally {
  check('no console errors', page.consoleErrors.length === 0, page.consoleErrors.slice(0, 3).join(' | '));
  const outside = page.requests.filter((u) => !u.startsWith('http://127.0.0.1') && !u.startsWith('data:') && u !== 'about:blank');
  check('no request outside the game', outside.length === 0, outside.slice(0, 3).join(' '));
  await page.close();
  const failed = results.filter((ok) => !ok).length;
  console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
  process.exitCode = failed === 0 ? 0 : 1;
}
