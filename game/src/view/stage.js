// Rooftop Projection Soundstage ("REEL 09") background and floor renderer.
// Atmospheric nocturnal cinema aesthetic with layered parallax skyline, spotlights, and reflective deck.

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
  { x: 0, w: 94, h: 270, spire: false, neon: '#22e6ff', windows: 3 },
  { x: 90, w: 76, h: 335, spire: true, neon: null, windows: 2 },
  { x: 164, w: 122, h: 230, spire: false, neon: '#22e6ff', windows: 4 },
  { x: 282, w: 92, h: 356, spire: false, neon: null, windows: 3 },
  { x: 372, w: 112, h: 285, spire: true, neon: '#ffd452', windows: 3 },
  { x: 488, w: 98, h: 235, spire: false, neon: null, windows: 3 },
  { x: 588, w: 120, h: 340, spire: false, neon: null, windows: 4 },
  { x: 710, w: 84, h: 295, spire: true, neon: '#ff6e2b', windows: 2 },
  { x: 796, w: 128, h: 258, spire: false, neon: null, windows: 4 },
  { x: 926, w: 96, h: 365, spire: false, neon: '#ff6e2b', windows: 3 },
  { x: 1024, w: 118, h: 278, spire: true, neon: null, windows: 3 },
  { x: 1144, w: 140, h: 312, spire: false, neon: '#ff6e2b', windows: 4 },
];

const MID_STRUCTURES = [
  { x: 28, w: 168, h: 210, accent: '#22e6ff' },
  { x: 232, w: 136, h: 164, accent: '#3c5580' },
  { x: 424, w: 184, h: 178, accent: '#3c5580' },
  { x: 676, w: 192, h: 188, accent: '#3c5580' },
  { x: 912, w: 148, h: 166, accent: '#3c5580' },
  { x: 1090, w: 166, h: 216, accent: '#ff6e2b' },
];

const DUST_MOTES = Array.from({ length: 34 }, (_, i) => ({
  x: ((i * 197 + 43) % 1240) + 20,
  y: ((i * 131 + 79) % 485) + 95,
  r: 1.0 + (i % 3) * 0.75,
  speed: 6 + (i % 5) * 3.5,
  phase: i * 1.17,
  warm: i % 2 === 1,
}));

export function drawStage(ctx, t, options = {}) {
  const { parryActive = false, dangerPulse = 0 } = options;

  drawSkyAndApertureMoon(ctx, t, parryActive, dangerPulse);
  drawSkyline(ctx, t, parryActive);
  drawProjectorBeams(ctx, t, parryActive);
  drawOverheadTruss(ctx, t);
  drawFloodlightStanchions(ctx, t, parryActive);
  drawStageDeck(ctx, t, parryActive);
  drawDustMotes(ctx, t);
}

function drawSkyAndApertureMoon(ctx, t, parryActive, dangerPulse) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  if (parryActive) {
    skyGrad.addColorStop(0, '#06080f');
    skyGrad.addColorStop(0.55, '#131624');
    skyGrad.addColorStop(1, '#261e2a');
  } else {
    skyGrad.addColorStop(0, '#070a14');
    skyGrad.addColorStop(0.52, '#131a30');
    skyGrad.addColorStop(0.84, '#231e36');
    skyGrad.addColorStop(1, '#312136');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, STAGE_WIDTH, GROUND_Y);

  // Subtle horizon atmospheric dusk glow (gives depth behind silhouettes)
  const horizonBand = ctx.createLinearGradient(0, GROUND_Y - 220, 0, GROUND_Y);
  horizonBand.addColorStop(0, 'rgba(218, 96, 76, 0)');
  horizonBand.addColorStop(1, `rgba(226, 108, 78, ${0.18 + dangerPulse * 0.1})`);
  ctx.fillStyle = horizonBand;
  ctx.fillRect(0, GROUND_Y - 220, STAGE_WIDTH, 220);

  // Stylized projection aperture orb centered behind skyline
  const orbX = STAGE_WIDTH * 0.5;
  const orbY = 304;
  const orbGlow = ctx.createRadialGradient(orbX, orbY, 24, orbX, orbY, 340);
  const redBoost = dangerPulse * 0.12;
  orbGlow.addColorStop(0, `rgba(255, 184, 126, ${0.28 + redBoost})`);
  orbGlow.addColorStop(0.42, `rgba(214, 88, 76, ${0.15 + redBoost * 0.6})`);
  orbGlow.addColorStop(1, 'rgba(18, 22, 40, 0)');
  ctx.fillStyle = orbGlow;
  ctx.fillRect(0, 0, STAGE_WIDTH, GROUND_Y);

  // Graphic film-aperture disc & rotating cinema reel ring
  ctx.save();
  ctx.translate(orbX, orbY);
  const discGrad = ctx.createLinearGradient(0, -112, 0, 112);
  discGrad.addColorStop(0, 'rgba(255, 222, 176, 0.22)');
  discGrad.addColorStop(1, 'rgba(228, 118, 86, 0.08)');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 112, 0, Math.PI * 2);
  ctx.fill();

  // Horizontal scan-stripe cuts across lower orb for graphic cinema look
  ctx.fillStyle = 'rgba(19, 24, 44, 0.42)';
  for (let sy = 26; sy <= 98; sy += 16) {
    ctx.fillRect(-114, sy, 228, 4);
  }

  ctx.strokeStyle = 'rgba(255, 218, 152, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 130, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 218, 152, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 154, 0, Math.PI * 2);
  ctx.stroke();

  // Rotating reel sprocket ticks
  ctx.rotate(t * 0.08);
  ctx.strokeStyle = 'rgba(255, 214, 150, 0.2)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 134, Math.sin(a) * 134);
    ctx.lineTo(Math.cos(a) * 146, Math.sin(a) * 146);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSkyline(ctx, t, parryActive) {
  // Distant nocturnal skyscraper layer with subtle neon roof trims and dim lit windows
  for (const b of FAR_BUILDINGS) {
    const topY = GROUND_Y - b.h;
    ctx.fillStyle = STAGE_COLORS.farCity;
    ctx.fillRect(b.x, topY, b.w, b.h);

    // Subtle rim roof highlight
    ctx.fillStyle = 'rgba(128, 154, 206, 0.14)';
    ctx.fillRect(b.x, topY, b.w, 2);

    // Distant abstract neon rooftop accent bar
    if (b.neon && !parryActive) {
      ctx.fillStyle = b.neon;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(b.x + 12, topY + 10, b.w - 24, 3);
      ctx.globalAlpha = 1;
    }

    // Subtle warm/cool high-rise window flecks above combat plane
    const cols = b.windows;
    for (let r = 0; r < 6; r++) {
      const wy = topY + 26 + r * 24;
      if (wy > GROUND_Y - 170) break;
      for (let c = 0; c < cols; c++) {
        if ((b.x + r * 7 + c * 13) % 5 === 0) {
          ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(130, 218, 255, 0.16)' : 'rgba(255, 198, 130, 0.16)';
          ctx.fillRect(b.x + 12 + c * ((b.w - 24) / cols), wy, 10, 4);
        }
      }
    }

    if (b.spire) {
      ctx.fillStyle = STAGE_COLORS.farCity;
      ctx.fillRect(b.x + b.w * 0.5 - 2, topY - 40, 4, 40);
      const blink = Math.sin(t * 2.4 + b.x * 0.02) > 0.35;
      if (blink) {
        ctx.fillStyle = 'rgba(255, 86, 86, 0.65)';
        ctx.beginPath();
        ctx.arc(b.x + b.w * 0.5, topY - 42, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Far-left & far-right iconic cinema film-reel water tower / soundstage silhouettes
  drawRooftopReelTower(ctx, 132, GROUND_Y - 224, '#22e6ff', t, parryActive);
  drawRooftopReelTower(ctx, STAGE_WIDTH - 132, GROUND_Y - 224, '#ff6e2b', -t, parryActive);

  // Midground soundstage rooftop structures (low contrast behind fighter plane)
  for (const s of MID_STRUCTURES) {
    const topY = GROUND_Y - s.h;
    ctx.fillStyle = STAGE_COLORS.midCity;
    ctx.fillRect(s.x, topY, s.w, s.h);

    ctx.fillStyle = s.accent;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(s.x, topY, s.w, 2.5);
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(130, 168, 220, 0.06)';
    for (let row = 0; row < 4; row++) {
      const wy = topY + 22 + row * 28;
      if (wy < GROUND_Y - 34) {
        ctx.fillRect(s.x + 14, wy, s.w - 28, 4);
      }
    }
  }

  // Dark matte rooftop perimeter barrier behind combat plane (guarantees crisp figure-ground contrast!)
  const wallY = GROUND_Y - 128;
  ctx.fillStyle = 'rgba(10, 13, 22, 0.78)';
  ctx.fillRect(STAGE_LEFT - 14, wallY, STAGE_RIGHT - STAGE_LEFT + 28, 128);

  // Subtle metallic safety rail separating backdrop from combat stage
  ctx.strokeStyle = 'rgba(102, 130, 182, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, wallY);
  ctx.lineTo(STAGE_WIDTH, wallY);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(102, 130, 182, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, wallY + 42);
  ctx.lineTo(STAGE_WIDTH, wallY + 42);
  ctx.stroke();

  // Railing stanchions
  ctx.strokeStyle = 'rgba(42, 54, 80, 0.78)';
  ctx.lineWidth = 3;
  for (let rx = 40; rx <= STAGE_WIDTH - 40; rx += 80) {
    ctx.beginPath();
    ctx.moveTo(rx, wallY);
    ctx.lineTo(rx, GROUND_Y);
    ctx.stroke();
  }
}

function drawRooftopReelTower(ctx, cx, cy, accent, t, parryActive) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(34, 44, 70, 0.85)';
  ctx.lineWidth = 3;
  // Support struts
  ctx.beginPath();
  ctx.moveTo(-24, 58);
  ctx.lineTo(-10, 0);
  ctx.moveTo(24, 58);
  ctx.lineTo(10, 0);
  ctx.moveTo(-18, 30);
  ctx.lineTo(18, 30);
  ctx.stroke();

  // Giant rotating cinema reel silhouette
  ctx.rotate(t * 0.22);
  ctx.fillStyle = '#0e1322';
  ctx.strokeStyle = parryActive ? 'rgba(255, 214, 102, 0.35)' : `${accent}44`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Reel cutouts
  ctx.fillStyle = '#172038';
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 16, Math.sin(a) * 16, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawProjectorBeams(ctx, t, parryActive) {
  ctx.save();
  const swayLeft = Math.sin(t * 0.45) * 44;
  const swayRight = Math.cos(t * 0.38) * 44;
  const beamAlpha = parryActive ? 0.045 : 0.095;

  // Left cool cyan stage beam
  const g1 = ctx.createLinearGradient(140, 0, 440 + swayLeft, GROUND_Y);
  g1.addColorStop(0, `rgba(46, 224, 255, ${beamAlpha * 1.45})`);
  g1.addColorStop(1, 'rgba(46, 224, 255, 0)');
  ctx.fillStyle = g1;
  ctx.beginPath();
  ctx.moveTo(108, 0);
  ctx.lineTo(176, 0);
  ctx.lineTo(548 + swayLeft, GROUND_Y);
  ctx.lineTo(286 + swayLeft, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // Right warm amber stage beam
  const g2 = ctx.createLinearGradient(1140, 0, 840 + swayRight, GROUND_Y);
  g2.addColorStop(0, `rgba(255, 134, 62, ${beamAlpha * 1.45})`);
  g2.addColorStop(1, 'rgba(255, 134, 62, 0)');
  ctx.fillStyle = g2;
  ctx.beginPath();
  ctx.moveTo(1104, 0);
  ctx.lineTo(1172, 0);
  ctx.lineTo(994 + swayRight, GROUND_Y);
  ctx.lineTo(732 + swayRight, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawOverheadTruss(ctx, t) {
  ctx.save();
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
  ctx.globalAlpha = 0.6;
  ctx.fillRect(-11, 9, 22, 4);
  ctx.restore();
}

function drawFloodlightStanchions(ctx, t, parryActive) {
  // Grounded corner stage lamp posts outside playable bounds (frames the rooftop arena cleanly)
  const pulse = parryActive ? 0.35 : 0.72 + Math.sin(t * 2.5) * 0.1;
  drawCornerLamp(ctx, 28, '#22e6ff', 1, pulse);
  drawCornerLamp(ctx, STAGE_WIDTH - 28, '#ff6e2b', -1, pulse);
}

function drawCornerLamp(ctx, x, color, dir, alpha) {
  ctx.save();
  ctx.fillStyle = '#121828';
  ctx.strokeStyle = '#2b3550';
  ctx.lineWidth = 2;
  ctx.fillRect(x - 6, GROUND_Y - 148, 12, 148);
  ctx.strokeRect(x - 6, GROUND_Y - 148, 12, 148);

  // Lamp housing
  ctx.fillStyle = '#1c243a';
  ctx.fillRect(x - 10, GROUND_Y - 162, 20, 18);
  ctx.strokeRect(x - 10, GROUND_Y - 162, 20, 18);

  // Glowing strip facing inward
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.fillRect(dir > 0 ? x + 6 : x - 10, GROUND_Y - 158, 4, 10);

  // Soft floor pool glow under lamp
  const pool = ctx.createRadialGradient(x + dir * 24, GROUND_Y + 6, 4, x + dir * 24, GROUND_Y + 6, 86);
  pool.addColorStop(0, `${color}36`);
  pool.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(x - 86, GROUND_Y - 16, 172, 48);
  ctx.restore();
}

function drawStageDeck(ctx, t, parryActive) {
  const floorHeight = STAGE_HEIGHT - GROUND_Y;

  // Polished dark soundstage deck gradient
  const deckGrad = ctx.createLinearGradient(0, GROUND_Y, 0, STAGE_HEIGHT);
  deckGrad.addColorStop(0, '#252d44');
  deckGrad.addColorStop(0.22, '#171c2d');
  deckGrad.addColorStop(1, '#090c14');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, floorHeight);

  // Subtle colored specular deck reflections from the two overhead beams
  if (!parryActive) {
    const leftPool = ctx.createRadialGradient(410, GROUND_Y + 20, 12, 410, GROUND_Y + 20, 210);
    leftPool.addColorStop(0, 'rgba(34, 230, 255, 0.12)');
    leftPool.addColorStop(1, 'rgba(34, 230, 255, 0)');
    ctx.fillStyle = leftPool;
    ctx.fillRect(180, GROUND_Y, 460, floorHeight);

    const rightPool = ctx.createRadialGradient(870, GROUND_Y + 20, 12, 870, GROUND_Y + 20, 210);
    rightPool.addColorStop(0, 'rgba(255, 110, 43, 0.12)');
    rightPool.addColorStop(1, 'rgba(255, 110, 43, 0)');
    ctx.fillStyle = rightPool;
    ctx.fillRect(640, GROUND_Y, 460, floorHeight);
  }

  // Crisp perspective floor grid for spatial distance reading
  ctx.save();
  ctx.strokeStyle = 'rgba(136, 164, 214, 0.17)';
  ctx.lineWidth = 1.5;

  const vanishX = STAGE_WIDTH * 0.5;
  for (let gx = -120; gx <= STAGE_WIDTH + 120; gx += 100) {
    const dx = gx - vanishX;
    const bottomX = vanishX + dx * 1.48;
    ctx.beginPath();
    ctx.moveTo(gx, GROUND_Y);
    ctx.lineTo(bottomX, STAGE_HEIGHT);
    ctx.stroke();
  }

  const bands = [GROUND_Y + 14, GROUND_Y + 34, GROUND_Y + 62, GROUND_Y + 94];
  for (const by of bands) {
    ctx.beginPath();
    ctx.moveTo(0, by);
    ctx.lineTo(STAGE_WIDTH, by);
    ctx.stroke();
  }

  // Crisp combat ground line
  ctx.strokeStyle = parryActive ? 'rgba(255, 224, 122, 0.9)' : 'rgba(190, 216, 255, 0.6)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(STAGE_WIDTH, GROUND_Y);
  ctx.stroke();

  // Stage corner boundary markers
  drawCornerMarker(ctx, STAGE_LEFT, '#22e6ff', 1, t);
  drawCornerMarker(ctx, STAGE_RIGHT, '#ff6e2b', -1, t);

  // Centerline diamond + subtle deck stencil (safely below feet, never overlapping HUD or fighters!)
  ctx.fillStyle = 'rgba(255, 214, 120, 0.42)';
  ctx.beginPath();
  ctx.moveTo(STAGE_WIDTH * 0.5, GROUND_Y + 5);
  ctx.lineTo(STAGE_WIDTH * 0.5 + 14, GROUND_Y + 14);
  ctx.lineTo(STAGE_WIDTH * 0.5, GROUND_Y + 23);
  ctx.lineTo(STAGE_WIDTH * 0.5 - 14, GROUND_Y + 14);
  ctx.closePath();
  ctx.fill();

  if (!parryActive) {
    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(170, 192, 228, 0.22)';
    ctx.textAlign = 'center';
    ctx.fillText('REEL 09  //  PROJECTION DECK', STAGE_WIDTH * 0.5, GROUND_Y + 46);
  }

  ctx.restore();
}

function drawCornerMarker(ctx, x, color, inwardDir, t) {
  const pulse = 0.6 + Math.sin(t * 3.2) * 0.2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = pulse;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, GROUND_Y - 12);
  ctx.lineTo(x, GROUND_Y + 16);
  ctx.lineTo(x + inwardDir * 16, GROUND_Y + 16);
  ctx.stroke();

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
  for (const m of DUST_MOTES) {
    const x = (m.x + t * m.speed) % STAGE_WIDTH;
    const y = m.y + Math.sin(t * 1.4 + m.phase) * 9;
    ctx.fillStyle = m.warm ? 'rgba(255, 212, 168, 0.22)' : 'rgba(182, 238, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
