import { FIGHTERS } from './fighters.js';
import {
  captureInput, createFighter, separateFighters, setState, stepFighter, stepFinishedFighter, syncBoxes,
} from './fighter.js';
import { resolveCombat } from './combat.js';

const INTRO_FRAMES = 90;
const ROUND_END_FRAMES = 120;
const ROUND_TIME = 60 * 60;
const WARNING_TIME = 10 * 60;
const MAX_CONSECUTIVE_DRAWS = 3;
const DEFAULT_FIGHTERS = FIGHTERS.map(({ id }) => id);
const LEGACY_FIGHTER_IDS = new Map([['a', 'kestrel'], ['b', 'anvil']]);

export function createMatch({ fighters = DEFAULT_FIGHTERS, rounds = 3, roundsToWin = Math.floor(rounds / 2) + 1 } = {}) {
  const defs = [0, 1].map((index) => {
    const id = fighters[index] ?? DEFAULT_FIGHTERS[index];
    const fighter = FIGHTERS.find((def) => def.id === (LEGACY_FIGHTER_IDS.get(id) ?? id));
    if (!fighter) throw new RangeError(`Unknown fighter: ${id}`);
    return fighter;
  });
  if (!Number.isInteger(rounds) || rounds < 1) throw new RangeError('rounds must be a positive integer');
  if (!Number.isInteger(roundsToWin) || roundsToWin < 1) throw new RangeError('roundsToWin must be a positive integer');

  return {
    phase: 'intro', phaseFrame: 0, round: 1, roundsToWin,
    wins: [0, 0], timer: ROUND_TIME, hitstop: 0, roundWinner: null, matchWinner: null, frame: 0,
    fighters: defs.map(createFighter), _defs: defs, _consecutiveDraws: 0,
  };
}

function enterPhase(match, phase) {
  match.phase = phase;
  match.phaseFrame = 0;
}

function endRound(match, winner, reason, events) {
  match.roundWinner = winner;
  if (winner === -1) match._consecutiveDraws++;
  else {
    match.wins[winner]++;
    match._consecutiveDraws = 0;
  }

  for (const fighter of match.fighters) {
    fighter.move = null;
    fighter.hitbox = null;
    fighter.vx = 0;
    fighter.vy = 0;
    if (fighter.hp === 0) {
      setState(fighter, 'ko');
      events.push({ type: 'ko', player: fighter.index, loser: fighter.index });
    } else {
      setState(fighter, fighter.index === winner ? 'win' : 'idle');
    }
  }
  enterPhase(match, 'roundEnd');
  events.push({ type: 'roundEnd', player: winner, winner, reason });
}

function finishRoundPresentation(match, events) {
  const [a, b] = match.wins;
  if (Math.max(a, b) >= match.roundsToWin || match._consecutiveDraws >= MAX_CONSECUTIVE_DRAWS) {
    match.matchWinner = a === b ? null : Number(b > a);
    enterPhase(match, 'matchEnd');
    events.push({ type: 'matchEnd', player: match.matchWinner, winner: match.matchWinner });
    return;
  }

  match.round++;
  match.roundWinner = null;
  match.timer = ROUND_TIME;
  match.fighters = match._defs.map(createFighter);
  enterPhase(match, 'intro');
  events.push({ type: 'roundIntro', player: null, round: match.round });
}

function leftFighterIndex([a, b]) {
  return a.x === b.x ? Number(a.facing === -1) : Number(a.x > b.x);
}

function stepFight(match, input, events) {
  const [a, b] = match.fighters;
  const previousLeft = leftFighterIndex(match.fighters);
  for (const fighter of match.fighters) stepFighter(fighter, input?.[fighter.index], match.frame, events);
  separateFighters(match.fighters, previousLeft);
  syncBoxes(a, b);
  syncBoxes(b, a);
  resolveCombat(match, events);

  match.timer--;
  if (a.hp === 0 && b.hp === 0) endRound(match, -1, 'double', events);
  else if (a.hp === 0 || b.hp === 0) endRound(match, a.hp === 0 ? 1 : 0, 'ko', events);
  else if (match.timer === 0) endRound(match, a.hp === b.hp ? -1 : Number(b.hp > a.hp), 'time', events);
  else if (match.timer === WARNING_TIME) events.push({ type: 'timeWarning', player: null });
}

function stepRoundPresentation(match, events) {
  const settling = match.fighters.some((fighter) => !fighter.onGround);
  for (const fighter of match.fighters) stepFinishedFighter(fighter, events);
  if (settling) {
    separateFighters(match.fighters, leftFighterIndex(match.fighters));
    for (const fighter of match.fighters) syncBoxes(fighter);
  }
  if (match.phase === 'roundEnd' && match.phaseFrame >= ROUND_END_FRAMES) finishRoundPresentation(match, events);
}

export function stepMatch(match, input) {
  const events = [];
  match.frame++;

  if (match.phase === 'fight') {
    for (const fighter of match.fighters) captureInput(fighter, input?.[fighter.index], match.frame);
  }
  if (match.hitstop > 0) {
    match.hitstop--;
    return events;
  }

  match.phaseFrame++;
  if (match.phase === 'fight') {
    stepFight(match, input, events);
  } else if (match.phase === 'intro') {
    if (match.frame === 1) events.push({ type: 'roundIntro', player: null, round: match.round });
    if (match.phaseFrame >= INTRO_FRAMES) {
      enterPhase(match, 'fight');
      events.push({ type: 'fight', player: null });
    }
  } else {
    stepRoundPresentation(match, events);
  }
  return events;
}
