// Shared visual constants, fighter palettes, and geometry helpers for LAST FRAME.
// Logical coordinate space matches CONTRACT.md §2 (1280x720, ground at y = 620).

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
export const GROUND_Y = 620;
export const STAGE_LEFT = 60;
export const STAGE_RIGHT = 1220;

export const FONT_DISPLAY = '"Trebuchet MS", "Arial Black", "Segoe UI", sans-serif';
export const FONT_UI = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
export const FONT_MONO = '"Consolas", "Courier New", monospace';

export const STAGE_COLORS = {
  skyTop: '#080b14',
  skyMid: '#12182b',
  skyHorizon: '#231e33',
  horizonGlow: 'rgba(218, 92, 68, 0.22)',
  farCity: '#0d1221',
  midCity: '#141a2e',
  trussDark: '#0b0e18',
  trussLight: '#222a42',
  deckTop: '#1b2030',
  deckEdge: '#323b54',
  deckDeep: '#0d1018',
  ink: '#07090f',
  ivory: '#f4f6fa',
  gold: '#ffd452',
  crimson: '#ff3b5c',
  parryCore: '#fff9dc',
  parryGold: '#ffcf4d',
  parryCyan: '#6bf6ff',
  throwCore: '#f8d4ff',
  throwViolet: '#d946ff',
};

export const FIGHTER_PROFILES = {
  kestrel: {
    id: 'kestrel',
    name: 'KESTREL',
    epithet: 'RAZOR CUTTER',
    archetype: 'SWIFT BLADE',
    accent: '#22e6ff',
    accentBright: '#b8fcff',
    accentDark: '#0b7088',
    trim: '#f4f7fa',
    body: '#151b2c',
    bodyShade: '#0d111d',
    scarf: '#14b8d4',
    scarfShade: '#0a5e74',
    bladeCore: '#e8feff',
    bladeGlow: '#22e6ff',
    heightScale: 1.0,
    widthScale: 0.94,
    stats: { speed: 92, reach: 66, power: 68 },
    moves: {
      light: 'SNAP CUT',
      heavy: 'CRESCENT SWEEP',
      special: 'FLASH SPLICE',
      throw: 'SPLICE THROW',
      air: 'DIVE CUT',
    },
  },
  anvil: {
    id: 'anvil',
    name: 'ANVIL',
    epithet: 'REEL CRUSHER',
    archetype: 'HEAVY REACH',
    accent: '#ff5e2b',
    accentBright: '#ffd27d',
    accentDark: '#8c240c',
    trim: '#ffb838',
    body: '#271c1b',
    bodyShade: '#160f0f',
    scarf: '#c9411b',
    scarfShade: '#691c0a',
    bladeCore: '#fff0c2',
    bladeGlow: '#ff6e2b',
    heightScale: 1.12,
    widthScale: 1.24,
    stats: { speed: 58, reach: 94, power: 92 },
    moves: {
      light: 'PISTON JAB',
      heavy: 'CHAIN BREAKER',
      special: 'FORGE SLAM',
      throw: 'PRESS SLAM',
      air: 'METEOR DROP',
    },
  },
};

export function getFighterProfile(fighterOrId, fallbackIndex = 0) {
  const rawId =
    typeof fighterOrId === 'string'
      ? fighterOrId
      : fighterOrId && typeof fighterOrId.id === 'string'
        ? fighterOrId.id
        : '';
  const key = rawId.toLowerCase();

  if (key === 'kestrel' || key === 'a' || key === 'p1') {
    return FIGHTER_PROFILES.kestrel;
  }
  if (key === 'anvil' || key === 'b' || key === 'p2') {
    return FIGHTER_PROFILES.anvil;
  }

  const idx =
    fighterOrId && typeof fighterOrId.index === 'number'
      ? fighterOrId.index
      : fallbackIndex;
  return idx === 1 ? FIGHTER_PROFILES.anvil : FIGHTER_PROFILES.kestrel;
}

export function classifyMoveKind(move) {
  if (!move) return 'light';
  const raw = [
    move.def && move.def.kind,
    move.def && move.def.slot,
    move.def && move.def.type,
    move.id,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (raw.includes('air') || raw.includes('jump')) {
    return 'air';
  }
  if (raw.includes('throw') || raw.includes('grab')) {
    return 'throw';
  }
  if (raw.includes('special') || raw.includes('super') || raw.includes('ex')) {
    return 'special';
  }
  if (raw.includes('heavy') || raw.includes('strong') || raw.includes('hard')) {
    return 'heavy';
  }
  return 'light';
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function drawSkewedRect(ctx, x, y, w, h, skew = 12) {
  ctx.beginPath();
  ctx.moveTo(x + skew, y);
  ctx.lineTo(x + w + skew, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

export function drawRoundedRect(ctx, x, y, w, h, r = 8) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}
