// Title, Fighter Select, Result, and Pause screens for LAST FRAME.
// Designed for instant 2P clarity, keyboard + mouse affordance, and high-impact composition.

import {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  GROUND_Y,
  STAGE_COLORS,
  FIGHTER_PROFILES,
  FONT_DISPLAY,
  FONT_UI,
  FONT_MONO,
  getFighterProfile,
  drawSkewedRect,
  drawRoundedRect,
} from './palette.js';
import { drawStage } from './stage.js';
import { drawFighter, drawFighterPortrait } from './fighter.js';

function normalizeButtons(ui, fallback) {
  if (ui && Array.isArray(ui.buttons) && ui.buttons.length > 0) {
    return ui.buttons.map((b, index) => ({
      id: b.id || `btn_${index}`,
      label: b.label || b.text || String(b.id || `OPTION ${index + 1}`),
      rect: { x: b.x, y: b.y, w: b.w, h: b.h },
      index,
    }));
  }
  const list = ui && Array.isArray(ui.options) && ui.options.length > 0 ? ui.options : fallback;
  return list.map((item, index) => {
    if (typeof item === 'string') {
      return { id: item.toLowerCase().replace(/\s+/g, '_'), label: item, rect: null, index };
    }
    return {
      id: item.id || `opt_${index}`,
      label: item.label || item.text || String(item.id || `OPTION ${index + 1}`),
      rect: item.rect || null,
      index,
    };
  });
}

function isButtonHighlighted(opt, idx, ui) {
  if (!ui) return idx === 0;
  if (typeof ui.hover === 'string' && ui.hover === opt.id) return true;
  if (typeof ui.hover === 'number' && ui.hover === idx) return true;
  if (typeof ui.cursor === 'number') return ui.cursor === idx;
  return !ui.hover && idx === 0;
}

// ============================================================================
// TITLE SCREEN
// ============================================================================
export function drawTitleScreen(ctx, ui, t) {
  drawStage(ctx, t, { parryActive: false });

  // Atmospheric dark gradient veil for clean title typography contrast
  const veil = ctx.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
  veil.addColorStop(0, 'rgba(6, 9, 17, 0.78)');
  veil.addColorStop(0.5, 'rgba(9, 13, 24, 0.42)');
  veil.addColorStop(1, 'rgba(6, 9, 17, 0.88)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

  // Diagonal cyan/vermilion face-off energy accents behind fighters
  ctx.save();
  ctx.fillStyle = 'rgba(34, 230, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(540, 0);
  ctx.lineTo(410, STAGE_HEIGHT);
  ctx.lineTo(0, STAGE_HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 94, 43, 0.08)';
  ctx.beginPath();
  ctx.moveTo(740, 0);
  ctx.lineTo(STAGE_WIDTH, 0);
  ctx.lineTo(STAGE_WIDTH, STAGE_HEIGHT);
  ctx.lineTo(870, STAGE_HEIGHT);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Live animated hero showcase of both fighters facing off!
  drawFighter(
    ctx,
    {
      id: 'kestrel',
      index: 0,
      x: 245,
      y: GROUND_Y - 12,
      facing: 1,
      onGround: true,
      state: 'idle',
      stateFrame: Math.floor(t * 60),
    },
    t
  );
  drawFighter(
    ctx,
    {
      id: 'anvil',
      index: 1,
      x: STAGE_WIDTH - 245,
      y: GROUND_Y - 12,
      facing: -1,
      onGround: true,
      state: 'idle',
      stateFrame: Math.floor(t * 60),
    },
    t
  );

  // Top 35mm cinema sprocket header accent
  drawFilmSprocketBand(ctx, 18, 0.36);

  // Main Logo Block
  const cx = STAGE_WIDTH * 0.5;
  ctx.save();
  ctx.translate(cx, 152);

  // Glowing framing aperture brackets
  ctx.strokeStyle = STAGE_COLORS.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-290, -48);
  ctx.lineTo(-318, -48);
  ctx.lineTo(-318, 48);
  ctx.lineTo(-290, 48);
  ctx.moveTo(290, -48);
  ctx.lineTo(318, -48);
  ctx.lineTo(318, 48);
  ctx.lineTo(290, 48);
  ctx.stroke();

  // Subtitle over title
  ctx.font = `700 14px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = STAGE_COLORS.gold;
  ctx.fillText('LOCAL 2-PLAYER DUEL  //  6-FRAME PERFECT PARRY', 0, -54);

  // Split-color stylized LAST FRAME wordmark
  ctx.font = `900 84px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = STAGE_COLORS.ink;
  ctx.lineWidth = 10;
  ctx.strokeText('LAST FRAME', 0, 2);

  const logoGrad = ctx.createLinearGradient(-250, -34, 250, 34);
  logoGrad.addColorStop(0, '#72f6ff');
  logoGrad.addColorStop(0.48, '#f8fbff');
  logoGrad.addColorStop(0.54, '#ffd452');
  logoGrad.addColorStop(1, '#ff6a33');
  ctx.fillStyle = logoGrad;
  ctx.fillText('LAST FRAME', 0, 2);

  // Tagline ribbon
  ctx.font = `700 15px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(225, 236, 255, 0.84)';
  ctx.fillText('KESTREL  vs  ANVIL   •   FIRST TO 2 ROUNDS', 0, 56);
  ctx.restore();

  // Interactive Menu Buttons (aligned with ui.buttons hitboxes when provided)
  const buttons = normalizeButtons(ui, ['FIGHT']);
  const btnW = 300;
  const btnH = 60;
  const defaultStartY = 486;
  const gap = 16;

  let lowestBtnBottom = defaultStartY;
  buttons.forEach((opt, idx) => {
    const bx = opt.rect ? opt.rect.x : cx - btnW * 0.5;
    const by = opt.rect ? opt.rect.y : defaultStartY + idx * (btnH + gap);
    const bw = opt.rect ? opt.rect.w : btnW;
    const bh = opt.rect ? opt.rect.h : btnH;
    lowestBtnBottom = Math.max(lowestBtnBottom, by + bh);
    drawMenuButton(ctx, bx, by, bw, bh, opt.label, isButtonHighlighted(opt, idx, ui), t);
  });

  // Start prompt pulse positioned cleanly above button (never colliding with control cards)
  ctx.save();
  const promptAlpha = 0.68 + Math.sin(t * 4.5) * 0.28;
  ctx.font = `700 13px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(255, 214, 102, ${promptAlpha})`;
  const promptY = buttons[0] && buttons[0].rect ? buttons[0].rect.y - 22 : lowestBtnBottom + 18;
  ctx.fillText('PRESS ENTER / SPACE OR CLICK TO BEGIN', cx, promptY);
  ctx.restore();

  // Dual Controls Reference Cards at bottom (instant clarity for players & judges!)
  drawControlCard(ctx, 44, STAGE_HEIGHT - 122, 560, 96, 'PLAYER 1 — KESTREL', FIGHTER_PROFILES.kestrel.accent, [
    'MOVE: A/D   JUMP: W   BLOCK/PARRY: S   THROW: F+G',
    'LIGHT: F (Fast)   HEAVY: G (Long)   SPECIAL: H (Meter)',
  ]);
  drawControlCard(ctx, STAGE_WIDTH - 604, STAGE_HEIGHT - 122, 560, 96, 'PLAYER 2 — ANVIL', FIGHTER_PROFILES.anvil.accent, [
    'MOVE: ←/→   JUMP: ↑   BLOCK/PARRY: ↓   THROW: K+L',
    'LIGHT: K / Num1   HEAVY: L / Num2   SPECIAL: ; / Num3',
  ]);
}

// ============================================================================
// FIGHTER SELECT SCREEN
// ============================================================================
export function drawSelectScreen(ctx, ui, t) {
  drawStage(ctx, t, { parryActive: false });
  ctx.fillStyle = 'rgba(7, 10, 18, 0.82)';
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  drawFilmSprocketBand(ctx, 14, 0.32);

  const cx = STAGE_WIDTH * 0.5;

  // Header
  ctx.save();
  ctx.font = `900 44px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = STAGE_COLORS.ivory;
  ctx.fillText('MATCHUP BRIEFING', cx, 78);
  ctx.font = `700 14px ${FONT_MONO}`;
  ctx.fillStyle = STAGE_COLORS.gold;
  ctx.fillText('TWO DISTINCT ARCHETYPES  //  TAP BLOCK IN FINAL 6 FRAMES TO PARRY', cx, 110);
  ctx.restore();

  const roster = ui && Array.isArray(ui.fighters) && ui.fighters.length > 0 ? ui.fighters : [FIGHTER_PROFILES.kestrel, FIGHTER_PROFILES.anvil];
  const pick0 = ui && Array.isArray(ui.picks) ? roster[ui.picks[0] % roster.length] : ui && ui.p1 ? ui.p1 : 'kestrel';
  const pick1 = ui && Array.isArray(ui.picks) ? roster[ui.picks[1] % roster.length] : ui && ui.p2 ? ui.p2 : 'anvil';
  const ready0 = Boolean(ui && Array.isArray(ui.ready) && ui.ready[0]);
  const ready1 = Boolean(ui && Array.isArray(ui.ready) && ui.ready[1]);

  const p1Profile = getFighterProfile(pick0, 0);
  const p2Profile = getFighterProfile(pick1, 1);

  drawFighterCard(ctx, 76, 146, 510, 424, 'PLAYER 1', p1Profile, 1, t, ready0, 'A / D SWITCH  •  F LOCK  •  G UNLOCK', pick0);
  drawFighterCard(ctx, STAGE_WIDTH - 586, 146, 510, 424, 'PLAYER 2', p2Profile, -1, t, ready1, '← / → SWITCH  •  K LOCK  •  L UNLOCK', pick1);

  // Center VS Emblem
  ctx.save();
  ctx.translate(cx, 356);
  ctx.fillStyle = '#090c14';
  ctx.strokeStyle = STAGE_COLORS.gold;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(44, 0);
  ctx.lineTo(0, 48);
  ctx.lineTo(-44, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.font = `900 34px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = STAGE_COLORS.gold;
  ctx.fillText('VS', 0, 2);
  ctx.restore();

  // Action buttons at bottom (matching app.js ui.buttons)
  const buttons = normalizeButtons(ui, ['READY']);
  const btnW = 280;
  const btnH = 56;
  const totalW = buttons.length * btnW + (buttons.length - 1) * 24;
  const startX = cx - totalW * 0.5;
  const btnY = 608;

  buttons.forEach((opt, idx) => {
    const bx = opt.rect ? opt.rect.x : startX + idx * (btnW + 24);
    const by = opt.rect ? opt.rect.y : btnY;
    const bw = opt.rect ? opt.rect.w : btnW;
    const bh = opt.rect ? opt.rect.h : btnH;
    drawMenuButton(ctx, bx, by, bw, bh, opt.label, isButtonHighlighted(opt, idx, ui), t);
  });
}

function drawFighterCard(ctx, x, y, w, h, tag, profile, facing, t, isReady = false, hintText = '', fighterData = null) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(13, 18, 32, 0.92)';
  ctx.fill();
  ctx.strokeStyle = isReady ? STAGE_COLORS.gold : profile.accent;
  ctx.lineWidth = isReady ? 3.5 : 2.5;
  ctx.stroke();

  // Top header ribbon
  ctx.fillStyle = isReady ? 'rgba(255, 212, 82, 0.2)' : `${profile.accent}24`;
  ctx.fillRect(x + 2, y + 2, w - 4, 66);

  // Portrait
  drawFighterPortrait(ctx, profile, x + 52, y + 54, 64, facing, false);
  ctx.strokeStyle = profile.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 20, y + 22, 64, 64);

  // Name & Archetype
  ctx.textAlign = 'left';
  ctx.font = `700 12px ${FONT_MONO}`;
  ctx.fillStyle = profile.accent;
  ctx.fillText(`${tag}  //  ${profile.archetype}`, x + 100, y + 32);

  ctx.font = `900 32px ${FONT_DISPLAY}`;
  ctx.fillStyle = STAGE_COLORS.ivory;
  ctx.fillText(profile.name, x + 100, y + 66);

  // Ready status pill in top-right of card
  ctx.save();
  const badgeW = 92;
  const badgeH = 26;
  const badgeX = x + w - badgeW - 18;
  const badgeY = y + 22;
  ctx.fillStyle = isReady ? STAGE_COLORS.gold : 'rgba(20, 28, 46, 0.9)';
  ctx.strokeStyle = isReady ? '#fff9d6' : 'rgba(170, 192, 228, 0.45)';
  ctx.lineWidth = 1.8;
  ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
  ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);
  ctx.font = `800 12px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isReady ? STAGE_COLORS.ink : 'rgba(200, 214, 240, 0.8)';
  ctx.fillText(isReady ? 'LOCKED IN' : 'SELECTING', badgeX + badgeW * 0.5, badgeY + badgeH * 0.5);
  ctx.restore();

  // Live Fighter Preview on mini pedestal
  const previewX = x + w - 122;
  const previewY = y + 296;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.beginPath();
  ctx.ellipse(previewX, previewY + 4, 64, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  drawFighter(
    ctx,
    {
      id: profile.id,
      index: profile.id === 'anvil' ? 1 : 0,
      x: previewX,
      y: previewY,
      facing,
      onGround: true,
      state: 'idle',
      stateFrame: Math.floor(t * 60),
    },
    t
  );

  // Stat bars
  const stats = [
    ['SPEED', profile.stats.speed],
    ['REACH', profile.stats.reach],
    ['POWER', profile.stats.power],
  ];
  let sy = y + 122;
  for (const [label, val] of stats) {
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(210, 224, 248, 0.82)';
    ctx.fillText(label, x + 24, sy);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(x + 92, sy - 10, 160, 10);
    ctx.fillStyle = profile.accent;
    ctx.fillRect(x + 92, sy - 10, 160 * (val / 100), 10);
    sy += 28;
  }

  // Move list box
  ctx.fillStyle = 'rgba(7, 10, 18, 0.72)';
  ctx.fillRect(x + 22, y + 216, 250, 178);
  ctx.strokeStyle = 'rgba(180, 204, 242, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 22, y + 216, 250, 178);

  ctx.font = `700 12px ${FONT_MONO}`;
  ctx.fillStyle = STAGE_COLORS.gold;
  ctx.fillText('SIGNATURE MOVES', x + 34, y + 236);

  const mData = fighterData && fighterData.moves ? fighterData.moves : null;
  const lightDesc = mData && mData.light
    ? `${mData.light.startup}f startup • ${mData.light.reach}px reach`
    : 'Fast • Short reach';
  const heavyDesc = mData && mData.heavy
    ? `${mData.heavy.startup}f startup • ${mData.heavy.reach}px reach`
    : 'Heavy • Long reach';
  const specialDesc = mData && mData.special
    ? `${mData.special.startup}f • ${mData.special.cost || 45} meter • ${mData.special.lunge ? 'Dash lunge' : `${mData.special.reach}px`}`
    : 'Uses Meter';
  const throwDesc = mData && mData.throw
    ? `${mData.throw.startup}f • ${mData.throw.reach}px • Guard Break`
    : '5f • Guard Break (F+G / K+L)';

  const moves = [
    ['LIGHT', profile.moves.light, lightDesc, profile.accentBright],
    ['HEAVY', profile.moves.heavy, heavyDesc, profile.accentBright],
    ['SPECIAL', profile.moves.special, specialDesc, profile.accentBright],
    ['THROW', profile.moves.throw || 'GUARD THROW', throwDesc, STAGE_COLORS.throwCore],
  ];
  let my = y + 260;
  for (const [slot, name, desc, color] of moves) {
    ctx.font = `800 12px ${FONT_UI}`;
    ctx.fillStyle = color;
    ctx.fillText(`${slot}: ${name}`, x + 34, my);
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(195, 210, 238, 0.75)';
    ctx.fillText(desc, x + 34, my + 14);
    my += 34;
  }

  if (hintText) {
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(205, 220, 248, 0.72)';
    ctx.fillText(hintText, x + 22, y + h - 14);
  }

  ctx.restore();
}

// ============================================================================
// RESULT SCREEN (VICTORY / DRAW / REMATCH)
// ============================================================================
export function drawResultScreen(ctx, match, ui, t) {
  // Show the actual arena & final fighter poses behind a dramatic dark cinema veil
  drawStage(ctx, t, { parryActive: false });
  if (match && Array.isArray(match.fighters)) {
    for (const f of match.fighters) {
      drawFighter(ctx, f, t);
    }
  }

  ctx.fillStyle = 'rgba(7, 10, 18, 0.78)';
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  drawFilmSprocketBand(ctx, 18, 0.5);

  const cx = STAGE_WIDTH * 0.5;
  // IMPORTANT: null/undefined matchWinner means a tied match (DRAW), never Player 1!
  const rawWinner = match ? match.matchWinner : null;
  const winnerIdx = rawWinner === 0 || rawWinner === 1 ? rawWinner : -1;
  const isDraw = winnerIdx === -1;
  const f0 = match && match.fighters ? match.fighters[0] : null;
  const f1 = match && match.fighters ? match.fighters[1] : null;
  const p0 = getFighterProfile(f0, 0);
  const p1 = getFighterProfile(f1, 1);
  const winnerFighter = !isDraw && match && match.fighters ? match.fighters[winnerIdx] : null;
  const winnerProfile = !isDraw ? (winnerIdx === 0 ? p0 : p1) : p0;
  const wins = (match && match.wins) || [0, 0];

  // Center Victory / Draw Card
  ctx.save();
  drawRoundedRect(ctx, cx - 360, 108, 720, 356, 12);
  ctx.fillStyle = 'rgba(12, 16, 28, 0.94)';
  ctx.fill();
  ctx.strokeStyle = isDraw ? STAGE_COLORS.gold : winnerProfile.accent;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Winner Portrait or Twin Draw Portraits
  if (!isDraw) {
    drawFighterPortrait(ctx, winnerProfile, cx, 212, 118, 1, false);
    ctx.strokeStyle = winnerProfile.accent;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(cx - 59, 153, 118, 118);
  } else {
    drawFighterPortrait(ctx, p0, cx - 96, 212, 102, 1, false);
    ctx.strokeStyle = p0.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - 147, 161, 102, 102);

    drawFighterPortrait(ctx, p1, cx + 96, 212, 102, -1, false);
    ctx.strokeStyle = p1.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(cx + 45, 161, 102, 102);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 32px ${FONT_DISPLAY}`;
    ctx.fillStyle = STAGE_COLORS.gold;
    ctx.fillText('=', cx, 212);
    ctx.textBaseline = 'alphabetic';
  }

  // Victory / Draw Heading
  ctx.textAlign = 'center';
  ctx.font = `700 14px ${FONT_MONO}`;
  ctx.fillStyle = STAGE_COLORS.gold;
  ctx.fillText(isDraw ? 'MATCH CONCLUDED  //  EVEN SCORE' : `PLAYER ${winnerIdx + 1} VICTORY`, cx, 134);

  const headline = isDraw
    ? 'MATCH DRAW'
    : `${(winnerFighter && winnerFighter.name ? winnerFighter.name : winnerProfile.name).toUpperCase()} WINS!`;
  ctx.font = `900 58px ${FONT_DISPLAY}`;
  ctx.strokeStyle = STAGE_COLORS.ink;
  ctx.lineWidth = 8;
  ctx.strokeText(headline, cx, 332);
  ctx.fillStyle = isDraw ? STAGE_COLORS.gold : winnerProfile.accentBright;
  ctx.fillText(headline, cx, 332);

  // Round score scoreboard
  const p0Name = f0 && f0.name ? f0.name.toUpperCase() : p0.name;
  const p1Name = f1 && f1.name ? f1.name.toUpperCase() : p1.name;

  ctx.font = `800 22px ${FONT_MONO}`;
  ctx.fillStyle = STAGE_COLORS.ivory;
  ctx.fillText(`${p0Name}   ${wins[0]}  —  ${wins[1]}   ${p1Name}`, cx, 392);

  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(204, 218, 245, 0.72)';
  ctx.fillText('PRESS [R] FOR INSTANT REMATCH  •  ENTER TO CONFIRM', cx, 430);
  ctx.restore();

  // Result buttons (aligned with app.js BUTTONS[SCREEN_RESULT])
  const buttons = normalizeButtons(ui, ['REMATCH [R]', 'TITLE SCREEN']);
  const btnW = 260;
  const btnH = 60;
  const totalW = buttons.length * btnW + (buttons.length - 1) * 40;
  const startX = cx - totalW * 0.5;
  const btnY = 540;

  buttons.forEach((opt, idx) => {
    const bx = opt.rect ? opt.rect.x : startX + idx * (btnW + 40);
    const by = opt.rect ? opt.rect.y : btnY;
    const bw = opt.rect ? opt.rect.w : btnW;
    const bh = opt.rect ? opt.rect.h : btnH;
    drawMenuButton(ctx, bx, by, bw, bh, opt.label, isButtonHighlighted(opt, idx, ui), t);
  });
}

// ============================================================================
// PAUSE OVERLAY
// ============================================================================
export function drawPauseOverlay(ctx, ui, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 9, 17, 0.78)';
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

  const cx = STAGE_WIDTH * 0.5;
  drawRoundedRect(ctx, cx - 240, 170, 480, 360, 12);
  ctx.fillStyle = 'rgba(13, 18, 32, 0.96)';
  ctx.fill();
  ctx.strokeStyle = STAGE_COLORS.gold;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = `900 42px ${FONT_DISPLAY}`;
  ctx.fillStyle = STAGE_COLORS.ivory;
  ctx.fillText('PAUSED', cx, 232);

  const buttons = normalizeButtons(ui, ['RESUME', 'RESTART MATCH', 'TITLE SCREEN']);
  const btnW = 280;
  const btnH = 48;
  buttons.forEach((opt, idx) => {
    const bx = opt.rect ? opt.rect.x : cx - btnW * 0.5;
    const by = opt.rect ? opt.rect.y : 276 + idx * 64;
    const bw = opt.rect ? opt.rect.w : btnW;
    const bh = opt.rect ? opt.rect.h : btnH;
    drawMenuButton(ctx, bx, by, bw, bh, opt.label, isButtonHighlighted(opt, idx, ui), t);
  });

  ctx.font = `700 12px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(205, 220, 245, 0.72)';
  const muteHint = ui && ui.muted ? '[M] UNMUTE' : '[M] MUTE';
  ctx.fillText(`[ESC] RESUME   •   [R] RESTART   •   ${muteHint}`, cx, 496);

  ctx.restore();
}

// ============================================================================
// Shared UI primitives
// ============================================================================
function drawMenuButton(ctx, x, y, w, h, label, active, t) {
  ctx.save();
  const skew = 12;
  drawSkewedRect(ctx, x - skew * 0.5, y, w, h, skew);

  if (active) {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, '#ffd452');
    grad.addColorStop(1, '#ff8d3b');
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(255, 208, 82, 0.45)';
    ctx.shadowBlur = 16;
  } else {
    ctx.fillStyle = 'rgba(16, 22, 38, 0.9)';
  }
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = active ? '#fff9d6' : 'rgba(168, 192, 234, 0.45)';
  ctx.lineWidth = active ? 3 : 2;
  ctx.stroke();

  ctx.font = `900 22px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = active ? STAGE_COLORS.ink : STAGE_COLORS.ivory;
  const pulseOffset = active ? Math.sin(t * 9) * 2 : 0;
  ctx.fillText(label.toUpperCase(), x + w * 0.5 + pulseOffset, y + h * 0.5 + 1);
  ctx.restore();
}

function drawControlCard(ctx, x, y, w, h, title, accent, lines) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(10, 14, 24, 0.88)';
  ctx.fill();
  ctx.strokeStyle = `${accent}88`;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Accent left stripe
  ctx.fillStyle = accent;
  ctx.fillRect(x, y + 10, 5, h - 20);

  ctx.textAlign = 'left';
  ctx.font = `800 14px ${FONT_DISPLAY}`;
  ctx.fillStyle = accent;
  ctx.fillText(title, x + 18, y + 26);

  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(232, 240, 255, 0.9)';
  lines.forEach((line, i) => {
    ctx.fillText(line, x + 18, y + 52 + i * 24);
  });
  ctx.restore();
}

function drawFilmSprocketBand(ctx, h, alpha) {
  ctx.save();
  ctx.fillStyle = `rgba(255, 214, 102, ${alpha})`;
  for (let sx = 18; sx < STAGE_WIDTH - 16; sx += 44) {
    ctx.fillRect(sx, 6, 18, Math.max(4, h - 8));
    ctx.fillRect(sx, STAGE_HEIGHT - h + 2, 18, Math.max(4, h - 8));
  }
  ctx.restore();
}
