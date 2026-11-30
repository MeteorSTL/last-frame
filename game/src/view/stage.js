// Rooftop Projection Soundstage ("REEL 09") background and floor renderer.
// Low-saturation nocturnal atmosphere engineered for crisp fighter figure-ground contrast.

import {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  GROUND_Y,
  STAGE_LEFT,
  STAGE_RIGHT,
  STAGE_COLORS,
  FONT_MONO,
} from './palette.js';

const FAR_BUILDINGS = [
  { x: 0, w: 96, h: 250, spire: false },
  { x: 92, w: 72, h: 310, spire: true },
  { x: 168, w: 120, h: 210, spire: false },
  { x: 282, w: 88, h: 340, spire: false },
  { x: 374, w: 112, h: 265, spire: true },
  { x: 492, w: 94, h: 225, spire: false },
  { x: 590, w: 118, h: 325, spire: false },
  { x: 712, w: 82, h: 280, spire: true },
  { x: 798, w: 126, h: 245, spire: false },
  { x: 928, w: 92, h: 350, spire: false },
  { x: 1024, w: 116, h: 260, spire: true },
  { x: 1144, w: 140, h: 295, spire: false },
];

const MID_STRUCTURES = [
  { x: 35, w: 165, h: 195 },
  { x: 235, w: 130, h: 155 },
  { x: 430, w: 185, h: 175 },
  { x: 675, w: 195, h: 185 },
  { x: 915, w: 150, h: 160 },
  { x: 1095, w: 160, h: 205 },
];

const DUST_MOTES = Array.from({ length: 28 }, (_, i) => ({
  x: ((i * 197 + 43) % 1240) + 20,
  y: ((i * 131 + 79) % 480) + 95,
  r: 1.1 + (i % 3) * 0.7,
  speed: 6 + (i % 5) * 3.5,
  phase: i * 1.17,
}));

export function drawStage(ctx, t, options = {}) {
  const { parryActive = false, dangerPulse = 0 } = options;

  drawSkyAndMoon(ctx, t, parryActive, dangerPulse);
  drawSkyline(ctx, t);
  drawProjectorBeams(ctx, t, parryActive);
  drawOverheadTruss(ctx, t);
  drawStageDeck(ctx, t, parryActive);
  drawDustMotes(ctx, t);
}

function drawSkyAndMoon(ctx, t, parryActive, dangerPulse) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  if (parryActive) {
    skyGrad.addColorStop(0, '#070910');
    skyGrad.addColorStop(0.6, '#141724');
    skyGrad.addColorStop(1, '#261f2c');
  } else {
    skyGrad.addColorStop(0, STAGE_COLORS.skyTop);
    skyGrad.addColorStop(0.58, STAGE_COLORS.skyMid);
    skyGrad.addColorStop(1, STAGE_COLORS.skyHorizon);
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, STAGE_WIDTH, GROUND_Y);

  // Subtle stylized dusk sun/projection orb centered behind the stage
  const orbX = STAGE_WIDTH * 0.5;
  const orbY = 330;
  const orbGlow = ctx.createRadialGradient(orbX, orbY, 22, orbX, orbY, 310);
  const redBoost = dangerPulse * 0.12;
  orbGlow.addColorStop(0, `rgba(255, 168, 118, ${0.24 + redBoost})`);
  orbGlow.addColorStop(0.45, `rgba(210, 82, 74, ${0.13 + redBoost * 0.6})`);
  orbGlow.addColorStop(1, 'rgba(18, 22, 40, 0)');
  ctx.fillStyle = orbGlow;
  ctx.fillRect(0, 0, STAGE_WIDTH, GROUND_Y);

  // Crisp graphic projection disc (subtle film-aperture ring)
  ctx.save();
  ctx.translate(orbX, orbY);
  ctx.fillStyle = 'rgba(245, 210, 175, 0.12)';
  ctx.beginPath();
  ctx.arc(0, 0, 108, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 214, 150, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 126, 0, Math.PI * 2);
  ctx.stroke();

  // Slow rotating film reel ticks around the backdrop disc
  ctx.rotate(t * 0.08);
  ctx.strokeStyle = 'rgba(255, 214, 150, 0.14)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 130, Math.sin(a) * 130);
    ctx.lineTo(Math.cos(a) * 142, Math.sin(a) * 142);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSkyline(ctx, t) {
  // Distant cityscape silhouettes
  ctx.fillStyle = STAGE_COLORS.farCity;
  for (const b of FAR_BUILDINGS) {
    const topY = GROUND_Y - b.h;
    ctx.fillRect(b.x, topY, b.w, b.h);
    if (b.spire) {
      ctx.fillRect(b.x + b.w * 0.5 - 2, topY - 38, 4, 38);
      const blink = Math.sin(t * 2.4 + b.x * 0.02) > 0.35;
      if (blink) {
        ctx.fillStyle = 'rgba(255, 86, 86, 0.55)';
        ctx.beginPath();
        ctx.arc(b.x + b.w * 0.5, topY - 40, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = STAGE_COLORS.farCity;
      }
    }
  }

  // Midground rooftop soundstage silhouettes & dim window bands
  ctx.fillStyle = STAGE_COLORS.midCity;
  for (const s of MID_STRUCTURES) {
    const topY = GROUND_Y - s.h;
    ctx.fillRect(s.x, topY, s.w, s.h);
    ctx.fillStyle = 'rgba(130, 168, 220, 0.07)';
    for (let row = 0; row < 4; row++) {
      const wy = topY + 20 + row * 28;
      if (wy < GROUND_Y - 30) {
        ctx.fillRect(s.x + 14, wy, s.w - 28, 4);
      }
    }
    ctx.fillStyle = STAGE_COLORS.midCity;
  }

  // Backdrop billboard / studio wall frame behind center deck
  const wallY = GROUND_Y - 128;
  ctx.fillStyle = 'rgba(11, 14, 24, 0.72)';
  ctx.fillRect(STAGE_LEFT - 10, wallY, STAGE_RIGHT - STAGE_LEFT + 20, 128);

  // Subtle horizontal neon rail separating backdrop from combat plane
  ctx.strokeStyle = 'rgba(92, 118, 168, 0.38)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, wallY);
  ctx.lineTo(STAGE_WIDTH, wallY);
  ctx.stroke();

  // Railing posts along the rooftop edge
  ctx.strokeStyle = 'rgba(42, 52, 78, 0.75)';
  ctx.lineWidth = 3;
  for (let rx = 40; rx <= STAGE_WIDTH - 40; rx += 80) {
    ctx.beginPath();
    ctx.moveTo(rx, wallY);
    ctx.lineTo(rx, GROUND_Y);
    ctx.stroke();
  }

  // Faint cinema reel stencil placed cleanly in the upper projection beam zone (never behind fighters)
  ctx.save();
  ctx.font = `700 11px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(170, 192, 226, 0.14)';
  ctx.textAlign = 'center';
  ctx.fillText('STAGE 09  //  LAST FRAME PROJECTION DECK  //  24 FPS', STAGE_WIDTH * 0.5, 118);
  ctx.restore();
}

function drawProjectorBeams(ctx, t, parryActive) {
  ctx.save();
  const swayLeft = Math.sin(t * 0.45) * 42;
  const swayRight = Math.cos(t * 0.38) * 42;
  const beamAlpha = parryActive ? 0.04 : 0.085;

  // Left cool cyan stage beam
  const g1 = ctx.createLinearGradient(140, 0, 440 + swayLeft, GROUND_Y);
  g1.addColorStop(0, `rgba(60, 220, 255, ${beamAlpha * 1.4})`);
  g1.addColorStop(1, 'rgba(60, 220, 255, 0)');
  ctx.fillStyle = g1;
  ctx.beginPath();
  ctx.moveTo(110, 0);
  ctx.lineTo(175, 0);
  ctx.lineTo(540 + swayLeft, GROUND_Y);
  ctx.lineTo(290 + swayLeft, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // Right warm amber stage beam
  const g2 = ctx.createLinearGradient(1140, 0, 840 + swayRight, GROUND_Y);
  g2.addColorStop(0, `rgba(255, 146, 72, ${beamAlpha * 1.4})`);
  g2.addColorStop(1, 'rgba(255, 146, 72, 0)');
  ctx.fillStyle = g2;
  ctx.beginPath();
  ctx.moveTo(1105, 0);
  ctx.lineTo(1170, 0);
  ctx.lineTo(990 + swayRight, GROUND_Y);
  ctx.lineTo(740 + swayRight, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawOverheadTruss(ctx, t) {
  // Subtle stage rig silhouettes in the upper corners (framed outside HUD area)
  ctx.save();
  ctx.strokeStyle = 'rgba(34, 42, 66, 0.72)';
  ctx.lineWidth = 2.5;

  // Left and right spotlight housings
  drawRigLamp(ctx, 142, 16, 0.45 + Math.sin(t * 0.45) * 0.06, '#38dfff');
  drawRigLamp(ctx, 1138, 16, -0.45 + Math.cos(t * 0.38) * 0.06, '#ff944d');
  ctx.restore();
}

function drawRigLamp(ctx, x, y, angle, glowColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#0c101b';
  ctx.strokeStyle = '#2d3752';
  ctx.lineWidth = 2;
  ctx.fillRect(-16, -10, 32, 22);
  ctx.strokeRect(-16, -10, 32, 22);
  ctx.fillStyle = glowColor;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(-11, 9, 22, 4);
  ctx.restore();
}

function drawStageDeck(ctx, t, parryActive) {
  const floorHeight = STAGE_HEIGHT - GROUND_Y;

  // Floor surface gradient
  const deckGrad = ctx.createLinearGradient(0, GROUND_Y, 0, STAGE_HEIGHT);
  deckGrad.addColorStop(0, '#22283c');
  deckGrad.addColorStop(0.24, '#161b2a');
  deckGrad.addColorStop(1, '#0a0d15');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, floorHeight);

  // Subtle perspective floor grid lines for crisp spatial distance reading
  ctx.save();
  ctx.strokeStyle = 'rgba(130, 156, 204, 0.16)';
  ctx.lineWidth = 1.5;

  const vanishX = STAGE_WIDTH * 0.5;
  const vanishY = GROUND_Y - 210;
  for (let gx = -120; gx <= STAGE_WIDTH + 120; gx += 100) {
    const dx = gx - vanishX;
    const bottomX = vanishX + dx * 1.48;
    ctx.beginPath();
    ctx.moveTo(gx, GROUND_Y);
    ctx.lineTo(bottomX, STAGE_HEIGHT);
    ctx.stroke();
  }

  // Horizontal depth bands on floor
  const bands = [GROUND_Y + 14, GROUND_Y + 34, GROUND_Y + 62, GROUND_Y + 94];
  for (const by of bands) {
    ctx.beginPath();
    ctx.moveTo(0, by);
    ctx.lineTo(STAGE_WIDTH, by);
    ctx.stroke();
  }

  // Crisp combat ground line
  ctx.strokeStyle = parryActive ? 'rgba(255, 220, 118, 0.85)' : 'rgba(182, 208, 250, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(STAGE_WIDTH, GROUND_Y);
  ctx.stroke();

  // Stage corner boundary markers (STAGE_LEFT & STAGE_RIGHT)
  drawCornerMarker(ctx, STAGE_LEFT, '#22e6ff', 1, t);
  drawCornerMarker(ctx, STAGE_RIGHT, '#ff6e2b', -1, t);

  // Centerline diamond on stage floor
  ctx.fillStyle = 'rgba(255, 214, 120, 0.35)';
  ctx.beginPath();
  ctx.moveTo(STAGE_WIDTH * 0.5, GROUND_Y + 5);
  ctx.lineTo(STAGE_WIDTH * 0.5 + 14, GROUND_Y + 14);
  ctx.lineTo(STAGE_WIDTH * 0.5, GROUND_Y + 23);
  ctx.lineTo(STAGE_WIDTH * 0.5 - 14, GROUND_Y + 14);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawCornerMarker(ctx, x, color, inwardDir, t) {
  const pulse = 0.55 + Math.sin(t * 3.2) * 0.2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = pulse;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, GROUND_Y - 12);
  ctx.lineTo(x, GROUND_Y + 16);
  ctx.lineTo(x + inwardDir * 16, GROUND_Y + 16);
  ctx.stroke();

  // Warning chevron strip outside playable edge
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.14;
  if (inwardDir > 0) {
    ctx.fillRect(0, GROUND_Y, STAGE_LEFT, 12);
  } else {
    ctx.fillRect(STAGE_RIGHT, GROUND_Y, STAGE_WIDTH - STAGE_RIGHT, 12);
  }
  ctx.restore();
}

function drawDustMotes(ctx, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(235, 240, 255, 0.24)';
  for (const m of DUST_MOTES) {
    const x = (m.x + t * m.speed) % STAGE_WIDTH;
    const y = m.y + Math.sin(t * 1.4 + m.phase) * 9;
    ctx.beginPath();
    ctx.arc(x, y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
