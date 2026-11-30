// Runs every screenshot scene in Node (no browser) and prints the frame each one stops on.
import { SCENES } from '../game/src/shots.js';

for (const [name, scene] of Object.entries(SCENES)) {
  const flow = { app: { ui: {} }, screen: null, show(s) { this.screen = s; }, adopt(s, match, events) { this.screen = s; this.match = match; this.events = events; } };
  scene(flow);
  const m = flow.match;
  if (!m) { console.log(name.padEnd(8), flow.screen); continue; }
  const f = m.fighters.map((x) => `${x.id}:hp${x.hp} ${x.state}${x.move ? '/' + x.move.id + ':' + x.move.phase : ''} x${Math.round(x.x)}`).join(' | ');
  console.log(name.padEnd(8), flow.screen, `r${m.round} ${m.phase} wins ${m.wins} hitstop ${m.hitstop} frame ${m.frame}`, f, (flow.events || []).map((e) => e.type + (e.move ? ':' + e.move : '')).join(','));
}
