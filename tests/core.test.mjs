import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createApp } from '../game/src/app.js';
import { createInput } from '../game/src/core/input.js';
import { FIGHTERS } from '../game/src/core/fighters.js';
import { GROUND_Y, STAGE_LEFT, STAGE_RIGHT, react } from '../game/src/core/fighter.js';
import { createMatch, stepMatch } from '../game/src/core/match.js';

function player({ held = [], pressed = [] } = {}) {
  return {
    held: Object.fromEntries(held.map((action) => [action, true])),
    pressed: Object.fromEntries(pressed.map((action) => [action, true])),
  };
}

function frame(a, b) {
  return [player(a), player(b)];
}

function advance(match, steps, input) {
  const events = [];
  for (let step = 0; step < steps; step++) events.push(...stepMatch(match, input));
  return events;
}

function until(match, predicate, input, limit = 250) {
  const events = [];
  for (let step = 0; step < limit; step++) {
    if (predicate(match)) return events;
    events.push(...stepMatch(match, input));
  }
  assert.ok(predicate(match), `Condition not reached within ${limit} steps`);
  return events;
}

function startFight(options) {
  const match = createMatch(options);
  const events = until(match, (state) => state.phase === 'fight');
  assert.deepEqual(events.map(({ type }) => type), ['roundIntro', 'fight']);
  return match;
}

function setGap(match, gap) {
  match.fighters[0].x = 500;
  match.fighters[1].x = 500 + gap;
}

const MATCHUPS = [
  { fighters: ['kestrel', 'kestrel'], gap: 92 },
  { fighters: ['kestrel', 'anvil'], gap: 100 },
  { fighters: ['anvil', 'anvil'], gap: 108 },
];

function inputFor(index, actions) {
  return index === 0 ? frame(actions) : frame(undefined, actions);
}

function attack(match, index, action) {
  return stepMatch(match, inputFor(index, { pressed: [action] }));
}

function keyboard() {
  const target = new EventTarget();
  target.document = new EventTarget();
  const input = createInput(target);

  function key(type, code, repeat = false) {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { code, repeat });
    target.dispatchEvent(event);
    assert.equal(event.defaultPrevented, true);
  }

  return { target, input, key };
}

test('keyboard independently samples both players, rejects repeats, and handles aliases', () => {
  const { target, input, key } = keyboard();

  key('keydown', 'KeyD');
  key('keydown', 'ArrowLeft');
  key('keydown', 'KeyF');
  key('keydown', 'Numpad1');
  let [a, b] = input.sample();
  assert.equal(a.held.right && b.held.left && a.pressed.light && b.pressed.light, true);
  assert.equal(a.held.left || b.held.right, false);

  key('keydown', 'KeyF', true);
  key('keydown', 'KeyK');
  key('keyup', 'Numpad1');
  [a, b] = input.sample();
  assert.equal(a.pressed.light || b.pressed.light, false);
  assert.equal(a.held.light && b.held.light, true);

  target.dispatchEvent(new Event('blur'));
  assert.ok(input.sample().every(({ held }) => Object.values(held).every((value) => !value)));
  key('keydown', 'KeyF', true);
  assert.equal(input.sample()[0].held.light, false);

  key('keydown', 'ArrowDown');
  target.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(input.sample()[1].pressed.down, false);

  input.dispose();
  const lateKey = new Event('keydown', { cancelable: true });
  lateKey.code = 'KeyD';
  target.dispatchEvent(lateKey);
  assert.equal(lateKey.defaultPrevented || input.sample()[0].held.right, false);
});

test('both players can hit and an active move deals damage only once', () => {
  for (const index of [0, 1]) {
    const match = startFight();
    setGap(match, 80);
    const [move] = attack(match, index, 'light');
    assert.deepEqual(move, { type: 'move', player: index, move: 'light' });
    const strikes = advance(match, 90).filter(({ type }) => type === 'hit');
    assert.equal(strikes.length, 1);
    assert.equal(strikes[0].attacker, index);
    assert.equal(strikes[0].player, 1 - index);
    const { damage } = FIGHTERS[index].moves.light;
    assert.equal(match.fighters[1 - index].hp, 100 - damage);
    assert.equal(match.fighters[index].hp, 100);
  }
});

test('light whiffs at a range the heavy attack can reach', () => {
  const match = startFight();
  setGap(match, 152);
  attack(match, 0, 'light');
  const lightEvents = advance(match, 60);
  assert.deepEqual(lightEvents.map(({ type }) => type), ['whiff']);
  assert.equal(match.fighters[1].hp, 100);
  attack(match, 0, 'heavy');
  const heavyEvents = advance(match, 70);
  assert.deepEqual(heavyEvents.map(({ type }) => type), ['hit']);
  assert.equal(match.fighters[1].hp, 78);
});

test('Kestrel can confirm a second light during the first light recovery', () => {
  const match = startFight();
  setGap(match, 70);
  attack(match, 0, 'light');
  until(match, ({ hitstop }) => hitstop > 0);
  assert.equal(match.fighters[0].comboCount, 1);
  attack(match, 0, 'light');
  const events = until(match, (state) => state.fighters[0].comboCount === 2);
  assert.deepEqual(events.map(({ type }) => type), ['move', 'hit']);
  assert.equal(match.fighters[1].hp, 82);
  attack(match, 0, 'light');
  assert.equal(advance(match, 40).some(({ type }) => type === 'move'), false);
});

test('a fresh guard parries ages zero through five and an older guard takes chip', () => {
  for (const [age, expected] of [[0, 'parry'], [5, 'parry'], [6, 'block']]) {
    const match = startFight();
    setGap(match, 95);
    const { startup } = FIGHTERS[0].moves.heavy;
    attack(match, 0, 'heavy');
    advance(match, startup - age - 1);
    const guard = frame(undefined, { held: ['down'], pressed: ['down'] });
    const held = frame(undefined, { held: ['down'] });
    const events = [...stepMatch(match, guard), ...advance(match, age, held)];
    const contact = events.find(({ type }) => type === 'parry' || type === 'block');
    assert.equal(contact.type, expected);
    assert.equal(contact.attacker, 0);
    assert.equal(contact.player, 1);
    assert.equal(match.fighters[1].hp, expected === 'parry' ? 100 : 97);
    if (expected === 'parry') {
      assert.equal(match.fighters[0].state, 'hitstun');
      assert.equal(match.hitstop, 18);
      const { timer, phaseFrame } = match;
      assert.deepEqual(advance(match, 18, held), []);
      assert.equal(match.timer, timer);
      assert.equal(match.phaseFrame, phaseFrame);
    }
  }
});

test('both heavies leave enough recovery for an in-range light punish after blockstun', () => {
  for (const attacker of [0, 1]) {
    const defender = 1 - attacker;
    const match = startFight();
    setGap(match, 90);
    const [source, guarder] = [match.fighters[attacker], match.fighters[defender]];
    const heavy = FIGHTERS[attacker].moves.heavy;
    const light = FIGHTERS[defender].moves.light;
    const heldGuard = inputFor(defender, { held: ['down'] });
    stepMatch(match, inputFor(defender, { held: ['down'], pressed: ['down'] }));
    advance(match, 8, heldGuard);

    const swing = inputFor(defender, { held: ['down'] });
    swing[attacker] = player({ pressed: ['heavy'] });
    stepMatch(match, swing);
    const [block] = advance(match, heavy.startup, heldGuard);
    assert.equal(block.type, 'block');
    assert.equal(guarder.state, 'blockstun');
    assert.equal(guarder.hp, guarder.maxHp - heavy.chip);

    advance(match, match.hitstop + heavy.blockstun - 1, heldGuard);
    assert.equal(guarder.state, 'blockstun');
    const [counterattack] = attack(match, defender, 'light');
    assert.deepEqual(counterattack, { type: 'move', player: defender, move: 'light' });
    advance(match, light.startup - 1);
    assert.equal(source.move?.phase, 'recovery');
    const [hit] = stepMatch(match);
    assert.equal(hit.type, 'hit');
    assert.equal(hit.attacker, defender);
    assert.equal(hit.move, 'light');
    assert.equal(source.hp, source.maxHp - light.damage);
    assert.equal(source.state, 'hitstun');
    assert.equal(source.move, null);
  }
});

test('holding one guard press through successive attacks never renews the parry', () => {
  const match = startFight();
  setGap(match, 74);
  const [attacker, defender] = match.fighters;
  const heldGuard = inputFor(1, { held: ['down'] });
  stepMatch(match, inputFor(1, { held: ['down'], pressed: ['down'] }));
  advance(match, 30, heldGuard);

  for (let count = 1; count <= 2; count++) {
    stepMatch(match, frame({ pressed: ['heavy'] }, { held: ['down'] }));
    const contacts = until(match, () => !attacker.move, heldGuard);
    assert.deepEqual(contacts.map(({ type }) => type), ['block']);
    assert.equal(defender.hp, defender.maxHp - count * FIGHTERS[0].moves.heavy.chip);
    assert.equal(defender.state, 'block');
  }
});

test('both fighters can punish a parried heavy before the attacker can guard', () => {
  for (const attacker of [0, 1]) {
    const defender = 1 - attacker;
    const match = startFight();
    setGap(match, 90);
    const [source, guarder] = [match.fighters[attacker], match.fighters[defender]];
    attack(match, attacker, 'heavy');
    advance(match, FIGHTERS[attacker].moves.heavy.startup - 1);
    const [parry] = stepMatch(match, inputFor(defender, { held: ['down'], pressed: ['down'] }));
    assert.equal(parry.type, 'parry');
    assert.equal(guarder.hp, guarder.maxHp);
    assert.equal(source.state, 'hitstun');

    const guardAttempt = inputFor(attacker, { held: ['down'], pressed: ['down'] });
    guardAttempt[defender] = player({ pressed: ['heavy'] });
    assert.deepEqual(stepMatch(match, guardAttempt), []);
    const heldGuard = inputFor(attacker, { held: ['down'] });
    advance(match, match.hitstop, heldGuard);
    const [counterattack] = stepMatch(match, heldGuard);
    assert.deepEqual(counterattack, { type: 'move', player: defender, move: 'heavy' });

    const heavy = FIGHTERS[defender].moves.heavy;
    advance(match, heavy.startup - 1, heldGuard);
    assert.equal(source.state, 'hitstun');
    const [hit] = stepMatch(match, heldGuard);
    assert.equal(hit.type, 'hit');
    assert.equal(hit.attacker, defender);
    assert.equal(source.hp, source.maxHp - heavy.damage);
  }
});

test('neither fighter starts or spends meter on a special below its cost', () => {
  for (const index of [0, 1]) {
    const match = startFight();
    const fighter = match.fighters[index];
    const meter = FIGHTERS[index].moves.special.cost - 1;
    fighter.meter = meter;
    assert.deepEqual(attack(match, index, 'special'), []);
    assert.deepEqual(advance(match, 50, inputFor(index, { held: ['special'] })), []);
    assert.equal(fighter.move, null);
    assert.equal(fighter.state, 'idle');
    assert.equal(fighter.meter, meter);
    assert.ok(match.fighters.every(({ hp, maxHp }) => hp === maxHp));
  }
});

test('a special pressed before earning enough meter is discarded during parry', () => {
  const match = startFight();
  setGap(match, 90);
  const [attacker, defender] = match.fighters;
  const special = FIGHTERS[1].moves.special;
  defender.meter = special.cost - 1;
  attack(match, 0, 'heavy');
  advance(match, FIGHTERS[0].moves.heavy.startup - 1);

  const [parry] = stepMatch(match, inputFor(1, { held: ['down'], pressed: ['down', 'special'] }));
  assert.equal(parry.type, 'parry');
  const earnedMeter = defender.meter;
  assert.ok(earnedMeter >= special.cost);

  assert.deepEqual(advance(match, match.hitstop + 1), []);
  assert.equal(defender.move, null);
  assert.equal(defender.meter, earnedMeter);

  const [move] = attack(match, 1, 'special');
  assert.deepEqual(move, { type: 'move', player: 1, move: 'special' });
  assert.equal(defender.meter, earnedMeter - special.cost);
  assert.equal(attacker.state, 'hitstun');
});

test('at 220 pixels Kestrel lunges to hit and Anvil hits without moving', () => {
  for (const index of [0, 1]) {
    const match = startFight();
    setGap(match, 220);
    const [attacker, defender] = [match.fighters[index], match.fighters[1 - index]];
    const special = FIGHTERS[index].moves.special;
    const startX = attacker.x;
    attacker.meter = special.cost;
    const [move] = attack(match, index, 'special');
    assert.deepEqual(move, { type: 'move', player: index, move: 'special' });
    assert.equal(attacker.meter, 0);

    const [hit] = until(match, () => match.hitstop > 0);
    assert.equal(hit.type, 'hit');
    assert.equal(hit.attacker, index);
    assert.equal(hit.move, 'special');
    assert.equal(defender.hp, defender.maxHp - special.damage);
    assert.equal(defender.state, 'knockdown');
    if (index === 0) {
      const staticReach = special.reach + defender.hurtbox.w / 2;
      assert.ok(staticReach < 220);
      assert.ok(attacker.x - startX > 220 - staticReach);
    } else assert.equal(attacker.x, startX);
  }
});

test('throw chords resolve both key orders and the numpad pair within two keyboard steps', () => {
  const bindings = [
    { fighter: 0, keys: ['KeyF', 'KeyG'] },
    { fighter: 1, keys: ['KeyL', 'KeyK'] },
    { fighter: 1, keys: ['Numpad1', 'Numpad2'] },
  ];
  for (const { fighter, keys: [first, second] } of bindings) {
    for (const delay of [0, 1, 2]) {
      const match = startFight();
      const { key, input } = keyboard();
      key('keydown', first);
      for (let step = 0; step < delay; step++) assert.deepEqual(stepMatch(match, input.sample()), []);
      key('keydown', second);
      assert.deepEqual(stepMatch(match, input.sample()), [{ type: 'move', player: fighter, move: 'throw' }]);
      assert.equal(match.fighters[fighter].move.frame, 1);
      input.dispose();
    }
  }
});

test('a light held longer than two steps stays a light when heavy is pressed', () => {
  const match = startFight();
  const { key, input } = keyboard();
  key('keydown', 'KeyF');
  assert.deepEqual(stepMatch(match, input.sample()), []);
  assert.deepEqual(stepMatch(match, input.sample()), []);
  assert.deepEqual(stepMatch(match, input.sample()), [{ type: 'move', player: 0, move: 'light' }]);
  key('keydown', 'KeyG');
  assert.deepEqual(stepMatch(match, input.sample()), []);
  assert.equal(match.fighters[0].move.id, 'light');
  input.dispose();
});

test('focus loss clears the half of a throw chord already sampled by combat', () => {
  const match = startFight();
  const { target, key, input } = keyboard();
  key('keydown', 'KeyF');
  assert.deepEqual(stepMatch(match, input.sample()), []);
  target.dispatchEvent(new Event('blur'));
  key('keydown', 'KeyG');
  assert.deepEqual(stepMatch(match, input.sample()), []);
  assert.deepEqual(stepMatch(match, input.sample()), []);
  assert.deepEqual(stepMatch(match, input.sample()), [{ type: 'move', player: 0, move: 'heavy' }]);
  input.dispose();
});

test('buffered attack starts on the first free frame after recovery, with a six-step cutoff', () => {
  for (const lead of [0, 1, 6, 7]) {
    const match = startFight();
    const { key, input } = keyboard();
    const heavy = FIGHTERS[0].moves.heavy;
    const lastRecoveryFrame = heavy.startup + heavy.active + heavy.recovery;
    attack(match, 0, 'heavy');
    advance(match, lastRecoveryFrame - lead - 1);

    key('keydown', 'KeyF');
    for (let step = 0; step < lead; step++) assert.deepEqual(stepMatch(match, input.sample()), []);
    const ready = stepMatch(match, input.sample());
    if (lead <= 6) assert.deepEqual(ready, [{ type: 'move', player: 0, move: 'light' }]);
    else {
      assert.deepEqual(ready, []);
      assert.equal(match.fighters[0].move, null);
    }
    input.dispose();
  }
});

test('buffered attack starts on the first free frame after blockstun and hitstun', () => {
  for (const kind of ['block', 'hit']) {
    for (const lead of [1, 6]) {
      const match = startFight();
      setGap(match, 80);
      const { key, input } = keyboard();
      const { startup, blockstun, hitstun } = FIGHTERS[0].moves.heavy;
      const defense = kind === 'block' ? { held: ['down'] } : {};
      stepMatch(match, frame({ pressed: ['heavy'] }, defense));
      const [contact] = advance(match, startup, frame(undefined, defense));
      assert.equal(contact.type, kind);
      const stun = kind === 'block' ? blockstun : hitstun;
      advance(match, match.hitstop + stun - lead - 1, frame(undefined, defense));

      key('keydown', 'KeyK');
      for (let step = 0; step < lead; step++) assert.deepEqual(stepMatch(match, input.sample()), []);
      assert.deepEqual(stepMatch(match, input.sample()), [{ type: 'move', player: 1, move: 'light' }]);
      input.dispose();
    }
  }
});

test('a light pressed in the last six airborne steps begins on the first grounded step', () => {
  const probe = startFight();
  attack(probe, 0, 'up');
  const jumpFrame = probe.frame;
  until(probe, (match) => match.fighters[0].onGround);
  const remainingAirFrames = probe.frame - jumpFrame;

  for (const lead of [1, 6]) {
    const match = startFight();
    const { key, input } = keyboard();
    attack(match, 0, 'up');
    advance(match, remainingAirFrames - lead);
    key('keydown', 'KeyF');
    const airborne = [];
    for (let step = 0; step < lead; step++) airborne.push(...stepMatch(match, input.sample()));
    assert.deepEqual(airborne, [{ type: 'land', player: 0 }]);
    assert.deepEqual(stepMatch(match, input.sample()), [{ type: 'move', player: 0, move: 'light' }]);
    input.dispose();
  }
});

test('Kestrel and Anvil can jump in and hit on the sixth air-attack frame', () => {
  for (const index of [0, 1]) {
    const match = startFight();
    setGap(match, 165);
    const attacker = match.fighters[index];
    const defender = match.fighters[1 - index];
    const toward = index === 0 ? 'right' : 'left';
    const drift = inputFor(index, { held: [toward] });
    stepMatch(match, inputFor(index, { held: [toward], pressed: ['up'] }));
    advance(match, 7, drift);
    const key = index === 0 ? 'light' : 'heavy';
    const [move] = stepMatch(match, inputFor(index, { held: [toward], pressed: [key] }));
    const air = FIGHTERS[index].moves.air;
    assert.deepEqual(move, { type: 'move', player: index, move: 'air' });
    assert.deepEqual(advance(match, 4, drift), []);
    const [hit] = stepMatch(match, drift);
    assert.equal(attacker.onGround, false);
    assert.equal(attacker.move.frame, 6);
    assert.equal(attacker.hitbox.y, attacker.y - air.top);
    assert.ok(attacker.hitbox.y + attacker.hitbox.h > attacker.y);
    assert.equal(hit.type, 'hit');
    assert.equal(hit.attacker, index);
    assert.equal(hit.move, 'air');
    assert.equal(hit.damage, air.damage);
    assert.equal(defender.hp, defender.maxHp - air.damage);
    const contacts = advance(match, 15, drift).filter(({ type }) => type === 'hit');
    assert.deepEqual(contacts, []);
  }
});

test('a standing guard blocks either air attack and a fresh guard parries it', () => {
  for (const index of [0, 1]) {
    const target = 1 - index;
    for (const kind of ['block', 'parry']) {
      const match = startFight();
      setGap(match, 110);
      const defense = kind === 'block' ? { held: ['down'] } : {};
      const heldGuard = inputFor(target, defense);
      const jump = inputFor(target, defense);
      jump[index] = player({ pressed: ['up'] });
      stepMatch(match, jump);
      advance(match, 7, heldGuard);
      const attackFrame = inputFor(target, defense);
      attackFrame[index] = player({ pressed: ['heavy'] });
      stepMatch(match, attackFrame);
      advance(match, FIGHTERS[index].moves.air.startup - 1, heldGuard);
      const finalGuard = kind === 'parry' ? { held: ['down'], pressed: ['down'] } : defense;
      const [contact] = stepMatch(match, inputFor(target, finalGuard));
      assert.equal(contact.type, kind);
      assert.equal(contact.move, 'air');
      assert.equal(contact.damage, kind === 'parry' ? 0 : FIGHTERS[index].moves.air.chip);
      assert.equal(match.fighters[target].hp, 100 - contact.damage);
      assert.equal(match.fighters[index].onGround, false);
      if (kind === 'parry') {
        assert.equal(match.fighters[index].move, null);
        assert.equal(match.fighters[index].state, 'hitstun');
        assert.equal(match.hitstop, 18);
      } else assert.equal(match.fighters[target].state, 'blockstun');
    }
  }
});

test('both ground heavies can interrupt an airborne attack before contact', () => {
  for (const index of [0, 1]) {
    const target = 1 - index;
    const match = startFight();
    setGap(match, 110);
    const heavy = FIGHTERS[index].moves.heavy;
    attack(match, index, 'heavy');
    advance(match, heavy.startup - 10);
    attack(match, target, 'up');
    advance(match, 4);
    assert.deepEqual(attack(match, target, 'light'), [{ type: 'move', player: target, move: 'air' }]);
    const [hit] = until(match, () => match.hitstop > 0);
    const airborne = match.fighters[target];
    assert.equal(hit.type, 'hit');
    assert.equal(hit.move, 'heavy');
    assert.equal(hit.attacker, index);
    assert.equal(hit.counter, true);
    assert.equal(airborne.onGround, false);
    assert.equal(airborne.state, 'hitstun');
    assert.equal(airborne.move, null);
    assert.equal(airborne.hitbox, null);
    assert.equal(airborne.hp, airborne.maxHp - heavy.damage);
    assert.equal(match.fighters[index].hp, 100);
  }
});

test('air and ground heavy trade when both reach active on the same step', () => {
  for (const grounded of [0, 1]) {
    const airborne = 1 - grounded;
    const match = startFight();
    setGap(match, 110);
    const heavy = FIGHTERS[grounded].moves.heavy;
    const air = FIGHTERS[airborne].moves.air;
    attack(match, grounded, 'heavy');
    advance(match, heavy.startup - air.startup - 7);
    attack(match, airborne, 'up');
    advance(match, 5);
    attack(match, airborne, 'light');
    assert.deepEqual(advance(match, air.startup - 1), []);
    assert.equal(match.fighters[grounded].move.frame, heavy.startup);
    assert.equal(match.fighters[airborne].move.frame, air.startup);

    const hits = stepMatch(match);
    assert.equal(hits.length, 2);
    assert.ok(hits.every(({ type, counter }) => type === 'hit' && !counter));
    assert.ok(hits.some(({ attacker, move, damage }) => attacker === grounded && move === 'heavy' && damage === heavy.damage));
    assert.ok(hits.some(({ attacker, move, damage }) => attacker === airborne && move === 'air' && damage === air.damage));
    assert.equal(match.fighters[grounded].hp, 100 - air.damage);
    assert.equal(match.fighters[airborne].hp, 100 - heavy.damage);
    assert.ok(match.fighters.every(({ move, hitbox, state }) => move === null && hitbox === null && state === 'hitstun'));
    assert.equal(match.fighters[airborne].onGround, false);
    assert.equal(match.hitstop, Math.max(heavy.hitstop, air.hitstop));
  }
});

test('a jump can start only one air attack and the following jump gets another', () => {
  const match = startFight();
  const fighter = match.fighters[0];
  attack(match, 0, 'up');
  assert.deepEqual(attack(match, 0, 'light'), [{ type: 'move', player: 0, move: 'air' }]);
  assert.deepEqual(until(match, () => fighter.move === null), [{ type: 'whiff', player: 0, move: 'air' }]);
  assert.equal(fighter.onGround, false);
  assert.deepEqual(attack(match, 0, 'heavy'), []);
  assert.deepEqual(until(match, () => fighter.onGround), [{ type: 'land', player: 0 }]);
  assert.deepEqual(attack(match, 0, 'up'), [{ type: 'jump', player: 0 }]);
  assert.deepEqual(attack(match, 0, 'heavy'), [{ type: 'move', player: 0, move: 'air' }]);
});

test('landing cancels a live air attack and leaves six locked steps before a buffered response', () => {
  const match = startFight();
  const fighter = match.fighters[0];
  attack(match, 0, 'up');
  advance(match, 25);
  assert.deepEqual(attack(match, 0, 'heavy'), [{ type: 'move', player: 0, move: 'air' }]);
  assert.deepEqual(until(match, () => fighter.onGround), [
    { type: 'whiff', player: 0, move: 'air' }, { type: 'land', player: 0 },
  ]);
  assert.equal(fighter.move, null);
  assert.equal(fighter.hitbox, null);
  const x = fighter.x;
  assert.deepEqual(stepMatch(match, frame({ held: ['right'], pressed: ['light'] })), []);
  assert.deepEqual(advance(match, 5, frame({ held: ['right'] })), []);
  assert.equal(fighter.x, x);
  assert.deepEqual(stepMatch(match), [{ type: 'move', player: 0, move: 'light' }]);
});

test('an airborne round winner settles onto the stage after the knockout freeze', () => {
  const match = startFight();
  setGap(match, 165);
  const [attacker, defender] = match.fighters;
  defender.hp = 1;
  const drift = frame({ held: ['right'] });
  stepMatch(match, frame({ held: ['right'], pressed: ['up'] }));
  advance(match, 7, drift);
  stepMatch(match, frame({ held: ['right'], pressed: ['light'] }));
  const finish = until(match, () => match.phase === 'roundEnd', drift);
  assert.ok(finish.some(({ type, move }) => type === 'hit' && move === 'air'));
  assert.equal(match.roundWinner, 0);
  assert.equal(attacker.state, 'win');
  assert.equal(attacker.onGround, false);
  assert.ok(defender.x - attacker.x < 100);
  const settled = until(match, () => attacker.onGround, frame({ pressed: ['heavy'] }));
  assert.deepEqual(settled, [{ type: 'land', player: 0 }]);
  assert.equal(attacker.y, GROUND_Y);
  assert.equal(attacker.state, 'win');
  assert.equal(defender.hp, 0);
  assert.ok(defender.x - attacker.x >= 100 - 0.0001);
});

test('throw hits on frame five at body contact, ignores fresh guard, and pushes into knockdown', () => {
  for (const index of [0, 1]) {
    const target = 1 - index;
    const match = startFight();
    setGap(match, 100);
    const defender = match.fighters[target];
    const startX = defender.x;
    const def = FIGHTERS[index].moves.throw;
    assert.deepEqual(attack(match, index, 'throw'), [{ type: 'move', player: index, move: 'throw' }]);
    assert.deepEqual(advance(match, 3), []);
    const [hit] = stepMatch(match, inputFor(target, { held: ['down'], pressed: ['down'] }));

    assert.equal(match.fighters[index].move.frame, 5);
    assert.equal(hit.type, 'throw');
    assert.equal(hit.attacker, index);
    assert.equal(hit.player, target);
    assert.equal(hit.move, 'throw');
    assert.equal(hit.damage, def.damage);
    assert.ok(Number.isFinite(hit.x) && Number.isFinite(hit.y));
    assert.equal(defender.hp, defender.maxHp - def.damage);
    assert.equal(defender.state, 'knockdown');
    assert.deepEqual(advance(match, def.hitstop + 5), []);
    assert.ok((defender.x - startX) * match.fighters[index].facing > 0);
    assert.equal(defender.hp, defender.maxHp - def.damage);
  }
});

test('throw catches standing and walking fighters', () => {
  for (const walking of [false, true]) {
    const match = startFight();
    setGap(match, 108);
    attack(match, 0, 'throw');
    const [hit] = advance(match, 4, inputFor(1, walking ? { held: ['left'] } : {}));
    assert.equal(hit.type, 'throw');
    assert.equal(match.fighters[1].state, 'knockdown');
  }
});

test('throw whiffs outside hurtbox reach or against airborne, attacking, stunned, or downed opponents', () => {
  for (const state of ['out of range', 'jump', 'attack', 'hitstun', 'blockstun', 'knockdown']) {
    const match = startFight();
    const reach = FIGHTERS[0].moves.throw.reach + match.fighters[1].hurtbox.w / 2;
    setGap(match, state === 'out of range' ? reach + 1 : 100);
    if (state === 'jump') attack(match, 1, 'up');
    else if (state === 'attack') attack(match, 1, 'heavy');
    else if (state !== 'out of range') react(match.fighters[1], state, 30, 0);

    attack(match, 0, 'throw');
    const events = advance(match, 6);
    assert.deepEqual(events, [{ type: 'whiff', player: 0, move: 'throw' }], state);
    assert.equal(match.fighters[1].hp, 100);
  }
});

test('simultaneous throws both whiff and leave both fighters undamaged', () => {
  const match = startFight();
  setGap(match, 100);
  const command = { pressed: ['light', 'heavy'] };
  assert.deepEqual(stepMatch(match, frame(command, command)), [
    { type: 'move', player: 0, move: 'throw' }, { type: 'move', player: 1, move: 'throw' },
  ]);
  assert.deepEqual(advance(match, 35), [
    { type: 'whiff', player: 0, move: 'throw' }, { type: 'whiff', player: 1, move: 'throw' },
  ]);
  assert.deepEqual(match.fighters.map(({ hp, meter, state, move }) => [hp, meter, state, move]),
    [[100, 0, 'idle', null], [100, 0, 'idle', null]]);
  assert.equal(match.hitstop, 0);
});

test('a light beats a throw that goes active on the same step for either fighter', () => {
  for (const index of [0, 1]) {
    const match = startFight();
    setGap(match, 100);
    const delay = FIGHTERS[index].moves.light.startup - FIGHTERS[1 - index].moves.throw.startup;
    if (delay === 0) {
      const commands = inputFor(index, { pressed: ['light'] });
      commands[1 - index] = player({ pressed: ['throw'] });
      stepMatch(match, commands);
    } else {
      attack(match, index, 'light');
      advance(match, delay - 1);
      attack(match, 1 - index, 'throw');
    }
    advance(match, FIGHTERS[index].moves.light.startup - delay - 1);
    assert.ok(match.fighters.every(({ move }) => move.phase === 'startup' && move.frame === move.def.startup));
    const [hit] = stepMatch(match);
    assert.equal(hit.type, 'hit');
    assert.equal(hit.move, 'light');
    assert.equal(hit.attacker, index);
    assert.equal(match.fighters[index].hp, 100);
    assert.equal(match.fighters[1 - index].move, null);
  }
});

test('two-light chains preserve the pushbox gap in both corners', () => {
  for (const index of [0, 1]) {
    const match = startFight();
    const [a, b] = match.fighters;
    a.x = index === 0 ? STAGE_RIGHT - 100 : STAGE_LEFT;
    b.x = a.x + 100;
    const before = [a.x, b.x];
    const attacker = match.fighters[index];
    const defender = match.fighters[1 - index];
    const light = FIGHTERS[index].moves.light;

    attack(match, index, 'light');
    until(match, () => attacker.comboCount === 1);
    assert.deepEqual([a.x, b.x], before);
    assert.deepEqual(attack(match, index, 'light'), []);
    const chain = until(match, () => attacker.comboCount === 2);
    assert.deepEqual(chain.map(({ type }) => type), ['move', 'hit']);
    assert.equal(defender.hp, 100 - 2 * light.damage);
    assert.deepEqual([a.x, b.x], before);
    assert.deepEqual(advance(match, 60), []);
    assert.deepEqual([a.x, b.x], before);
  }
});

test('each matchup has independent push and hurt widths, with both lights and throws in range', () => {
  for (const { fighters, gap } of MATCHUPS) {
    for (const index of [0, 1]) {
      for (const move of ['light', 'throw']) {
        const match = startFight({ fighters });
        const [a, b] = match.fighters;
        advance(match, 60, frame({ held: ['right'] }, { held: ['left'] }));
        assert.ok(Math.abs(b.x - a.x - gap) < 0.0001);
        assert.deepEqual(match.fighters.map(({ id, hurtbox }) => [id, hurtbox.w]),
          fighters.map((id) => [id, id === 'kestrel' ? 66 : 78]));
        assert.ok(a.hurtbox.x + a.hurtbox.w < b.hurtbox.x);

        attack(match, index, move);
        const [hit] = until(match, () => match.hitstop > 0);
        assert.equal(hit.type, move === 'throw' ? 'throw' : 'hit');
        assert.equal(hit.attacker, index);
        assert.equal(hit.damage, FIGHTERS.find(({ id }) => id === fighters[index]).moves[move].damage);
      }
    }
  }
});

test('simultaneous movement respects body collision and both stage boundaries', () => {
  const match = startFight();
  const [a, b] = match.fighters;
  advance(match, 10, frame({ held: ['right'] }, { held: ['left'] }));
  assert.ok(a.x > 420 && b.x < 860);
  advance(match, 100, frame({ held: ['right'] }, { held: ['left'] }));
  const gap = 100;
  assert.ok(Math.abs(b.x - a.x - gap) < 0.0001);
  advance(match, 300, frame({ held: ['left'] }, { held: ['right'] }));
  assert.equal(a.x, STAGE_LEFT);
  assert.equal(b.x, STAGE_RIGHT);
  advance(match, 300, frame({ held: ['right'] }, { held: ['right'] }));
  assert.equal(b.x, STAGE_RIGHT);
  assert.equal(a.x, STAGE_RIGHT - gap);
  advance(match, 300, frame({ held: ['left'] }, { held: ['left'] }));
  assert.equal(a.x, STAGE_LEFT);
  assert.equal(b.x, STAGE_LEFT + gap);
});

test('a forward lunge keeps both fighters apart while hitting a cornered opponent', () => {
  const match = startFight();
  const [attacker, defender] = match.fighters;
  attacker.x = STAGE_RIGHT - 100;
  defender.x = STAGE_RIGHT;
  attacker.meter = FIGHTERS[0].moves.special.cost;
  attack(match, 0, 'special');
  const [hit] = until(match, () => match.hitstop > 0);
  assert.equal(hit.type, 'hit');
  assert.equal(hit.move, 'special');
  advance(match, 60);
  assert.deepEqual([attacker.x, defender.x], [STAGE_RIGHT - 100, STAGE_RIGHT]);
});

test('both players can jump simultaneously and land exactly once', () => {
  const match = startFight();
  const jump = { held: ['up'], pressed: ['up'] };
  const events = stepMatch(match, frame(jump, jump));
  assert.deepEqual(events.map(({ type, player }) => [type, player]), [['jump', 0], ['jump', 1]]);
  assert.ok(match.fighters.every((fighter) => !fighter.onGround && fighter.y < GROUND_Y));
  const landings = advance(match, 100, frame({ held: ['up'] }, { held: ['up'] }));
  assert.deepEqual(landings.map(({ type, player }) => [type, player]), [['land', 1], ['land', 0]]);
  assert.ok(match.fighters.every((fighter) => fighter.onGround && fighter.y === GROUND_Y));
});

test('crossing over an opponent switches both characters to face one another', () => {
  for (const { fighters, gap } of MATCHUPS) {
    for (const index of [0, 1]) {
      const match = startFight({ fighters });
      setGap(match, gap);
      const direction = index === 0 ? 'right' : 'left';
      stepMatch(match, inputFor(index, { held: [direction], pressed: ['up'] }));
      advance(match, 52, inputFor(index, { held: [direction] }));
      const [a, b] = match.fighters;
      assert.ok(a.x > b.x && match.fighters[index].onGround, `${fighters[index]} jumping from ${gap}px`);
      assert.deepEqual([a.facing, b.facing], [-1, 1]);
      assert.ok(a.x - b.x >= gap - 0.0001);
    }
  }
});

test('each player wins a best-of-three match and a rematch starts fresh', () => {
  for (const winner of [0, 1]) {
    const match = startFight();
    for (let round = 1; round <= 2; round++) {
      setGap(match, 75);
      match.fighters[1 - winner].hp = 1;
      attack(match, winner, 'light');
      const events = until(match, (state) => state.phase === 'roundEnd');
      assert.equal(match.roundWinner, winner);
      assert.equal(match.wins[winner], round);
      assert.ok(events.some((event) => event.type === 'ko' && event.loser === 1 - winner));
      const locked = [...attack(match, 1 - winner, 'special'), ...advance(match, 30)];
      assert.deepEqual(locked, []);
      assert.equal(match.fighters[winner].hp, 100);
      if (round === 1) {
        until(match, (state) => state.phase === 'fight');
        assert.equal(match.round, 2);
        assert.deepEqual(match.fighters.map(({ hp, meter }) => [hp, meter]), [[100, 0], [100, 0]]);
      }
    }
    const finish = until(match, (state) => state.phase === 'matchEnd');
    assert.deepEqual(finish.at(-1), { type: 'matchEnd', player: winner, winner });
    advance(match, 151);
    assert.equal(match.phaseFrame, 151);
    const rematch = createMatch();
    assert.equal(rematch.phase, 'intro');
    assert.deepEqual(rematch.wins, [0, 0]);
  }
});

test('simultaneous lethal strikes are a double KO even on the last timer step', () => {
  const light = FIGHTERS[0].moves.light;
  for (const timer of [3600, light.startup + 1]) {
    const match = startFight({ fighters: ['kestrel', 'kestrel'] });
    setGap(match, 92);
    match.timer = timer;
    match.fighters.forEach((fighter) => { fighter.hp = 1; });
    stepMatch(match, frame({ pressed: ['light'] }, { pressed: ['light'] }));
    const events = until(match, (state) => state.phase === 'roundEnd');
    assert.deepEqual(events.filter(({ type }) => type === 'hit').map(({ attacker }) => attacker), [0, 1]);
    assert.deepEqual(events.filter(({ type }) => type === 'ko').map(({ loser }) => loser), [0, 1]);
    assert.deepEqual(events.at(-1), { type: 'roundEnd', player: -1, winner: -1, reason: 'double' });
    assert.deepEqual(match.wins, [0, 0]);
    assert.ok(match.fighters.every(({ state, hp }) => state === 'ko' && hp === 0));
    assert.equal(match.timer, timer - light.startup - 1);
  }
});

test('time warning fires once and the fighter with more HP wins a timeout', () => {
  const match = startFight();
  assert.equal(match.timer, 3600);
  match.fighters[0].hp = 81;
  const events = advance(match, 3600);
  assert.deepEqual(events.map(({ type }) => type), ['timeWarning', 'roundEnd']);
  assert.equal(events.at(-1).reason, 'time');
  assert.equal(match.timer, 0);
  assert.equal(match.roundWinner, 1);
});

test('a full timer ending at equal nonzero HP awards no round win', () => {
  const match = startFight();
  match.fighters.forEach((fighter) => { fighter.hp = 73; });
  assert.deepEqual(advance(match, 3599), [{ type: 'timeWarning', player: null }]);
  assert.equal(match.timer, 1);
  assert.deepEqual(stepMatch(match), [{ type: 'roundEnd', player: -1, winner: -1, reason: 'time' }]);
  assert.equal(match.timer, 0);
  assert.deepEqual(match.wins, [0, 0]);
});

test('three consecutive timed draws end the match with the point lead or a draw', () => {
  for (const hasLeader of [false, true]) {
    const match = startFight();
    if (hasLeader) {
      match.fighters[1].hp--;
      match.timer = 1;
      stepMatch(match);
      until(match, (state) => state.phase === 'fight');
    }
    for (let round = 1; round <= 3; round++) {
      match.timer = 1;
      const [outcome] = stepMatch(match);
      assert.equal(outcome.winner, -1);
      if (round < 3) until(match, (state) => state.phase === 'fight');
    }
    until(match, (state) => state.phase === 'matchEnd');
    assert.equal(match.matchWinner, hasLeader ? 0 : null);
  }
});

test('the app restart replaces an active match with fresh health, meter, timers and moves', () => {
  const flow = createApp({ audio: { play() {} } });
  flow.startMatch();
  for (let step = 0; step < 120 && flow.app.match.phase === 'intro'; step++) flow.step(frame());
  const previous = flow.app.match;
  assert.equal(previous.phase, 'fight');
  setGap(previous, 105);
  flow.step(frame({ pressed: ['light'] }));
  for (let step = 0; step < 4; step++) flow.step(frame());
  assert.ok(previous.hitstop > 0);
  assert.ok(previous.fighters.every(({ meter }) => meter > 0));
  flow.onSystemKey('Escape');
  assert.equal(flow.app.paused, true);
  flow.onSystemKey('KeyR');

  const fresh = flow.app.match;
  assert.notEqual(fresh, previous);
  assert.equal(flow.app.paused, false);
  assert.equal(fresh.phase, 'intro');
  assert.equal(fresh.timer, 3600);
  assert.equal(fresh.hitstop, 0);
  assert.deepEqual(fresh.wins, [0, 0]);
  assert.deepEqual(fresh.fighters.map(({ hp, meter, state, move, comboCount }) => [hp, meter, state, move, comboCount]),
    [[100, 0, 'idle', null, 0], [100, 0, 'idle', null, 0]]);
});

test('pause, resume and restart drop held keyboard controls before combat continues', () => {
  const { input, key } = keyboard();
  const flow = createApp({ audio: { play() {} }, resetInput: input.reset });
  const step = () => flow.step(input.sample());
  const positions = () => flow.app.match.fighters.map(({ x }) => x);
  const advanceIntro = () => {
    for (let count = 0; count < 120 && flow.app.match.phase === 'intro'; count++) step();
    assert.equal(flow.app.match.phase, 'fight');
  };

  flow.startMatch();
  advanceIntro();
  key('keydown', 'KeyD');
  step();
  assert.ok(positions()[0] > 420);
  flow.onSystemKey('Escape');
  assert.equal(flow.app.paused, true);
  const stopped = positions();
  key('keydown', 'KeyA');
  key('keydown', 'ArrowRight');
  step();
  assert.deepEqual(positions(), stopped);
  const resume = flow.app.ui.options.find(({ id }) => id === 'resume').rect;
  flow.onClick(resume.x + 1, resume.y + 1);
  assert.equal(flow.app.paused, false);
  key('keydown', 'KeyA', true);
  for (let count = 0; count < 4; count++) step();
  assert.deepEqual(positions(), stopped);

  key('keyup', 'KeyA');
  key('keydown', 'KeyA');
  step();
  assert.ok(positions()[0] < stopped[0]);
  flow.onSystemKey('Escape');
  key('keyup', 'ArrowRight');
  key('keydown', 'ArrowRight');
  flow.onSystemKey('KeyR');
  advanceIntro();
  step();
  assert.deepEqual(positions(), [420, 860]);
  input.dispose();
});
