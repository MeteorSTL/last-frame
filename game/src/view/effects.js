// Event-driven combat VFX and signature LAST FRAME parry spectacle.
// Reads match state & core events without ever mutating core game state.

import {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  GROUND_Y,
  STAGE_COLORS,
  FONT_DISPLAY,
  FONT_MONO,
  getFighterProfile,
  clamp,
} from './palette.js';

export function createEffectSystem() {
  const state = {
    lastMatchFrame: -1,
    lastRound: -1,
    sparks: [],
    bursts: [],
    rings: [],
    dust: [],
    popups: [],
    shakeMag: 0,
    shakeX: 0,
    shakeY: 0,
    flashAlpha: 0,
    flashColor: '#ffffff',
    parryTimer: 0,
    parryMax: 28,
    parryPoint: { x: STAGE_WIDTH * 0.5, y: GROUND_Y - 100 },
    parryPlayer: -1,
    hitFlash: [0, 0],
    blockFlash: [0, 0],
  };

  function reset() {
    state.lastMatchFrame = -1;
    state.lastRound = -1;
    state.sparks.length = 0;
    state.bursts.length = 0;
    state.rings.length = 0;
    state.dust.length = 0;
    state.popups.length = 0;
    state.shakeMag = 0;
    state.shakeX = 0;
    state.shakeY = 0;
    state.flashAlpha = 0;
    state.parryTimer = 0;
    state.parryPlayer = -1;
    state.hitFlash[0] = 0;
    state.hitFlash[1] = 0;
    state.blockFlash[0] = 0;
    state.blockFlash[1] = 0;
  }

  function ingest(match, events) {
    if (!match) return;
    const frame = typeof match.frame === 'number' ? match.frame : -1;

    // Detect match restart or new round reset so zero stale VFX carry across rounds/rematches
    const round = typeof match.round === 'number' ? match.round : -1;
    if ((frame >= 0 && frame < state.lastMatchFrame) || (state.lastRound > 0 && round > 0 && round !== state.lastRound)) {
      reset();
    }
    state.lastRound = round;

    const isNewFrame = frame !== state.lastMatchFrame || frame < 0;
    if (Array.isArray(events) && events.length > 0 && isNewFrame) {
      for (const ev of events) {
        handleEvent(ev, match);
      }
    }

    if (isNewFrame) {
      stepParticles(match);
      state.lastMatchFrame = frame;
    }
  }

  function handleEvent(ev, match) {
    if (!ev || !ev.type) return;
    if (ev.type === 'roundIntro') {
      state.sparks.length = 0;
      state.bursts.length = 0;
      state.rings.length = 0;
      state.dust.length = 0;
      state.popups.length = 0;
      state.parryTimer = 0;
      state.shakeMag = 0;
      state.flashAlpha = 0;
      return;
    }
    const fighters = match.fighters || [];

    if (ev.type === 'hit') {
      const attackerIdx = typeof ev.attacker === 'number' ? ev.attacker : ev.player === 0 ? 1 : 0;
      const defenderIdx = attackerIdx === 0 ? 1 : 0;
      const attacker = fighters[attackerIdx];
      const defender = fighters[defenderIdx];
      const profile = getFighterProfile(attacker, attackerIdx);

      const baseX = Number.isFinite(ev.x) ? ev.x : defender ? defender.x : STAGE_WIDTH * 0.5;
      const baseY = Number.isFinite(ev.y) ? ev.y : defender ? defender.y - 95 : GROUND_Y - 95;
      const dmg = ev.damage || 10;
      const heavy = dmg >= 14 || String(ev.move || '').toLowerCase().includes('heavy') || String(ev.move || '').toLowerCase().includes('special');

      // Bias hit spark slightly past the impact edge along blow direction so both silhouettes remain clear
      const blowDir = attacker && defender ? (defender.x >= attacker.x ? 1 : -1) : attacker ? attacker.facing || 1 : 1;
      const cx = baseX + blowDir * (heavy ? 24 : 14);
      const cy = baseY - (heavy ? 12 : 6);

      spawnHitSparks(cx, cy, profile.accent, heavy ? 18 : 11, heavy ? 1.25 : 0.9, blowDir);
      state.bursts.push({
        x: cx,
        y: cy,
        radius: heavy ? 40 : 28,
        color: profile.accent,
        core: '#ffffff',
        life: heavy ? 11 : 8,
        maxLife: heavy ? 11 : 8,
        spikes: heavy ? 9 : 7,
        rot: (match.frame || 1) * 0.37,
        alphaScale: 0.86,
      });
      state.rings.push({
        x: cx,
        y: cy,
        r: 14,
        maxR: heavy ? 102 : 66,
        color: heavy ? STAGE_COLORS.gold : profile.accent,
        life: heavy ? 13 : 9,
        maxLife: heavy ? 13 : 9,
        width: heavy ? 4.5 : 3,
      });

      state.hitFlash[defenderIdx] = 8;
      state.shakeMag = Math.max(state.shakeMag, heavy ? 11 : 5.5);
      if (heavy) {
        state.flashAlpha = Math.max(state.flashAlpha, 0.22);
        state.flashColor = profile.accentBright;
      }

      if (ev.counter) {
        state.popups.push({
          x: cx,
          y: cy - 48,
          text: 'COUNTER!',
          color: STAGE_COLORS.gold,
          scale: 1.15,
          life: 34,
          maxLife: 34,
        });
      }
    } else if (ev.type === 'block') {
      const defenderIdx = typeof ev.player === 'number' ? ev.player : typeof ev.attacker === 'number' ? (ev.attacker === 0 ? 1 : 0) : 0;
      const defender = fighters[defenderIdx];
      const profile = getFighterProfile(defender, defenderIdx);
      const cx = Number.isFinite(ev.x) ? ev.x : defender ? defender.x + (defender.facing || 1) * 38 : STAGE_WIDTH * 0.5;
      const cy = Number.isFinite(ev.y) ? ev.y : defender ? defender.y - 94 : GROUND_Y - 94;

      spawnHitSparks(cx, cy, profile.accentBright, 10, 0.72);
      state.rings.push({
        x: cx,
        y: cy,
        r: 18,
        maxR: 68,
        color: profile.accent,
        life: 11,
        maxLife: 11,
        width: 4,
        hex: true,
      });
      state.blockFlash[defenderIdx] = 9;
      state.shakeMag = Math.max(state.shakeMag, 3.5);
      state.popups.push({
        x: cx,
        y: cy - 44,
        text: 'GUARD',
        color: profile.accentBright,
        scale: 0.85,
        life: 24,
        maxLife: 24,
      });
    } else if (ev.type === 'parry') {
      const defenderIdx = typeof ev.player === 'number' ? ev.player : typeof ev.defender === 'number' ? ev.defender : 0;
      const defender = fighters[defenderIdx];
      const cx = Number.isFinite(ev.x) ? ev.x : defender ? defender.x + (defender.facing || 1) * 44 : STAGE_WIDTH * 0.5;
      const cy = Number.isFinite(ev.y) ? ev.y : defender ? defender.y - 98 : GROUND_Y - 98;

      state.parryTimer = state.parryMax;
      state.parryPlayer = defenderIdx;
      state.parryPoint = { x: cx, y: cy };
      state.flashAlpha = 0.28;
      state.flashColor = STAGE_COLORS.parryGold;
      state.shakeMag = Math.max(state.shakeMag, 14);

      spawnHitSparks(cx, cy, STAGE_COLORS.parryGold, 24, 1.35);
      spawnHitSparks(cx, cy, '#ffffff', 12, 1.05);

      state.bursts.push({
        x: cx,
        y: cy,
        radius: 66,
        color: STAGE_COLORS.parryGold,
        core: '#ffffff',
        life: 20,
        maxLife: 20,
        spikes: 10,
        rot: 0.25,
        alphaScale: 0.84,
      });
      state.rings.push({
        x: cx,
        y: cy,
        r: 22,
        maxR: 220,
        color: STAGE_COLORS.parryGold,
        life: 24,
        maxLife: 24,
        width: 7,
      });
      state.rings.push({
        x: cx,
        y: cy,
        r: 12,
        maxR: 150,
        color: '#ffffff',
        life: 18,
        maxLife: 18,
        width: 4,
        hex: true,
      });
    } else if (ev.type === 'throw') {
      const attackerIdx = typeof ev.attacker === 'number' ? ev.attacker : ev.player === 0 ? 1 : 0;
      const defenderIdx = typeof ev.player === 'number' ? ev.player : attackerIdx === 0 ? 1 : 0;
      const attacker = fighters[attackerIdx];
      const defender = fighters[defenderIdx];

      const cx = Number.isFinite(ev.x) ? ev.x : defender ? defender.x : STAGE_WIDTH * 0.5;
      const cy = Number.isFinite(ev.y) ? ev.y : defender ? defender.y - 90 : GROUND_Y - 90;
      const blowDir = attacker && defender ? (defender.x >= attacker.x ? 1 : -1) : 1;

      // Guard-shatter violet-gold burst + slam dust wave
      spawnHitSparks(cx, cy, STAGE_COLORS.throwViolet, 20, 1.3, blowDir);
      spawnHitSparks(cx, cy, STAGE_COLORS.gold, 8, 1.0, blowDir);
      state.bursts.push({
        x: cx,
        y: cy,
        radius: 48,
        color: STAGE_COLORS.throwViolet,
        core: STAGE_COLORS.throwCore,
        life: 14,
        maxLife: 14,
        spikes: 8,
        rot: 0.4,
        alphaScale: 0.9,
      });
      state.rings.push({
        x: cx,
        y: cy,
        r: 18,
        maxR: 132,
        color: STAGE_COLORS.throwViolet,
        life: 16,
        maxLife: 16,
        width: 5.5,
        hex: true,
      });

      // Floor impact dust plume under thrown fighter
      const slamX = defender ? defender.x : cx;
      for (let i = 0; i < 10; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        state.dust.push({
          x: slamX + dir * (10 + i * 4),
          y: GROUND_Y - 2,
          vx: dir * (2.6 + (i % 4) * 1.2),
          vy: -1.1 - (i % 3) * 0.7,
          r: 10 + (i % 3) * 3,
          life: 20,
          maxLife: 20,
        });
      }

      state.hitFlash[defenderIdx] = 10;
      state.shakeMag = Math.max(state.shakeMag, 12);
      state.flashAlpha = Math.max(state.flashAlpha, 0.2);
      state.flashColor = STAGE_COLORS.throwCore;
      const midX = attacker && defender ? (attacker.x + defender.x) * 0.5 : cx;
      state.popups.push({
        x: midX,
        y: GROUND_Y - 216,
        text: 'THROW!',
        subText: 'GUARD BREAK',
        color: STAGE_COLORS.throwCore,
        borderColor: STAGE_COLORS.throwViolet,
        badge: true,
        scale: 1.0,
        life: 32,
        maxLife: 32,
      });
    } else if (ev.type === 'jump' || ev.type === 'land') {
      const fighter = fighters[ev.player ?? 0];
      if (fighter) {
        const count = ev.type === 'land' ? 8 : 5;
        for (let i = 0; i < count; i++) {
          const dir = i % 2 === 0 ? 1 : -1;
          state.dust.push({
            x: fighter.x + dir * (6 + i * 3),
            y: GROUND_Y - 2,
            vx: dir * (1.8 + (i % 4) * 1.1),
            vy: -0.6 - (i % 3) * 0.55,
            r: ev.type === 'land' ? 9 + (i % 3) * 3 : 6 + (i % 3) * 2,
            life: 16,
            maxLife: 16,
          });
        }
      }
    } else if (ev.type === 'ko') {
      const loserIdx = typeof ev.loser === 'number' ? ev.loser : ev.player ?? 1;
      const loser = fighters[loserIdx];
      const cx = loser ? loser.x : STAGE_WIDTH * 0.5;
      const cy = loser ? loser.y - 80 : GROUND_Y - 80;
      state.flashAlpha = 0.82;
      state.flashColor = '#fff2d6';
      state.shakeMag = 18;
      spawnHitSparks(cx, cy, STAGE_COLORS.gold, 34, 1.7);
      state.rings.push({
        x: cx,
        y: cy,
        r: 20,
        maxR: 280,
        color: STAGE_COLORS.crimson,
        life: 26,
        maxLife: 26,
        width: 8,
      });
    }
  }

  function spawnHitSparks(x, y, color, count, speedScale, biasDir = 0) {
    for (let i = 0; i < count; i++) {
      // Deterministic pseudo-angle spread; fan sparks outward along blowDir when given
      const a = biasDir
        ? (biasDir > 0 ? 0 : Math.PI) + (((i / Math.max(1, count - 1)) - 0.5) * Math.PI * 1.35) + (i % 3) * 0.08
        : (i / count) * Math.PI * 2 + (i % 3) * 0.19;
      const spd = (5.2 + ((i * 37) % 10)) * speedScale;
      state.sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        len: (14 + ((i * 19) % 18)) * speedScale,
        color: i % 3 === 0 ? '#ffffff' : color,
        life: 10 + (i % 8),
        maxLife: 10 + (i % 8),
      });
    }
  }

  function stepParticles(match) {
    const frozen = (match.hitstop || 0) > 0;

    if (state.hitFlash[0] > 0) state.hitFlash[0]--;
    if (state.hitFlash[1] > 0) state.hitFlash[1]--;
    if (state.blockFlash[0] > 0) state.blockFlash[0]--;
    if (state.blockFlash[1] > 0) state.blockFlash[1]--;

    if (state.parryTimer > 0 && !frozen) {
      state.parryTimer--;
    }

    if (state.flashAlpha > 0) {
      state.flashAlpha = Math.max(0, state.flashAlpha - (frozen ? 0.02 : 0.065));
    }

    if (state.shakeMag > 0.2) {
      const phase = (match.frame || 1) * 2.3;
      state.shakeX = Math.cos(phase) * state.shakeMag;
      state.shakeY = Math.sin(phase * 1.7) * state.shakeMag * 0.7;
      state.shakeMag *= frozen ? 0.92 : 0.82;
    } else {
      state.shakeMag = 0;
      state.shakeX = 0;
      state.shakeY = 0;
    }

    // Hold impact particles near-frozen during hitstop for visceral fighting-game punch
    const dt = frozen ? 0.12 : 1;

    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const s = state.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.9;
      s.vy *= 0.9;
      s.life -= dt;
      if (s.life <= 0) state.sparks.splice(i, 1);
    }

    for (let i = state.bursts.length - 1; i >= 0; i--) {
      const b = state.bursts[i];
      b.life -= dt;
      if (b.life <= 0) state.bursts.splice(i, 1);
    }

    for (let i = state.rings.length - 1; i >= 0; i--) {
      const r = state.rings[i];
      const progress = 1 - r.life / r.maxLife;
      r.r = 12 + (r.maxR - 12) * Math.min(1, progress * 1.15);
      r.life -= dt;
      if (r.life <= 0) state.rings.splice(i, 1);
    }

    for (let i = state.dust.length - 1; i >= 0; i--) {
      const d = state.dust[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.r += 0.35 * dt;
      d.life -= dt;
      if (d.life <= 0) state.dust.splice(i, 1);
    }

    for (let i = state.popups.length - 1; i >= 0; i--) {
      const p = state.popups[i];
      p.y -= 1.0 * dt;
      p.life -= dt;
      if (p.life <= 0) state.popups.splice(i, 1);
    }
  }

  function drawWorldEffects(ctx, match, t) {
    // Floor dust clouds
    for (const d of state.dust) {
      const alpha = clamp(d.life / d.maxLife, 0, 1) * 0.48;
      ctx.save();
      ctx.fillStyle = `rgba(210, 224, 248, ${alpha})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Expanding impact/block/parry rings
    for (const r of state.rings) {
      const alpha = clamp(r.life / r.maxLife, 0, 1);
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = r.width * alpha + 1;
      ctx.beginPath();
      if (r.hex) {
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 - Math.PI * 0.5;
          const px = r.x + Math.cos(a) * r.r;
          const py = r.y + Math.sin(a) * r.r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else {
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Graphic cel-shaded impact starbursts
    for (const b of state.bursts) {
      const ratio = clamp(b.life / b.maxLife, 0, 1);
      const scaleAlpha = b.alphaScale ?? 1;
      drawStarburst(ctx, b.x, b.y, b.radius * (0.72 + ratio * 0.36), b.spikes, b.rot, b.color, b.core, ratio * scaleAlpha);
    }

    // High-velocity directional spark needles
    for (const s of state.sparks) {
      const ratio = clamp(s.life / s.maxLife, 0, 1);
      const speed = Math.hypot(s.vx, s.vy) || 1;
      const dx = (s.vx / speed) * s.len * ratio;
      const dy = (s.vy / speed) * s.len * ratio;

      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = ratio;
      ctx.lineWidth = 3.2 * ratio + 1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x - dx, s.y - dy);
      ctx.lineTo(s.x + dx * 0.35, s.y + dy * 0.35);
      ctx.stroke();
      ctx.restore();
    }

    // Floating combat popups (COUNTER!, GUARD, THROW! badge)
    for (const p of state.popups) {
      const alpha = clamp((p.life / p.maxLife) * 1.4, 0, 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = alpha;
      if (p.badge) {
        ctx.rotate(-0.04);
        ctx.fillStyle = 'rgba(11, 10, 22, 0.92)';
        ctx.strokeStyle = p.borderColor || STAGE_COLORS.gold;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-78, -20);
        ctx.lineTo(86, -20);
        ctx.lineTo(76, 18);
        ctx.lineTo(-88, 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.font = `900 24px ${FONT_DISPLAY}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, 0, -1);

        if (p.subText) {
          ctx.font = `700 10px ${FONT_MONO}`;
          ctx.fillStyle = STAGE_COLORS.gold;
          ctx.fillText(p.subText, 0, 29);
        }
      } else {
        ctx.font = `900 ${Math.round(24 * p.scale)}px ${FONT_DISPLAY}`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = STAGE_COLORS.ink;
        ctx.lineWidth = 5;
        ctx.strokeText(p.text, 0, 0);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, 0, 0);
      }
      ctx.restore();
    }
  }

  function drawScreenOverlay(ctx, match, t) {
    // Signature LAST FRAME Parry freeze-frame cinema overlay!
    if (state.parryTimer > 0) {
      drawLastFrameParryOverlay(ctx, match, t);
    }

    // Impact / KO screen flash
    if (state.flashAlpha > 0.01) {
      ctx.save();
      ctx.fillStyle = state.flashColor;
      ctx.globalAlpha = state.flashAlpha * 0.45;
      ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
      ctx.restore();
    }
  }

  function drawLastFrameParryOverlay(ctx, match, t) {
    const intensity = clamp(state.parryTimer / (state.parryMax * 0.65), 0, 1);
    const px = state.parryPoint.x;
    const py = state.parryPoint.y;

    ctx.save();

    // 1. Rich high-contrast radial vignette framing the parry clash (no grey washout!)
    const vig = ctx.createRadialGradient(px, py, 105, px, py, 690);
    vig.addColorStop(0, 'rgba(255, 224, 128, 0.08)');
    vig.addColorStop(0.5, `rgba(9, 12, 24, ${0.34 * intensity})`);
    vig.addColorStop(1, `rgba(4, 6, 14, ${0.72 * intensity})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    // 2. Crisp celluloid radial speedlines radiating from clash point (clipped away from top/bottom HUD)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 98, STAGE_WIDTH, STAGE_HEIGHT - 178);
    ctx.clip();
    ctx.strokeStyle = `rgba(255, 218, 106, ${0.46 * intensity})`;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + 0.09;
      const rInner = 112 + (i % 4) * 28;
      const rOuter = 780;
      ctx.lineWidth = i % 3 === 0 ? 3 : 1.3;
      ctx.beginPath();
      ctx.moveTo(px + Math.cos(a) * rInner, py + Math.sin(a) * rInner);
      ctx.lineTo(px + Math.cos(a) * rOuter, py + Math.sin(a) * rOuter);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Subtle 35mm film sprocket accents along the far left & right margins (zero HUD collision!)
    const stripW = Math.round(22 * intensity);
    if (stripW > 4) {
      ctx.fillStyle = 'rgba(7, 9, 15, 0.85)';
      ctx.fillRect(0, 104, stripW, STAGE_HEIGHT - 190);
      ctx.fillRect(STAGE_WIDTH - stripW, 104, stripW, STAGE_HEIGHT - 190);

      ctx.fillStyle = 'rgba(255, 214, 102, 0.72)';
      for (let sy = 116; sy < STAGE_HEIGHT - 104; sy += 34) {
        ctx.fillRect(5, sy, Math.max(4, stripW - 10), 16);
        ctx.fillRect(STAGE_WIDTH - stripW + 5, sy, Math.max(4, stripW - 10), 16);
      }
    }

    // 4. Iconic slanted "LAST FRAME!" callout ribbon + frame code cleanly centered above clash
    const badgeX = clamp(px, 240, STAGE_WIDTH - 240);
    const badgeY = clamp(py - 148, 178, 320);

    ctx.translate(badgeX, badgeY);
    ctx.rotate(-0.05);

    ctx.fillStyle = 'rgba(9, 12, 20, 0.94)';
    ctx.strokeStyle = STAGE_COLORS.parryGold;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-162, -28);
    ctx.lineTo(174, -28);
    ctx.lineTo(158, 24);
    ctx.lineTo(-178, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = `900 34px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = STAGE_COLORS.parryCore;
    ctx.fillText('LAST FRAME!', 0, -2);

    const frameNum = String(match && match.frame ? match.frame : 0).padStart(5, '0');
    ctx.fillStyle = 'rgba(9, 12, 20, 0.88)';
    ctx.fillRect(-146, 28, 292, 22);
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.fillStyle = STAGE_COLORS.parryGold;
    ctx.fillText(`FRAME ${frameNum}  //  PERFECT PARRY`, 0, 39);

    ctx.restore();
  }

  return {
    state,
    reset,
    ingest,
    drawWorldEffects,
    drawScreenOverlay,
  };
}

function drawStarburst(ctx, x, y, outerR, spikes, rot, color, coreColor, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;

  // Outer graphic spike star
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : outerR * 0.34;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Crisp inner white core star
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2 + 0.12;
    const r = i % 2 === 0 ? outerR * 0.56 : outerR * 0.18;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
