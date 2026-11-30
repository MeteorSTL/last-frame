import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createInput } from '../game/src/core/input.js';
import { FIGHTERS } from '../game/src/core/fighters.js';
import { GROUND_Y, STAGE_LEFT, STAGE_RIGHT } from '../game/src/core/fighter.js';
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

function attack(match, index, action) {
  const input = index === 0 ? frame({ pressed: [action] }) : frame(undefined, { pressed: [action] });
  return stepMatch(match, input);
}

test('keyboard independently samples both players, rejects repeats, and handles aliases', () => {
  const target = new EventTarget();
  target.document = new EventTarget();
  const input = createInput(target);

  function key(type, code, repeat = false) {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { code, repeat });
    target.dispatchEvent(event);
    assert.equal(event.defaultPrevented, true);
  }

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

test('specials require meter, spend it on start and have distinct behavior', () => {
  const match = startFight();
  const [a, b] = match.fighters;
  assert.deepEqual(attack(match, 0, 'special'), []);
  a.meter = b.meter = 45;
  assert.equal(attack(match, 0, 'special')[0].move, 'special');
  assert.equal(attack(match, 1, 'special')[0].move, 'special');
  assert.equal(a.meter + b.meter, 0);
  advance(match, 12);
  assert.ok(a.x > 420);
  assert.equal(b.x, 860);
  assert.ok(b.move.def.reach > a.move.def.reach);
});

test('simultaneous movement respects body collision and both stage boundaries', () => {
  const match = startFight();
  const [a, b] = match.fighters;
  advance(match, 10, frame({ held: ['right'] }, { held: ['left'] }));
  assert.ok(a.x > 420 && b.x < 860);
  advance(match, 100, frame({ held: ['right'] }, { held: ['left'] }));
  const gap = (a.hurtbox.w + b.hurtbox.w) / 2;
  assert.ok(Math.abs(b.x - a.x - gap) < 0.0001);
  advance(match, 300, frame({ held: ['left'] }, { held: ['right'] }));
  assert.equal(a.x, STAGE_LEFT);
  assert.equal(b.x, STAGE_RIGHT);
  advance(match, 300, frame({ held: ['right'] }, { held: ['right'] }));
  assert.equal(b.x, STAGE_RIGHT);
  assert.equal(a.x, STAGE_RIGHT - gap);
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
  const match = startFight();
  setGap(match, 62);
  stepMatch(match, frame({ held: ['right'], pressed: ['up'] }));
  advance(match, 52, frame({ held: ['right'] }));
  const [a, b] = match.fighters;
  assert.ok(a.x > b.x && a.onGround);
  assert.deepEqual([a.facing, b.facing], [-1, 1]);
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

test('simultaneous active attacks can trade for a double KO', () => {
  const match = startFight({ fighters: ['kestrel', 'kestrel'] });
  setGap(match, 78);
  match.fighters.forEach((fighter) => { fighter.hp = 1; });
  stepMatch(match, frame({ pressed: ['light'] }, { pressed: ['light'] }));
  const events = until(match, (state) => state.phase === 'roundEnd');
  assert.deepEqual(events.filter(({ type }) => type === 'hit').map(({ attacker }) => attacker), [0, 1]);
  assert.deepEqual(events.at(-1), { type: 'roundEnd', player: -1, winner: -1, reason: 'double' });
  assert.deepEqual(match.wins, [0, 0]);
  assert.ok(match.fighters.every(({ state, hp }) => state === 'ko' && hp === 0));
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
