// LAST FRAME entry point: wires the keyboard, the screen flow, the renderer and the audio together
// and runs everything at a fixed 60 steps per second, drawing once per display frame.

import { createInput } from './core/input.js';
import { createRenderer } from './view/renderer.js';
import { createAudio } from './audio/audio.js';
import { createApp, SCREEN_MATCH, SCREEN_RESULT, SCREEN_SELECT, SCREEN_TITLE } from './app.js';
import { runShotScene } from './shots.js';

const STEP_SECONDS = 1 / 60;
const MAX_STEPS_PER_FRAME = 4;
/** Keys the browser must not act on while playing (scrolling, quick find). */
const BLOCKED_DEFAULTS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Quote', 'Semicolon', 'Tab']);

const canvas = document.getElementById('stage');
const statusLine = document.getElementById('status');
const view = createRenderer(canvas);
const audio = createAudio();
const input = createInput(window);
const flow = createApp({ audio, view, resetInput: () => input.reset() });

/** Draw whichever screen is up. */
function drawScreen(t) {
  const { app } = flow;
  if (app.screen === SCREEN_TITLE) view.drawTitle(app.ui, t);
  else if (app.screen === SCREEN_SELECT) view.drawSelect(app.ui, t);
  else if (app.screen === SCREEN_MATCH) {
    view.drawMatch(app.match, flow.takeEvents(), t, app.ui);
    if (app.paused) view.drawPause(app.ui, t);
  }
  else if (app.screen === SCREEN_RESULT) view.drawResult(app.match, app.ui, t);
}

/** A short line for screen readers whenever the screen or the round changes. */
let lastAnnounced = '';
function announce() {
  const { app } = flow;
  let text = app.screen;
  if (app.match && app.screen === SCREEN_MATCH) text = `round ${app.match.round} ${app.match.phase}`;
  if (app.screen === SCREEN_RESULT && app.match) {
    text = app.match.matchWinner === null ? 'the match is a draw' : `player ${app.match.matchWinner + 1} wins the match`;
  }
  if (text !== lastAnnounced) {
    lastAnnounced = text;
    statusLine.textContent = text;
  }
}

function startLoop() {
  let last = performance.now();
  let carry = 0;
  function frame(now) {
    carry = Math.min(carry + (now - last) / 1000, STEP_SECONDS * MAX_STEPS_PER_FRAME);
    last = now;
    while (carry >= STEP_SECONDS) {
      flow.step(input.sample());
      carry -= STEP_SECONDS;
    }
    drawScreen(now / 1000);
    announce();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function listen() {
  window.addEventListener('keydown', (event) => {
    if (BLOCKED_DEFAULTS.has(event.code)) event.preventDefault();
    audio.unlock();
    if (!event.repeat) flow.onSystemKey(event.code);
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = view.clientToLogical(event.clientX, event.clientY);
    flow.onPointerMove(point.x, point.y);
    canvas.style.cursor = flow.app.ui.hover >= 0 ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerdown', (event) => {
    audio.unlock();
    canvas.focus();
    const point = view.clientToLogical(event.clientX, event.clientY);
    flow.onClick(point.x, point.y);
  });
  // A lost focus drops every held key so no fighter keeps walking; the match pauses itself.
  window.addEventListener('blur', () => {
    input.reset();
    if (flow.app.screen === SCREEN_MATCH && !flow.app.paused) flow.onSystemKey('Escape');
  });
}

// Read-only handle for play-test tools: the screen, the match state and its events.
window.lastFrame = flow.app;

const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  // Screenshot scenes: play the real rules forward with scripted inputs, then hold the frame.
  runShotScene(shot, flow, view);
} else {
  listen();
  canvas.focus();
  startLoop();
}

