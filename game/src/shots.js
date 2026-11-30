// Screenshot scenes behind ?shot=<name>. Each scene plays the real match rules forward from a fresh
// match with two scripted pilots pressing the same inputs a player would, stops on the moment the
// scene is about (a heavy hit landing, a last-frame parry, the final KO), and holds that frame. The
// same scene always gives the same picture, and nothing is drawn that the game itself did not do.

import { createMatch, stepMatch } from './core/match.js';
import { FIGHTERS } from './core/fighters.js';
import { SCREEN_MATCH, SCREEN_RESULT, SCREEN_SELECT, SCREEN_TITLE } from './app.js';

const NO_KEYS = { left: false, right: false, up: false, down: false, light: false, heavy: false, special: false };
const MAX_FRAMES = 60 * 120;

function keys(held = {}, pressed = {}) {
  return { held: { ...NO_KEYS, ...held }, pressed: { ...NO_KEYS, ...pressed } };
}

/** Distance between the two fighters' feet. */
function gap(match) {
  return Math.abs(match.fighters[0].x - match.fighters[1].x);
}

/** Can this fighter act right now (not mid-move, not stunned)? */
function free(fighter) {
  return fighter.move === null && (fighter.state === 'idle' || fighter.state === 'walk');
}

/**
 * A pilot that walks to `range` from the other fighter and then presses `button` once it is free.
 * `guard` makes it hold block instead of attacking; `lateGuard` makes it tap block only when the
 * other fighter's attack is about to become active (the last-frame parry).
 */
function pilot({ range = 90, button = 'light', guard = false, lateGuard = false, idle = false } = {}) {
  let cooldown = 0;
  return (match, me) => {
    const self = match.fighters[me];
    const other = match.fighters[1 - me];
    const toward = other.x > self.x ? 'right' : 'left';
    const away = toward === 'right' ? 'left' : 'right';
    if (idle || match.phase !== 'fight') return keys();
    if (lateGuard && other.move && other.move.phase === 'startup') {
      const left = other.move.def.startup - other.move.frame;
      if (left <= 3) return keys({ down: true }, { down: true });
    }
    if (guard) return keys({ down: true });
    cooldown -= 1;
    const distance = gap(match);
    if (distance > range + 12) return keys({ [toward]: true });
    if (distance < range - 40) return keys({ [away]: true });
    if (free(self) && cooldown <= 0) {
      cooldown = 24;
      return keys({ [button]: true }, { [button]: true });
    }
    return keys();
  };
}

/** Play `match` with two pilots until `until(match, events)` is true; returns the last events. */
function playUntil(match, pilots, until) {
  let events = [];
  for (let i = 0; i < MAX_FRAMES; i += 1) {
    const frame = [pilots[0](match, 0), pilots[1](match, 1)];
    events = stepMatch(match, frame);
    if (until(match, events)) return events;
  }
  return events;
}

/** Keep stepping with no input for `frames` steps (lets a hit spark bloom or a banner settle). */
function hold(match, frames) {
  let events = [];
  for (let i = 0; i < frames; i += 1) events = stepMatch(match, [keys(), keys()]);
  return events;
}

const ids = () => FIGHTERS.map((f) => f.id);

const SCENES = {
  title(flow) {
    flow.show(SCREEN_TITLE);
  },
  select(flow) {
    flow.app.ui.picks = [0, 1];
    flow.app.ui.ready = [true, false];
    flow.show(SCREEN_SELECT);
  },
  /** Cover: mid-match, the long heavy attack connecting from range while health is already down. */
  heavy(flow) {
    const match = createMatch({ fighters: ids(), roundsToWin: 2, seed: 7 });
    playUntil(match, [pilot({ range: 80, button: 'light' }), pilot({ range: 85, button: 'light' })],
      (m) => m.fighters[0].hp < m.fighters[0].maxHp * 0.75 && m.fighters[1].hp < m.fighters[1].maxHp * 0.8);
    const events = playUntil(match, [pilot({ range: 70, button: 'light' }), pilot({ range: 150, button: 'heavy' })],
      (m, ev) => ev.some((e) => e.type === 'hit' && e.player === 1 && e.move !== 'light'));
    flow.adopt(SCREEN_MATCH, match, [...events, ...hold(match, 2)]);
  },
  /** The signature move: a guard pressed in the last frames before a heavy lands. */
  parry(flow) {
    const match = createMatch({ fighters: ids(), roundsToWin: 2, seed: 11 });
    const events = playUntil(match, [pilot({ range: 140, button: 'heavy' }), pilot({ range: 140, lateGuard: true, idle: false, button: 'light' })],
      (m, ev) => ev.some((e) => e.type === 'parry'));
    flow.adopt(SCREEN_MATCH, match, [...events, ...hold(match, 3)]);
  },
  /** Special move on screen. */
  special(flow) {
    const match = createMatch({ fighters: ids(), roundsToWin: 2, seed: 5 });
    match.fighters.forEach((f) => { f.meter = f.maxMeter; });
    const events = playUntil(match, [pilot({ range: 200, button: 'special' }), pilot({ range: 90, button: 'light' })],
      (m, ev) => ev.some((e) => e.type === 'hit' && e.move === 'special'));
    flow.adopt(SCREEN_MATCH, match, [...events, ...hold(match, 2)]);
  },
  /** The deciding KO of the match, before the result screen. */
  ko(flow) {
    const match = createMatch({ fighters: ids(), roundsToWin: 2, seed: 3 });
    const events = playUntil(match, [pilot({ range: 85, button: 'light' }), pilot({ range: 150, button: 'heavy' })],
      (m) => m.phase === 'matchEnd' && m.phaseFrame >= 40);
    flow.adopt(SCREEN_MATCH, match, events);
  },
  /** The result screen with the winner. */
  result(flow) {
    const match = createMatch({ fighters: ids(), roundsToWin: 2, seed: 3 });
    playUntil(match, [pilot({ range: 85, button: 'light' }), pilot({ range: 150, button: 'heavy' })],
      (m) => m.phase === 'matchEnd' && m.phaseFrame > 150);
    flow.adopt(SCREEN_RESULT, match, []);
  },
};

/** Build the named scene, then draw it every display frame without stepping the rules. */
export function runShotScene(name, flow, view) {
  const scene = SCENES[name] ?? SCENES.title;
  scene(flow);
  const t = Number(new URLSearchParams(location.search).get('t') ?? 1.5);
  function draw() {
    const { app } = flow;
    const now = t;
    if (app.screen === SCREEN_TITLE) view.drawTitle(app.ui, now);
    else if (app.screen === SCREEN_SELECT) view.drawSelect(app.ui, now);
    else if (app.screen === SCREEN_MATCH) view.drawMatch(app.match, flow.takeEvents(), now, app.ui);
    else view.drawResult(app.match, app.ui, now);
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  document.documentElement.dataset.shotReady = name;
}
