export const GROUND_Y = 620;
export const STAGE_LEFT = 60;
export const STAGE_RIGHT = 1220;

const GRAVITY = 0.88;
const ATTACK_BUFFER_FRAMES = 6;
const JUMP_BUFFER_FRAMES = 8;
const THROW_CHORD_FRAMES = 2;
const PUSHBOX_HEIGHT = 90;
const AIR_LANDING_LAG = 6;
const ACTION_PRIORITY = ['special', 'heavy', 'light', 'up'];

const clampX = (x) => Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, x));

export function createFighter(def, index) {
  const fighter = {
    id: def.id, name: def.name, index, x: index === 0 ? 420 : 860, y: GROUND_Y,
    vx: 0, vy: 0, facing: index === 0 ? 1 : -1, onGround: true,
    hp: def.maxHp, maxHp: def.maxHp, meter: 0, maxMeter: def.maxMeter,
    state: 'idle', stateFrame: 0, move: null, hurtbox: null, hitbox: null, comboCount: 0,
    _def: def, _stun: 0, _guardAge: Infinity, _guardQueued: false,
    _airAttackUsed: false, _landingLag: 0,
    _action: null, _actionTime: 0, _actionReadyFrame: 0, _throwChordUntil: -1, _keyboardReset: 0,
  };
  syncBoxes(fighter);
  return fighter;
}

export function setState(fighter, state) {
  if (fighter.state === state) return;
  fighter.state = state;
  fighter.stateFrame = 0;
}

function readAction(fighter, input, frame) {
  const pressed = input?.pressed;
  if (!pressed) return null;
  const chord = input.keyboardReset !== undefined && frame <= fighter._throwChordUntil &&
    ((fighter._action === 'light' && pressed.heavy) || (fighter._action === 'heavy' && pressed.light));
  if (pressed.throw || (pressed.light && pressed.heavy) || chord) return 'throw';
  return ACTION_PRIORITY.find((key) => pressed[key]);
}

export function captureInput(fighter, input, frame) {
  const keyboardReset = input?.keyboardReset;
  if (keyboardReset !== undefined && keyboardReset !== fighter._keyboardReset) {
    fighter._keyboardReset = keyboardReset;
    fighter._guardAge = Infinity;
    fighter._guardQueued = false;
    clearAction(fighter);
  }
  const action = readAction(fighter, input, frame);
  // Meter earned later in this step must not activate an earlier special press.
  const hasMeter = action !== 'special' || fighter.meter >= fighter._def.moves.special.cost;
  if (action && hasMeter) {
    const chordKey = keyboardReset !== undefined && (action === 'light' || action === 'heavy');
    const actionLocked = fighter.move || fighter._stun > 0 || !fighter.onGround;
    fighter._action = action;
    fighter._actionTime = action === 'up' ? JUMP_BUFFER_FRAMES : ATTACK_BUFFER_FRAMES + 1;
    fighter._throwChordUntil = chordKey ? frame + THROW_CHORD_FRAMES : -1;
    // An attack held by recovery, stun, or a landing is ready on the first free step.
    fighter._actionReadyFrame = chordKey && !actionLocked ? fighter._throwChordUntil : frame;
  }
  if (input?.held?.down) fighter._guardQueued ||= Boolean(input.pressed?.down);
  else fighter._guardQueued = false;
}

function clearAction(fighter) {
  fighter._action = null;
  fighter._actionTime = 0;
  fighter._throwChordUntil = -1;
}

function startMove(fighter, def, events, chained = false) {
  fighter.meter -= def.cost;
  if (fighter.onGround) fighter.vx = 0;
  fighter.state = 'attack';
  fighter.stateFrame = 0;
  fighter.move = { id: def.id, frame: 1, phase: 'startup', def, connected: false, chained };
  if (!chained) fighter.comboCount = 0;
  clearAction(fighter);
  events.push({ type: 'move', player: fighter.index, move: def.id });
}

function advanceMove(fighter, action, events) {
  const move = fighter.move;
  const { startup, active, recovery } = move.def;
  const recoveryStart = startup + active + 1;
  move.frame++;
  if (move.frame === recoveryStart && !move.connected) {
    events.push({ type: 'whiff', player: fighter.index, move: move.id });
  }

  if (move.id === 'light' && !move.chained && fighter.comboCount === 1 &&
      move.frame >= recoveryStart + 2 && action === 'light') {
    startMove(fighter, move.def, events, true);
    return true;
  }
  if (move.frame > startup + active + recovery) {
    fighter.move = null;
    fighter.comboCount = 0;
    return false;
  }
  if (move.frame >= recoveryStart) move.phase = 'recovery';
  else if (move.frame > startup) move.phase = 'active';

  if (fighter.onGround) {
    const lunging = move.def.lunge > 0 && move.frame >= startup - 2 && move.phase !== 'recovery';
    fighter.vx = lunging ? fighter.facing * move.def.lunge : 0;
  }
  return true;
}

export function react(fighter, state, frames, velocity) {
  fighter.move = null;
  fighter.hitbox = null;
  fighter.comboCount = 0;
  fighter.state = state;
  fighter.stateFrame = 0;
  fighter._stun = frames;
  fighter._landingLag = 0;
  fighter.vx = velocity;
}

export function stepFighter(fighter, input, frame, events) {
  const held = input?.held ?? {};
  const action = frame >= fighter._actionReadyFrame ? fighter._action : null;
  fighter.stateFrame++;
  fighter._guardAge = held.down ? (fighter._guardQueued ? 0 : fighter._guardAge + 1) : Infinity;
  fighter._guardQueued = false;
  updateAction(fighter, held, action, events);
  integratePosition(fighter, events);
  if (fighter._actionTime > 0 && --fighter._actionTime === 0) clearAction(fighter);
}

function updateAction(fighter, held, action, events) {
  if (fighter._stun > 0) {
    fighter._stun--;
    fighter.vx *= 0.86;
    if (fighter._stun > 0) return;
  }
  if (fighter._landingLag > 0) {
    fighter._landingLag--;
    return;
  }

  const direction = Number(Boolean(held.right)) - Number(Boolean(held.left));
  if (!fighter.onGround) fighter.vx = direction * fighter._def.speed * 0.83 + fighter.vx * 0.15;
  if (fighter.move && advanceMove(fighter, action, events)) return;

  if (!fighter.onGround) {
    updateAirAction(fighter, action, events);
    return;
  }
  if (held.down) {
    setState(fighter, 'block');
    fighter.vx = 0;
    return;
  }
  if (action === 'up') {
    clearAction(fighter);
    setState(fighter, 'jump');
    fighter.onGround = false;
    fighter._airAttackUsed = false;
    fighter.vx = direction * fighter._def.speed;
    fighter.vy = -fighter._def.jumpSpeed;
    events.push({ type: 'jump', player: fighter.index });
    return;
  }

  const def = fighter._def.moves[action];
  if (def) {
    if (fighter.meter >= def.cost) {
      startMove(fighter, def, events);
      return;
    }
    clearAction(fighter);
  }
  fighter.vx = direction * fighter._def.speed;
  setState(fighter, direction ? 'walk' : 'idle');
}

function updateAirAction(fighter, action, events) {
  if ((action === 'light' || action === 'heavy') && !fighter._airAttackUsed) {
    const air = fighter._def.moves.air;
    const steps = air.startup + 1;
    // Keep the grounded buffer when the move would land before it can hit.
    const yAtContact = fighter.y + fighter.vy * steps + GRAVITY * steps * (steps - 1) / 2;
    if (yAtContact < GROUND_Y) {
      fighter._airAttackUsed = true;
      startMove(fighter, air, events);
      return;
    }
  }
  setState(fighter, 'jump');
}

function integratePosition(fighter, events) {
  fighter.x = clampX(fighter.x + fighter.vx);
  if (fighter.onGround) return;

  fighter.y += fighter.vy;
  fighter.vy += GRAVITY;
  if (fighter.y < GROUND_Y) return;

  fighter.y = GROUND_Y;
  fighter.vy = 0;
  fighter.onGround = true;
  const move = fighter.move;
  if (move?.id === 'air') {
    if (!move.connected && move.phase !== 'recovery') {
      events.push({ type: 'whiff', player: fighter.index, move: move.id });
    }
    fighter.move = null;
    fighter.vx = 0;
    fighter._landingLag = AIR_LANDING_LAG;
    setState(fighter, 'idle');
  }
  if (fighter.state === 'jump') setState(fighter, 'idle');
  events.push({ type: 'land', player: fighter.index });
}

export function stepFinishedFighter(fighter, events) {
  fighter.stateFrame++;
  if (!fighter.onGround) integratePosition(fighter, events);
}

export function separateFighters(fighters, previousLeft) {
  const [a, b] = fighters;
  if (Math.abs(a.y - b.y) >= PUSHBOX_HEIGHT) return;

  // Respect the order at the beginning of the step, even if a lunge crossed the midpoint.
  const [left, right] = previousLeft === 0 ? [a, b] : [b, a];
  const gap = a._def.pushHalfWidth + b._def.pushHalfWidth;
  const overlap = gap - (right.x - left.x);
  if (overlap <= 0) return;

  left.x = clampX(left.x - overlap / 2);
  right.x = clampX(right.x + overlap / 2);
  if (left.x === STAGE_LEFT) right.x = Math.max(right.x, left.x + gap);
  if (right.x === STAGE_RIGHT) left.x = Math.min(left.x, right.x - gap);
}

export function syncBoxes(fighter, opponent) {
  const { width, height } = fighter._def;
  const { x, y, move } = fighter;
  if (opponent && !move && fighter._stun === 0 && x !== opponent.x) {
    fighter.facing = x < opponent.x ? 1 : -1;
  }
  fighter.hurtbox = { x: x - width / 2, y: y - height, w: width, h: height };
  fighter.hitbox = null;
  if (move?.phase !== 'active') return;
  const { reach, top, height: hitHeight } = move.def;
  fighter.hitbox = { x: fighter.facing === 1 ? x : x - reach, y: y - top, w: reach, h: hitHeight };
}
