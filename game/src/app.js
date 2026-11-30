// Screen flow of LAST FRAME: title -> (fighter select) -> match (rounds) -> result -> rematch or title,
// with a pause menu over the match. The match rules live in core/; the look lives in view/. This file
// decides which screen is up, turns menu keys and mouse clicks into choices, and forwards match
// events to the audio.

import { createMatch, stepMatch } from './core/match.js';
import { FIGHTERS } from './core/fighters.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_SELECT = 'select';
export const SCREEN_MATCH = 'match';
export const SCREEN_RESULT = 'result';

/** Frames the result screen waits before it takes a confirm, so a held attack key never skips it. */
const RESULT_INPUT_DELAY = 45;
/** Frames the match end holds (the KO and the winner banner) before the result screen. */
const MATCH_END_HOLD = 150;
const ROUNDS_TO_WIN = 2;

/** Menu options per screen, in the 1280x720 logical space: the rectangles the renderer draws and the mouse hits. */
const MENUS = {
  [SCREEN_TITLE]: [
    { id: 'quick', label: 'START FIGHT', rect: { x: 490, y: 296, w: 300, h: 54 } },
    { id: 'select', label: 'FIGHTER SELECT', rect: { x: 490, y: 366, w: 300, h: 54 } },
  ],
  [SCREEN_SELECT]: [
    { id: 'fight', label: 'FIGHT NOW', rect: { x: 388, y: 606, w: 240, h: 52 } },
    { id: 'back', label: 'BACK', rect: { x: 652, y: 606, w: 240, h: 52 } },
  ],
  [SCREEN_RESULT]: [
    { id: 'rematch', label: 'REMATCH [R]', rect: { x: 368, y: 504, w: 260, h: 54 } },
    { id: 'title', label: 'TITLE SCREEN', rect: { x: 652, y: 504, w: 260, h: 54 } },
  ],
  pause: [
    { id: 'resume', label: 'RESUME', rect: { x: 500, y: 276, w: 280, h: 48 } },
    { id: 'restart', label: 'RESTART MATCH', rect: { x: 500, y: 340, w: 280, h: 48 } },
    { id: 'title', label: 'TITLE SCREEN', rect: { x: 500, y: 404, w: 280, h: 48 } },
  ],
};

export function createApp({ audio, view = null, resetInput = () => {} }) {
  const fighterIds = FIGHTERS.map((f) => f.id);
  const app = {
    screen: SCREEN_TITLE,
    screenFrame: 0,
    paused: false,
    muted: false,
    match: null,
    events: [],
    ui: {
      options: MENUS[SCREEN_TITLE],
      cursor: 0,
      hover: -1,
      fighters: FIGHTERS,
      picks: [0, Math.min(1, fighterIds.length - 1)],
      p1: fighterIds[0],
      p2: fighterIds[Math.min(1, fighterIds.length - 1)],
      ready: [false, false],
      paused: false,
      muted: false,
    },
  };

  function menuName() {
    return app.screen === SCREEN_MATCH && app.paused ? 'pause' : app.screen;
  }

  function setMenu() {
    app.ui.options = MENUS[menuName()] ?? [];
    app.ui.cursor = 0;
    app.ui.hover = -1;
  }

  function show(screen) {
    app.screen = screen;
    app.screenFrame = 0;
    setMenu();
  }

  function setPaused(paused) {
    // Keys held across the pause menu never carry into the fight.
    resetInput();
    app.paused = paused;
    app.ui.paused = paused;
    setMenu();
  }

  function syncPicks() {
    app.ui.p1 = fighterIds[app.ui.picks[0]];
    app.ui.p2 = fighterIds[app.ui.picks[1]];
  }

  function startMatch() {
    syncPicks();
    app.match = createMatch({ fighters: [app.ui.p1, app.ui.p2], roundsToWin: ROUNDS_TO_WIN, seed: Date.now() % 100000 });
    app.events = [];
    view?.reset?.();
    resetInput();
    app.paused = false;
    app.ui.paused = false;
    show(SCREEN_MATCH);
    audio.play({ type: 'menuConfirm', player: null });
  }

  function openSelect() {
    app.ui.ready = [false, false];
    show(SCREEN_SELECT);
    audio.play({ type: 'menuConfirm', player: null });
  }

  /** Carry out a menu option by its id, from a click, Enter, or a player's light attack. */
  function choose(id) {
    if (id === 'quick' || id === 'fight' || id === 'restart') startMatch();
    else if (id === 'select') openSelect();
    else if (id === 'back' || id === 'title') {
      setPaused(false);
      show(SCREEN_TITLE);
    } else if (id === 'resume') setPaused(false);
    else if (id === 'rematch' && app.screenFrame >= RESULT_INPUT_DELAY) startMatch();
  }

  function chooseCursor() {
    const option = app.ui.options[app.ui.cursor];
    if (option) choose(option.id);
  }

  function moveCursor(delta) {
    const count = app.ui.options.length;
    if (count === 0) return;
    app.ui.cursor = (app.ui.cursor + delta + count) % count;
    audio.play({ type: 'menuMove', player: null });
  }

  /** Either player can drive a menu: up/down (or left/right) moves the cursor, light attack confirms. */
  function stepMenu(frame) {
    for (const { pressed } of frame) {
      if (pressed.up || pressed.left) moveCursor(-1);
      else if (pressed.down || pressed.right) moveCursor(1);
      else if (pressed.light) {
        chooseCursor();
        return;
      }
    }
  }

  /** Each player moves their own pick with left/right and locks it with light attack; both locked starts. */
  function stepSelect(frame) {
    for (let p = 0; p < 2; p += 1) {
      const pressed = frame[p].pressed;
      if (!app.ui.ready[p]) {
        if (pressed.left) app.ui.picks[p] = (app.ui.picks[p] + fighterIds.length - 1) % fighterIds.length;
        if (pressed.right) app.ui.picks[p] = (app.ui.picks[p] + 1) % fighterIds.length;
        if (pressed.light) {
          app.ui.ready[p] = true;
          audio.play({ type: 'menuConfirm', player: p });
        } else if (pressed.left || pressed.right) audio.play({ type: 'menuMove', player: p });
      } else if (pressed.heavy) app.ui.ready[p] = false;
    }
    syncPicks();
    if (app.ui.ready[0] && app.ui.ready[1] && app.screenFrame > 20) startMatch();
  }

  function stepMatchScreen(frame) {
    if (app.paused) {
      stepMenu(frame);
      return;
    }
    const events = stepMatch(app.match, frame);
    // Events pile up until the next draw takes them, so a fast display never sees one twice.
    app.events.push(...events);
    for (const event of events) audio.play(event);
    if (app.match.phase === 'matchEnd' && app.match.phaseFrame > MATCH_END_HOLD) show(SCREEN_RESULT);
  }

  /** One fixed 60 Hz step of the whole application. */
  function step(frame) {
    app.screenFrame += 1;
    if (app.screen === SCREEN_TITLE) stepMenu(frame);
    else if (app.screen === SCREEN_SELECT) stepSelect(frame);
    else if (app.screen === SCREEN_MATCH) stepMatchScreen(frame);
    else if (app.screen === SCREEN_RESULT && app.screenFrame >= RESULT_INPUT_DELAY) stepMenu(frame);
  }

  /** System keys that are not part of either player's controls. */
  function onSystemKey(code) {
    if (code === 'Enter' || code === 'Space') {
      if (app.screen === SCREEN_SELECT) startMatch();
      else if (app.screen !== SCREEN_MATCH || app.paused) chooseCursor();
    } else if (code === 'Escape' || code === 'KeyP') {
      if (app.screen === SCREEN_MATCH) setPaused(!app.paused);
      else if (app.screen === SCREEN_SELECT) show(SCREEN_TITLE);
    } else if (code === 'KeyM') {
      app.muted = !app.muted;
      app.ui.muted = app.muted;
      audio.setMuted(app.muted);
      view?.setMuted?.(app.muted);
    } else if (code === 'KeyR' && (app.screen === SCREEN_RESULT || app.paused)) startMatch();
  }

  function optionAt(x, y) {
    return app.ui.options.findIndex(({ rect: r }) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  }

  function onPointerMove(x, y) {
    app.ui.hover = optionAt(x, y);
    if (app.ui.hover >= 0) app.ui.cursor = app.ui.hover;
  }

  function onClick(x, y) {
    const index = optionAt(x, y);
    if (index >= 0) choose(app.ui.options[index].id);
  }

  /** Jump straight to a prepared state (used by the screenshot scenes). */
  function adopt(screen, match, events = []) {
    app.match = match;
    app.events = events;
    show(screen);
  }

  /** The events stepped since the last draw, handed over once. */
  function takeEvents() {
    const events = app.events;
    app.events = [];
    return events;
  }

  return { app, step, onSystemKey, onPointerMove, onClick, startMatch, adopt, show, takeEvents };
}
