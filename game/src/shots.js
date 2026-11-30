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

/** The nearest two fighters' feet can be: the sum of their push-box half widths. */
function closestGap(a, b) {
  const half = (fighter) => {
    const def = FIGHTERS.find((f) => f.id === fighter.id) ?? {};
    return def.pushHalfWidth ?? (def.width ?? 60) / 2;
  };
  return half(a) + half(b);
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
  let guarding = false;
  return (match, me) => {
    const self = match.fighters[me];
    const other = match.fighters[1 - me];
    const toward = other.x > self.x ? 'right' : 'left';
    const away = toward === 'right' ? 'left' : 'right';
    if (match.phase !== 'fight') return keys();
    if (lateGuard && other.move) {
      // Guard only in the last few frames of the other's wind-up, and keep it up through the swing.
      const left = other.move.def.startup - other.move.frame;
      if ((other.move.phase === 'startup' && left <= 3) || (guarding && other.move.phase === 'active')) {
        const fresh = !guarding;
        guarding = true;
        return keys({ down: true }, { down: fresh });
      }
    }
    guarding = false;
    if (idle) return keys();
    if (guard) return keys({ down: true });
    cooldown -= 1;
    const distance = gap(match);
    // Bodies cannot get closer than their push boxes allow, so a range inside that is reached at contact.
    const want = Math.max(range, closestGap(self, other) + 4);
    if (distance > want + 12) return keys({ [toward]: true });
    if (distance < want - 40) return keys({ [away]: true });
    if (free(self) && cooldown <= 0) {
      cooldown = 24;
      // The throw is light and heavy pressed together.
      const buttons = button === 'throw' ? { light: true, heavy: true } : { [button]: true };
      return keys(buttons, buttons);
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

/** A three-round match: P1 wins round one with jabs, P2 wins rounds two and three with heavies. */
function playMatchToEnd(framesAfterEnd) {
  const match = createMatch({ fighters: ids(), roundsToWin: 2, seed: 3 });
  const p1 = [pilot({ range: 80, button: 'light' }), pilot({ range: 80, button: 'light' })];
  // Kestrel's heavy reaches 148, Anvil's 165: Anvil keeps just outside and wins the exchanges, both hurt.
  const p2 = [pilot({ range: 150, button: 'heavy' }), pilot({ range: 175, button: 'heavy' })];
  playUntil(match, p1, (m) => m.wins[0] === 1);
  playUntil(match, p2, (m) => m.phase === 'matchEnd' && m.phaseFrame >= framesAfterEnd);
  return match;
}

export const SCENES = {
  title(flow) {
    flow.show(SCREEN_TITLE);
  },
  select(flow) {
    flow.app.ui.picks = [0, 1];
    flow.app.ui.p1 = FIGHTERS[0].id;
    flow.app.ui.p2 = FIGHTERS[1].id;
    flow.app.ui.ready = [true, false];
    flow.show(SCREEN_SELECT);
  },
  /** Cover: mid-round, both hurt, the long heavy connecting from well outside the jab's reach. */
  heavy(flow) {
    const match = createMatch({ fighters: ids(), roundsToWin: 2, seed: 7 });
    const hurt = (m, p, share) => m.fighters[p].hp <= m.fighters[p].maxHp * share;
    playUntil(match, [pilot({ idle: true }), pilot({ range: 85, button: 'light' })], (m) => hurt(m, 0, 0.8));
    playUntil(match, [pilot({ range: 80, button: 'light' }), pilot({ idle: true })], (m) => hurt(m, 1, 0.7));
    // P1's jab swings short of P2, who answers with the heavy from outside its reach.
    const events = playUntil(match, [pilot({ range: 165, button: 'light' }), pilot({ range: 160, button: 'heavy' })],
      (m, ev) => ev.some((e) => e.type === 'hit' && e.attacker === 1 && e.move === 'heavy'));
    flow.adopt(SCREEN_MATCH, match, [...events, ...hold(match, 2)]);
  },
  /** The signature move: a guard pressed in the last frames before a heavy lands. */
  parry(flow) {
    const match = createMatch({ fighters: ids(), roundsToWin: 2, seed: 11 });
    playUntil(match, [pilot({ idle: true }), pilot({ range: 85, button: 'light' })], (m) => m.fighters[0].hp <= 82);
    const events = playUntil(match, [pilot({ range: 140, button: 'heavy' }), pilot({ idle: true, lateGuard: true })],
      (m, ev) => ev.some((e) => e.type === 'parry'));
    flow.adopt(SCREEN_MATCH, match, [...events, ...hold(match, 3)]);
  },
  /** Guard is beaten by the throw: P2 holds guard, P1 walks in and grabs. */
  throw(flow) {
    const match = createMatch({ fighters: ids(), roundsToWin: 2, seed: 13 });
    playUntil(match, [pilot({ idle: true }), pilot({ range: 85, button: 'light' })], (m) => m.fighters[0].hp <= 81);
    const events = playUntil(match, [pilot({ range: 60, button: 'throw' }), pilot({ guard: true })],
      (m, ev) => ev.some((e) => e.type === 'throw'));
    flow.adopt(SCREEN_MATCH, match, [...events, ...hold(match, 4)]);
  },
  /** Special move on screen, its meter earned by landing hits first. */
  special(flow) {
    const match = createMatch({ fighters: ids(), roundsToWin: 2, seed: 5 });
    const cost = FIGHTERS[0].moves.special.cost;
    playUntil(match, [pilot({ range: 80, button: 'light' }), pilot({ idle: true })], (m) => m.fighters[0].meter >= cost);
    const events = playUntil(match, [pilot({ range: 105, button: 'special' }), pilot({ idle: true })],
      (m, ev) => ev.some((e) => e.type === 'hit' && e.move === 'special'));
    flow.adopt(SCREEN_MATCH, match, [...events, ...hold(match, 2)]);
  },
  /** The deciding KO of round three: P1 takes round one, P2 takes the next two. */
  ko(flow) {
    flow.adopt(SCREEN_MATCH, playMatchToEnd(40), []);
  },
  /** The result screen with the winner. */
  result(flow) {
    flow.adopt(SCREEN_RESULT, playMatchToEnd(160), []);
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
