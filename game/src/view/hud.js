// High-contrast arcade fighting HUD for LAST FRAME.
// Renders symmetric HP bars with damage trails, portraits, round pips, timer, special meter, and phase banners.

import {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  STAGE_COLORS,
  FONT_DISPLAY,
  FONT_UI,
  FONT_MONO,
  getFighterProfile,
  clamp,
  drawSkewedRect,
} from './palette.js';
import { drawFighterPortrait } from './fighter.js';

export function createHudState() {
  return {
    trailHp: [1, 1],
    lastRound: 1,
    fightBannerTimer: 0,
    roundReason: 'ko',
  };
}

export function drawHud(ctx, match, t, hudState, options = {}) {
  if (!match || !Array.isArray(match.fighters) || match.fighters.length < 2) return;

  const f0 = match.fighters[0];
  const f1 = match.fighters[1];
  const p0 = getFighterProfile(f0, 0);
  const p1 = getFighterProfile(f1, 1);

  const r0 = clamp((f0.hp ?? 100) / (f0.maxHp || 100), 0, 1);
  const r1 = clamp((f1.hp ?? 100) / (f1.maxHp || 100), 0, 1);

  // Reset delayed damage trails cleanly on new round or heal
  if (hudState) {
    if (match.round !== hudState.lastRound || r0 > hudState.trailHp[0]) {
      hudState.trailHp[0] = r0;
    } else {
      hudState.trailHp[0] += (r0 - hudState.trailHp[0]) * 0.08;
    }
    if (match.round !== hudState.lastRound || r1 > hudState.trailHp[1]) {
      hudState.trailHp[1] = r1;
    } else {
      hudState.trailHp[1] += (r1 - hudState.trailHp[1]) * 0.08;
    }
    hudState.lastRound = match.round ?? 1;
    if (hudState.fightBannerTimer > 0) hudState.fightBannerTimer--;
  }

  const trail0 = hudState ? hudState.trailHp[0] : r0;
  const trail1 = hudState ? hudState.trailHp[1] : r1;

  // Top combat bar (P1 left, Timer center, P2 right)
  drawHealthCluster(ctx, {
    side: -1,
    fighter: f0,
    profile: p0,
    hpRatio: r0,
    trailRatio: trail0,
    wins: (match.wins && match.wins[0]) || 0,
    roundsToWin: match.roundsToWin || 2,
    t,
  });

  drawHealthCluster(ctx, {
    side: 1,
    fighter: f1,
    profile: p1,
    hpRatio: r1,
    trailRatio: trail1,
    wins: (match.wins && match.wins[1]) || 0,
    roundsToWin: match.roundsToWin || 2,
    t,
  });

  drawCenterTimer(ctx, match, t);

  // Bottom special meter bars
  drawSpecialMeter(ctx, -1, f0, p0, t);
  drawSpecialMeter(ctx, 1, f1, p1, t);

  // Combo counters
  drawComboCounter(ctx, -1, f0, p0);
  drawComboCounter(ctx, 1, f1, p1);

  // Compact bottom control strip + mute indicator
  drawBottomStrip(ctx, options.muted);

  // Center dramatic phase callouts (ROUND / FIGHT! / K.O.! / WINNER)
  drawPhaseBanner(ctx, match, p0, p1, t, hudState);
}

function drawHealthCluster(ctx, cfg) {
  const { side, fighter, profile, hpRatio, trailRatio, wins, roundsToWin, t } = cfg;
  const isLeft = side < 0;

  const portraitSize = 68;
  const portraitX = isLeft ? 58 : STAGE_WIDTH - 58;
  const portraitY = 58;

  const barW = 446;
  const barH = 30;
  const barY = 34;
  const barX = isLeft ? 104 : STAGE_WIDTH - 104 - barW;
  const skew = isLeft ? -14 : 14;

  // 1. Portrait frame
  ctx.save();
  ctx.fillStyle = '#090c14';
  ctx.strokeStyle = profile.accent;
  ctx.lineWidth = 3;
  ctx.fillRect(portraitX - portraitSize * 0.5 - 3, portraitY - portraitSize * 0.5 - 3, portraitSize + 6, portraitSize + 6);
  drawFighterPortrait(ctx, profile, portraitX, portraitY, portraitSize, isLeft ? 1 : -1, hpRatio < 0.25);
  ctx.strokeRect(portraitX - portraitSize * 0.5 - 3, portraitY - portraitSize * 0.5 - 3, portraitSize + 6, portraitSize + 6);

  // P1 / P2 corner badge on portrait
  ctx.fillStyle = profile.accent;
  ctx.fillRect(isLeft ? portraitX - 37 : portraitX + 9, portraitY - 37, 28, 16);
  ctx.font = `900 11px ${FONT_MONO}`;
  ctx.fillStyle = STAGE_COLORS.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isLeft ? 'P1' : 'P2', isLeft ? portraitX - 23 : portraitX + 23, portraitY - 29);
  ctx.restore();

  // 2. Angled health bar container (drains symmetrically toward center!)
  ctx.save();
  drawSkewedRect(ctx, barX, barY, barW, barH, skew);
  ctx.fillStyle = 'rgba(8, 11, 20, 0.9)';
  ctx.fill();

  ctx.save();
  ctx.clip();

  // Delayed white-gold damage trail
  const trailW = barW * clamp(trailRatio, 0, 1);
  const trailStart = isLeft ? barX + (barW - trailW) : barX;
  ctx.fillStyle = '#ffe599';
  ctx.fillRect(trailStart - 16, barY, trailW + 32, barH);

  // Active health fill
  const fillW = barW * clamp(hpRatio, 0, 1);
  const fillStart = isLeft ? barX + (barW - fillW) : barX;
  const lowDanger = hpRatio < 0.26;
  const lowPulse = lowDanger ? 0.5 + 0.5 * Math.sin(t * 14) : 0;

  const hpGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY + barH);
  if (lowDanger) {
    hpGrad.addColorStop(0, '#ff264b');
    hpGrad.addColorStop(1, lowPulse > 0.5 ? '#ff8a6b' : '#b81432');
  } else if (isLeft) {
    hpGrad.addColorStop(0, profile.accentDark);
    hpGrad.addColorStop(0.55, profile.accent);
    hpGrad.addColorStop(1, profile.accentBright);
  } else {
    hpGrad.addColorStop(0, profile.accentBright);
    hpGrad.addColorStop(0.45, profile.accent);
    hpGrad.addColorStop(1, profile.accentDark);
  }
  ctx.fillStyle = hpGrad;
  ctx.fillRect(fillStart - 16, barY, fillW + 32, barH);

  // Subtle top specular gloss band across health bar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(barX - 18, barY, barW + 36, 9);

  // Subtle 25% / 50% / 75% tick marks for accurate health reading
  ctx.strokeStyle = 'rgba(7, 9, 15, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const tx = barX + barW * (i * 0.25);
    ctx.beginPath();
    ctx.moveTo(tx + skew * 0.3, barY);
    ctx.lineTo(tx, barY + barH);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp outer metallic border
  drawSkewedRect(ctx, barX, barY, barW, barH, skew);
  ctx.strokeStyle = lowDanger ? STAGE_COLORS.crimson : 'rgba(230, 240, 255, 0.78)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 3. Fighter Name & Epithet under bar
  const nameX = isLeft ? barX + 4 : barX + barW - 4;
  ctx.font = `900 21px ${FONT_DISPLAY}`;
  ctx.textAlign = isLeft ? 'left' : 'right';
  ctx.textBaseline = 'top';
  ctx.strokeStyle = STAGE_COLORS.ink;
  ctx.lineWidth = 4;
  const displayName = (fighter.name || profile.name).toUpperCase();
  ctx.strokeText(displayName, nameX, barY + barH + 7);
  ctx.fillStyle = STAGE_COLORS.ivory;
  ctx.fillText(displayName, nameX, barY + barH + 7);

  // 4. Round Win Pips near center
  const totalPips = Math.max(2, roundsToWin);
  for (let i = 0; i < totalPips; i++) {
    const won = i < wins;
    const pipX = isLeft ? barX + barW - 18 - i * 26 : barX + 18 + i * 26;
    const pipY = barY + barH + 17;

    ctx.save();
    ctx.translate(pipX, pipY);
    ctx.rotate(Math.PI * 0.25);
    ctx.fillStyle = won ? STAGE_COLORS.gold : 'rgba(18, 24, 38, 0.85)';
    ctx.strokeStyle = won ? '#fff9d6' : 'rgba(170, 190, 224, 0.55)';
    ctx.lineWidth = 2;
    if (won) {
      ctx.shadowColor = STAGE_COLORS.gold;
      ctx.shadowBlur = 10;
    }
    ctx.fillRect(-7, -7, 14, 14);
    ctx.strokeRect(-7, -7, 14, 14);
    ctx.restore();
  }

  ctx.restore();
}

function drawCenterTimer(ctx, match, t) {
  const cx = STAGE_WIDTH * 0.5;
  const cy = 54;
  const seconds = clamp(Math.ceil((match.timer ?? 3600) / 60), 0, 99);
  const urgent = seconds <= 10 && match.phase === 'fight';
  const pulse = urgent ? 1 + Math.sin(t * 14) * 0.08 : 1;

  ctx.save();
  ctx.translate(cx, cy);

  // Hexagonal film-slate clock bezel
  ctx.fillStyle = '#090c14';
  ctx.strokeStyle = urgent ? STAGE_COLORS.crimson : STAGE_COLORS.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-42, -30);
  ctx.lineTo(42, -30);
  ctx.lineTo(52, 0);
  ctx.lineTo(42, 30);
  ctx.lineTo(-42, 30);
  ctx.lineTo(-52, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Big crisp timer digits
  ctx.save();
  ctx.scale(pulse, pulse);
  ctx.font = `900 36px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = urgent ? '#ff5773' : STAGE_COLORS.ivory;
  ctx.fillText(String(seconds).padStart(2, '0'), 0, -1);
  ctx.restore();

  // Round pill below timer
  ctx.fillStyle = '#12182b';
  ctx.strokeStyle = 'rgba(200, 218, 250, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.fillRect(-44, 34, 88, 20);
  ctx.strokeRect(-44, 34, 88, 20);
  ctx.font = `700 12px ${FONT_MONO}`;
  ctx.fillStyle = STAGE_COLORS.gold;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`ROUND ${match.round || 1}`, 0, 44);

  ctx.restore();
}

function drawSpecialMeter(ctx, side, fighter, profile, t) {
  const isLeft = side < 0;
  const maxMeter = fighter.maxMeter || 100;
  const meter = clamp(fighter.meter || 0, 0, maxMeter);
  const ratio = meter / maxMeter;
  const ready = meter >= 45 || ratio >= 0.45;

  const w = 264;
  const h = 16;
  const x = isLeft ? 48 : STAGE_WIDTH - 48 - w;
  const y = STAGE_HEIGHT - 44;
  const skew = isLeft ? 10 : -10;

  ctx.save();
  drawSkewedRect(ctx, x, y, w, h, skew);
  ctx.fillStyle = 'rgba(8, 11, 20, 0.9)';
  ctx.fill();

  ctx.save();
  ctx.clip();
  const fillW = w * ratio;
  const fillX = isLeft ? x : x + (w - fillW);

  if (ready) {
    const meterGrad = ctx.createLinearGradient(x, y, x + w, y);
    meterGrad.addColorStop(0, isLeft ? profile.accent : STAGE_COLORS.gold);
    meterGrad.addColorStop(1, isLeft ? STAGE_COLORS.gold : profile.accent);
    ctx.fillStyle = meterGrad;
    ctx.globalAlpha = 0.92 + Math.sin(t * 10) * 0.08;
  } else {
    ctx.fillStyle = profile.accent;
    ctx.globalAlpha = 0.72;
  }
  ctx.fillRect(fillX - 14, y, fillW + 28, h);

  if (ready) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.fillRect(fillX - 14, y, fillW + 28, 5);
  }
  ctx.restore();

  // 45% Special cost threshold tick
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 2;
  const tickX = isLeft ? x + w * 0.45 : x + w * 0.55;
  ctx.beginPath();
  ctx.moveTo(tickX + skew * 0.45, y);
  ctx.lineTo(tickX, y + h);
  ctx.stroke();

  drawSkewedRect(ctx, x, y, w, h, skew);
  ctx.strokeStyle = ready ? profile.accentBright : 'rgba(165, 186, 224, 0.45)';
  ctx.lineWidth = ready ? 2.2 : 1.5;
  ctx.stroke();

  // Meter label
  ctx.font = `700 11px ${FONT_MONO}`;
  ctx.textAlign = isLeft ? 'left' : 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = ready ? STAGE_COLORS.gold : 'rgba(205, 220, 245, 0.75)';
  const label = ready
    ? `SPECIAL READY  [${isLeft ? 'H' : ';'}]`
    : `REEL METER  ${Math.floor(ratio * 100)}%`;
  ctx.fillText(label, isLeft ? x + 10 : x + w - 10, y - 4);
  ctx.restore();
}

function drawComboCounter(ctx, side, fighter, profile) {
  const count = fighter.comboCount || 0;
  if (count < 2) return;

  const isLeft = side < 0;
  const x = isLeft ? 74 : STAGE_WIDTH - 74;
  const y = 162;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(isLeft ? -0.05 : 0.05);
  ctx.textAlign = isLeft ? 'left' : 'right';

  ctx.font = `900 42px ${FONT_DISPLAY}`;
  ctx.strokeStyle = STAGE_COLORS.ink;
  ctx.lineWidth = 6;
  ctx.strokeText(`${count} HIT`, 0, 0);
  ctx.fillStyle = STAGE_COLORS.gold;
  ctx.fillText(`${count} HIT`, 0, 0);

  ctx.font = `800 14px ${FONT_MONO}`;
  ctx.fillStyle = profile.accentBright;
  ctx.fillText('COMBO!', 0, 20);
  ctx.restore();
}

function drawBottomStrip(ctx, muted) {
  ctx.save();
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(206, 220, 246, 0.58)';
  const muteLabel = muted ? '[M] SOUND OFF' : '[M] SOUND ON';
  ctx.fillText(
    `P1: A/D W S F/G/H  THROW:F+G   |   P2: ←/→ ↑ ↓ K/L/;  THROW:K+L   |   PARRY: TAP BLOCK   |   ${muteLabel}   [ESC] PAUSE`,
    STAGE_WIDTH * 0.5,
    STAGE_HEIGHT - 14
  );
  ctx.restore();
}

function drawPhaseBanner(ctx, match, p0, p1, t, hudState) {
  const phase = match.phase;
  const pf = match.phaseFrame || 0;

  let mainText = '';
  let subText = '';
  let accent = STAGE_COLORS.gold;

  if (phase === 'intro') {
    if (pf < 42) {
      mainText = `ROUND ${match.round || 1}`;
      subText = 'READY ON THE LAST FRAME';
      accent = STAGE_COLORS.gold;
    } else {
      mainText = 'FIGHT!';
      subText = '';
      accent = '#22e6ff';
    }
  } else if (phase === 'fight' && hudState && hudState.fightBannerTimer > 0) {
    mainText = 'FIGHT!';
    subText = '';
    accent = '#22e6ff';
  } else if (phase === 'roundEnd' || phase === 'matchEnd') {
    const winnerIdx = phase === 'matchEnd' ? match.matchWinner : match.roundWinner;
    const f0 = match.fighters[0];
    const f1 = match.fighters[1];
    const bothKo = f0.hp <= 0 && f1.hp <= 0;
    const timeOver = (match.timer ?? 1) <= 0 && f0.hp > 0 && f1.hp > 0;

    if (winnerIdx === -1 || bothKo) {
      mainText = bothKo ? 'DOUBLE K.O.!' : 'DRAW ROUND';
      subText = 'NO POINT AWARDED';
      accent = STAGE_COLORS.gold;
    } else if (winnerIdx === 0 || winnerIdx === 1) {
      const winnerProfile = winnerIdx === 0 ? p0 : p1;
      const winnerName = (match.fighters[winnerIdx].name || winnerProfile.name).toUpperCase();
      mainText = timeOver ? 'TIME OVER' : 'K.O.!';
      subText =
        phase === 'matchEnd'
          ? `${winnerName} WINS THE MATCH!`
          : `${winnerName} TAKES ROUND ${match.round || 1}`;
      accent = winnerProfile.accent;
    }
  }

  if (!mainText) return;

  ctx.save();
  const cy = 248;

  // Sleek cinema slate banner stripe across screen with subtle sprocket notches
  const bandH = subText ? 116 : 92;
  ctx.fillStyle = 'rgba(7, 10, 18, 0.86)';
  ctx.fillRect(0, cy - 52, STAGE_WIDTH, bandH);

  ctx.fillStyle = accent;
  ctx.fillRect(0, cy - 52, STAGE_WIDTH, 4);
  ctx.fillRect(0, cy - 52 + bandH - 4, STAGE_WIDTH, 4);

  // Subtle film-strip sprocket ticks along the outer edges of the banner
  ctx.fillStyle = `${accent}55`;
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(22 + i * 26, cy - 42, 12, 6);
    ctx.fillRect(STAGE_WIDTH - 34 - i * 26, cy - 42, 12, 6);
    ctx.fillRect(22 + i * 26, cy - 52 + bandH - 14, 12, 6);
    ctx.fillRect(STAGE_WIDTH - 34 - i * 26, cy - 52 + bandH - 14, 12, 6);
  }

  // Main callout text
  ctx.font = `900 68px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = STAGE_COLORS.ink;
  ctx.lineWidth = 8;
  ctx.strokeText(mainText, STAGE_WIDTH * 0.5, cy - 4);
  ctx.fillStyle = STAGE_COLORS.ivory;
  ctx.fillText(mainText, STAGE_WIDTH * 0.5, cy - 4);

  if (subText) {
    ctx.font = `800 22px ${FONT_UI}`;
    ctx.fillStyle = accent;
    ctx.fillText(subText, STAGE_WIDTH * 0.5, cy + 38);
  }
  ctx.restore();
}
