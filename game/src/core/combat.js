import { react } from './fighter.js';

const PARRY_WINDOW = 6;
const PARRY_FREEZE = 18;
const PARRY_STUN = 36;
const THROWABLE_STATES = new Set(['idle', 'walk', 'block']);

function canThrow(attacker, target) {
  return attacker.onGround && target.onGround && THROWABLE_STATES.has(target.state) &&
    (target.x - attacker.x) * attacker.facing > 0;
}

function contact(attacker, target) {
  const attack = attacker.hitbox;
  if (!attack || attacker.move.connected) return null;
  const isThrow = attacker.move.id === 'throw';
  if (isThrow && !canThrow(attacker, target)) return null;

  const hurt = target.hurtbox;
  const left = Math.max(attack.x, hurt.x);
  const top = Math.max(attack.y, hurt.y);
  const right = Math.min(attack.x + attack.w, hurt.x + hurt.w);
  const bottom = Math.min(attack.y + attack.h, hurt.y + hurt.h);
  if (left >= right || top >= bottom) return null;

  const facingAttack = (attacker.x - target.x) * target.facing > 0;
  const guarding = target.onGround && facingAttack &&
    (target.state === 'block' || target.state === 'blockstun');
  let type = isThrow ? 'throw' : 'hit';
  if (!isThrow && guarding) {
    type = target.state === 'block' && target._guardAge < PARRY_WINDOW ? 'parry' : 'block';
  }
  return {
    attacker, target, move: attacker.move, direction: attacker.facing, type,
    x: (left + right) / 2, y: (top + bottom) / 2,
    counter: target.move?.phase === 'startup',
  };
}

function addMeter(fighter, amount) {
  fighter.meter = Math.min(fighter.maxMeter, fighter.meter + amount);
}

export function resolveCombat(match, events) {
  const [a, b] = match.fighters;
  // Capture both contacts before cancelling either move so a simultaneous trade stays symmetric.
  const contacts = [contact(a, b), contact(b, a)].filter(Boolean);
  for (const result of contacts) result.move.connected = true;

  for (const { attacker, target, move, direction, type, x, y, counter } of contacts) {
    const { def } = move;
    const previousHp = target.hp;
    if (type === 'parry') {
      addMeter(target, 26);
      react(attacker, 'hitstun', PARRY_STUN, -direction * 2.6);
      match.hitstop = Math.max(match.hitstop, PARRY_FREEZE);
    } else if (type === 'block') {
      addMeter(attacker, 5);
      addMeter(target, 9);
      target.hp = Math.max(0, target.hp - def.chip);
      react(target, 'blockstun', def.blockstun, direction * def.knockback * 0.48);
      match.hitstop = Math.max(match.hitstop, 4);
    } else {
      addMeter(attacker, 12 + Math.floor(def.damage / 3));
      addMeter(target, 8 + Math.floor(def.damage / 2));
      target.hp = Math.max(0, target.hp - def.damage);
      if (attacker.move === move && move.id === 'light') attacker.comboCount = move.chained ? 2 : 1;
      const stun = def.hitstun + (counter ? 3 : 0);
      const state = type === 'throw' || move.id === 'special' ? 'knockdown' : 'hitstun';
      react(target, state, stun, direction * def.knockback);
      match.hitstop = Math.max(match.hitstop, def.hitstop);
    }
    events.push({
      type, player: target.index, attacker: attacker.index, damage: previousHp - target.hp,
      x, y, move: move.id, counter: type === 'hit' && counter,
    });
  }
}
