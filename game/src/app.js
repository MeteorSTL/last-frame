// Screen flow of LAST FRAME: title -> fighter select -> match (rounds) -> result -> rematch or title.
// The match rules live in core/; the look lives in view/. This file only decides which screen is up,
// turns menu keys and mouse clicks into choices, and forwards match events to the audio.

import { createMatch, stepMatch } from './core/match.js';
import { FIGHTERS } from './core/fighters.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_SELECT = 'select';
export const SCREEN_MATCH = 'match';
export const SCREEN_RESULT = 'result';

/** Frames the result screen waits before it takes a confirm, so a held attack key never skips it. */
const RESULT_INPUT_DELAY = 45;
const ROUNDS_TO_WIN = 2;

/** Clickable areas in the 1280x720 logical screen, shared with the renderer so it draws them where they are hit. */
export const BUTTONS = {
  [SCREEN_TITLE]: [{ id: 'start', x: 490, y: 520, w: 300, h: 64, label: 'FIGHT' }],
  [SCREEN_SELECT]: [{ id: 'confirm', x: 490, y: 610, w: 300, h: 60, label: 'READY' }],
  [SCREEN_RESULT]: [
    { id: 'rematch', x: 360, y: 560, w: 260, h: 64, label: 'REMATCH' },
    { id: 'title', x: 660, y: 560, w: 260, h: 64, label: 'TITLE' },
  ],
};

export function createApp({ audio }) {
  const fighterIds = FIGHTERS.map((f) => f.id);
  const app = {
    screen: SCREEN_TITLE,
    screenFrame: 0,
    paused: false,
    muted: false,
    match: null,
    events: [],
    ui: {
      buttons: BUTTONS[SCREEN_TITLE],
      hover: null,
      fighters: FIGHTERS,
      picks: [0, Math.min(1, fighterIds.length - 1)],
      ready: [false, false],
      paused: false,
      muted: false,
    },
  };

  function show(screen) {
    app.screen = screen;
    app.screenFrame = 0;
    app.ui.buttons = BUTTONS[screen] ?? [];
    app.ui.hover = null;
  }

  function startMatch() {
    const ids = app.ui.picks.map((pick) => fighterIds[pick]);
    app.match = createMatch({ fighters: ids, roundsToWin: ROUNDS_TO_WIN, seed: Date.now() % 100000 });
    app.events = [];
    app.paused = false;
    app.ui.paused = false;
    show(SCREEN_MATCH);
  }

  function openSelect() {
    app.ui.ready = [false, false];
    show(SCREEN_SELECT);
  }

  /** A confirm from the keyboard (Enter/Space) or a click on a button id. */
  function choose(id) {
    if (app.screen === SCREEN_TITLE) openSelect();
    else if (app.screen === SCREEN_SELECT) startMatch();
    else if (app.screen === SCREEN_RESULT && app.screenFrame >= RESULT_INPUT_DELAY) {
      if (id === 'title') show(SCREEN_TITLE);
      else startMatch();
    }
  }

  /** Each player moves their own cursor with left/right and locks it with light attack; both locked starts. */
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
    if (app.ui.ready[0] && app.ui.ready[1] && app.screenFrame > 20) startMatch();
  }

  function stepMatchScreen(frame) {
    if (app.paused) return;
    const events = stepMatch(app.match, frame);
    // Events pile up until the next draw takes them, so a fast display never sees one twice.
    app.events.push(...events);
    for (const event of events) audio.play(event);
    if (app.match.phase === 'matchEnd' && app.match.phaseFrame > 150) show(SCREEN_RESULT);
  }

  /** One fixed 60 Hz step of the whole application. */
  function step(frame) {
    app.screenFrame += 1;
    if (app.screen === SCREEN_TITLE) {
      if (frame[0].pressed.light || frame[1].pressed.light) choose('start');
    } else if (app.screen === SCREEN_SELECT) stepSelect(frame);
    else if (app.screen === SCREEN_MATCH) stepMatchScreen(frame);
    else if (app.screen === SCREEN_RESULT) {
      if (frame[0].pressed.light || frame[1].pressed.light) choose('rematch');
    }
  }

  /** System keys that are not part of either player's controls. */
  function onSystemKey(code) {
    if (code === 'Enter' || code === 'Space') choose(app.screen === SCREEN_RESULT ? 'rematch' : 'start');
    else if (code === 'Escape' || code === 'KeyP') {
      if (app.screen === SCREEN_MATCH) {
        app.paused = !app.paused;
        app.ui.paused = app.paused;
      } else if (app.screen === SCREEN_SELECT) show(SCREEN_TITLE);
    } else if (code === 'KeyM') {
      app.muted = !app.muted;
      app.ui.muted = app.muted;
      audio.setMuted(app.muted);
    } else if (code === 'KeyR' && (app.screen === SCREEN_RESULT || app.paused)) startMatch();
    else if (code === 'KeyQ' && app.paused) show(SCREEN_TITLE);
  }

  function buttonAt(x, y) {
    return app.ui.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) ?? null;
  }

  function onPointerMove(x, y) {
    app.ui.hover = buttonAt(x, y)?.id ?? null;
  }

  function onClick(x, y) {
    const button = buttonAt(x, y);
    if (button) choose(button.id);
    else if (app.screen === SCREEN_TITLE) choose('start');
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
