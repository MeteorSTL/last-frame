// Drives a headless Chromium browser (Edge or Chrome) over the DevTools protocol, with Node's own
// WebSocket and nothing installed: open the game, press real keys, read console errors and network
// requests, and save screenshots. Used by tools/playtest.mjs and tools/capture.mjs.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BROWSER_PATHS = [
  process.env.BROWSER_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

/** Windows virtual key codes and DOM codes for the keys the game uses. */
const KEYS = {
  KeyA: ['a', 65], KeyD: ['d', 68], KeyW: ['w', 87], KeyS: ['s', 83], KeyF: ['f', 70], KeyG: ['g', 71], KeyH: ['h', 72],
  KeyK: ['k', 75], KeyL: ['l', 76], Semicolon: [';', 186], KeyM: ['m', 77], KeyP: ['p', 80], KeyR: ['r', 82], KeyQ: ['q', 81],
  ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39], ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40],
  Enter: ['Enter', 13], Space: [' ', 32], Escape: ['Escape', 27],
};

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function launchBrowser({ width = 1280, height = 720, port = 9333 } = {}) {
  const exe = BROWSER_PATHS.find((p) => existsSync(p));
  if (!exe) throw new Error('no Chrome or Edge found; set BROWSER_PATH');
  const profile = mkdtempSync(join(tmpdir(), 'lastframe-browser-'));
  const proc = spawn(exe, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`, '--hide-scrollbars', '--mute-audio', '--no-first-run',
    '--autoplay-policy=no-user-gesture-required', 'about:blank',
  ], { stdio: 'ignore' });
  let target = null;
  for (let i = 0; i < 50 && !target; i += 1) {
    await sleep(200);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      target = list.find((t) => t.type === 'page');
    } catch { /* not up yet */ }
  }
  if (!target) throw new Error('browser did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let nextId = 1;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error.message));
      else resolve(data.result);
    } else if (data.method) for (const fn of listeners) fn(data);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const consoleErrors = [];
  const requests = [];
  listeners.push((event) => {
    if (event.method === 'Runtime.exceptionThrown') consoleErrors.push(event.params.exceptionDetails.exception?.description ?? event.params.exceptionDetails.text);
    if (event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error') consoleErrors.push(event.params.args.map((a) => a.value ?? a.description).join(' '));
    if (event.method === 'Log.entryAdded' && event.params.entry.level === 'error') consoleErrors.push(`${event.params.entry.text} ${event.params.entry.url ?? ''}`);
    if (event.method === 'Network.requestWillBeSent') requests.push(event.params.request.url);
  });
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const page = {
    send,
    consoleErrors,
    requests,
    async open(url) {
      await send('Page.navigate', { url });
      await sleep(1200);
    },
    async evaluate(expression) {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'evaluate failed');
      return result.result.value;
    },
    async keyDown(code) {
      const [key, vk] = KEYS[code];
      await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk, text: key.length === 1 ? key : undefined });
    },
    async keyUp(code) {
      const [key, vk] = KEYS[code];
      await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk });
    },
    async tap(code, holdMs = 50) {
      await page.keyDown(code);
      await sleep(holdMs);
      await page.keyUp(code);
    },
    async click(x, y) {
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    },
    async screenshot(format = 'jpeg', quality = 88) {
      const { data } = await send('Page.captureScreenshot', { format, quality: format === 'jpeg' ? quality : undefined });
      return Buffer.from(data, 'base64');
    },
    async close() {
      try { await send('Browser.close'); } catch { /* already gone */ }
      ws.close();
      proc.kill();
    },
  };
  return page;
}
