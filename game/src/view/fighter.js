// Articulated Canvas 2D fighter renderer and vector portrait drawer for LAST FRAME.
// Supports KESTREL (swift cyan/ivory twin-blade runner) and ANVIL (heavy vermilion/gold chain-hammer bruiser).

import {
  GROUND_Y,
  STAGE_COLORS,
  getFighterProfile,
  classifyMoveKind,
  clamp,
  lerp,
  drawRoundedRect,
} from './palette.js';

export function drawFighter(ctx, fighter, t, fxState = null) {
  if (!fighter) return;
  const profile = getFighterProfile(fighter, fighter.index ?? 0);
  const facing = fighter.facing >= 0 ? 1 : -1;
  const x = fighter.x ?? 320;
  const y = fighter.y ?? GROUND_Y;
  const state = fighter.state || 'idle';
  const stateFrame = fighter.stateFrame || 0;
  const move = fighter.move || null;
  const moveKind = classifyMoveKind(move);

  const isParryHero = Boolean(fxState && fxState.parryPlayer === fighter.index && fxState.parryTimer > 0);
  const hitFlash = Boolean(
    state === 'hitstun' && stateFrame < 6 ||
    (fxState && fxState.hitFlash && fxState.hitFlash[fighter.index] > 0)
  );
  const blockFlash = Boolean(
    state === 'blockstun' ||
    (fxState && fxState.blockFlash && fxState.blockFlash[fighter.index] > 0)
  );

  // Ground contact shadow (scales cleanly with airborne height)
  drawGroundShadow(ctx, x, y, profile, state === 'ko' || state === 'knockdown');

  // Afterimage trail for Kestrel special or fast dash-lunge
  if (state === 'attack' && moveKind === 'special' && move && move.phase === 'active') {
    drawAfterimages(ctx, x, y, facing, profile, moveKind, t);
  }

  const BODY_SCALE = 1.1;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * BODY_SCALE, BODY_SCALE);

  // Subtle vibration during hitstun or hitstop impact
  if ((state === 'hitstun' || state === 'blockstun') && stateFrame < 10) {
    const shake = (stateFrame % 2 === 0 ? 1 : -1) * (state === 'hitstun' ? 3.2 : 1.8);
    ctx.translate(shake, 0);
  }

  const reachPx = computeVisualReach(fighter, move, moveKind, profile) / BODY_SCALE;

  if (profile.id === 'anvil') {
    drawAnvilBody(ctx, {
      profile,
      state,
      stateFrame,
      move,
      moveKind,
      reachPx,
      t,
      hitFlash,
      isParryHero,
      onGround: fighter.onGround !== false,
    });
  } else {
    drawKestrelBody(ctx, {
      profile,
      state,
      stateFrame,
      move,
      moveKind,
      reachPx,
      t,
      hitFlash,
      isParryHero,
      onGround: fighter.onGround !== false,
    });
  }

  // Defensive Guard Barrier or Last-Frame Parry Diamond Shield
  if (isParryHero) {
    drawParryShield(ctx, profile, t);
  } else if (state === 'block' || state === 'blockstun') {
    drawGuardShield(ctx, profile, blockFlash, t);
  }

  ctx.restore();
}

function computeVisualReach(fighter, move, moveKind, profile) {
  // Align attack extension directly with authoritative hitbox when active
  if (fighter.hitbox && move && move.phase === 'active') {
    const hb = fighter.hitbox;
    const facing = fighter.facing >= 0 ? 1 : -1;
    const farEdge = facing >= 0 ? hb.x + hb.w - fighter.x : fighter.x - hb.x;
    if (Number.isFinite(farEdge) && farEdge > 45) {
      return clamp(farEdge, 72, 230);
    }
  }
  if (moveKind === 'throw') return 78;
  if (moveKind === 'air') return profile.id === 'anvil' ? 110 : 98;
  if (profile.id === 'anvil') {
    if (moveKind === 'special') return 188;
    if (moveKind === 'heavy') return 166;
    return 94;
  }
  if (moveKind === 'special') return 174;
  if (moveKind === 'heavy') return 152;
  return 88;
}

function drawGroundShadow(ctx, x, y, profile, isDown) {
  const heightAboveGround = Math.max(0, GROUND_Y - y);
  const scale = clamp(1 - heightAboveGround / 320, 0.35, 1);
  const rx = (isDown ? 78 : 48 * profile.widthScale) * scale;
  const ry = (isDown ? 13 : 11) * scale;

  ctx.save();
  ctx.fillStyle = `rgba(4, 6, 12, ${0.58 * scale})`;
  ctx.beginPath();
  ctx.ellipse(x, GROUND_Y + 4, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle colored ground rim reflection under each fighter for P1/P2 instant readability
  ctx.strokeStyle = profile.accent;
  ctx.globalAlpha = 0.24 * scale;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, GROUND_Y + 4, rx + 4, ry + 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawAfterimages(ctx, x, y, facing, profile, moveKind, t) {
  for (let i = 1; i <= 3; i++) {
    ctx.save();
    ctx.globalAlpha = 0.28 - i * 0.07;
    ctx.translate(x - facing * i * 26, y);
    ctx.scale(facing, 1);
    ctx.fillStyle = profile.accent;
    ctx.beginPath();
    ctx.moveTo(-26, -142);
    ctx.lineTo(28, -118);
    ctx.lineTo(18, -12);
    ctx.lineTo(-34, -22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// ============================================================================
// KESTREL (P1 default): Lean agile cyan/ivory twin-crescent blade runner
// ============================================================================
function drawKestrelBody(ctx, p) {
  const { profile, state, stateFrame, move, moveKind, reachPx, t, hitFlash, isParryHero } = p;

  if (state === 'ko') {
    drawSprawledFighter(ctx, profile, true, t);
    return;
  }
  if (state === 'knockdown') {
    drawKnockdownFighter(ctx, profile, stateFrame, hitFlash, t);
    return;
  }

  const breath = Math.sin(t * 5.2) * 2.5;
  const walkCycle = state === 'walk' ? Math.sin(t * 14) : 0;
  const phase = move ? move.phase : null;

  // Compute dynamic posture parameters
  let bodyLean = 0.14;
  let hipY = -72 + breath * 0.5;
  let hipX = 0;
  let leadLegX = 24 + walkCycle * 18;
  let trailLegX = -26 - walkCycle * 18;
  let leadFootY = 0;
  let trailFootY = 0;

  if (state === 'jump') {
    hipY = -82;
    bodyLean = 0.22;
    leadLegX = 20;
    leadFootY = -20;
    trailLegX = -22;
    trailFootY = -10;
  } else if (state === 'block' || state === 'blockstun') {
    hipY = -64;
    hipX = -6;
    bodyLean = -0.1;
    leadLegX = 22;
    trailLegX = -28;
  } else if (state === 'hitstun') {
    hipY = -72;
    hipX = -14;
    bodyLean = -0.34;
    leadLegX = 18;
    trailLegX = -32;
  } else if (state === 'win') {
    hipY = -78 + breath * 0.6;
    bodyLean = -0.05;
    leadLegX = 22;
    trailLegX = -22;
  } else if (state === 'attack') {
    const airborne = !p.onGround || moveKind === 'air';
    if (airborne) {
      leadFootY = -20;
      trailFootY = -14;
    }
    if (phase === 'startup') {
      hipY = airborne ? -86 : -66;
      hipX = -10;
      bodyLean = airborne ? -0.14 : -0.18;
      leadLegX = airborne ? 14 : 18;
      trailLegX = airborne ? -26 : -30;
    } else if (phase === 'active') {
      const lunge = moveKind === 'light' ? 8 : moveKind === 'air' ? 12 : moveKind === 'throw' ? 14 : moveKind === 'heavy' ? 14 : 16;
      hipY = airborne ? -78 : moveKind === 'heavy' ? -64 : -68;
      hipX = lunge;
      bodyLean = airborne ? 0.36 : moveKind === 'light' ? 0.24 : moveKind === 'throw' ? 0.36 : 0.34;
      leadLegX = airborne ? 26 : lunge + 24;
      trailLegX = airborne ? -28 : -30;
      if (airborne) {
        leadFootY = -12;
        trailFootY = -28;
      }
    } else {
      // Recovery follow-through
      hipY = airborne ? -80 : -66;
      hipX = moveKind === 'throw' ? 12 : 6;
      bodyLean = moveKind === 'throw' ? 0.32 : 0.18;
      leadLegX = 24;
      trailLegX = -26;
    }
  }

  const shoulderX = hipX + Math.sin(bodyLean) * 52;
  const shoulderY = hipY - Math.cos(bodyLean) * 52;
  const headX = shoulderX + Math.sin(bodyLean) * 24 + 4;
  const headY = shoulderY - 22;

  const outlineColor = hitFlash ? '#ffedf2' : isParryHero ? STAGE_COLORS.parryGold : STAGE_COLORS.ink;
  const suitFill = hitFlash ? '#2b344d' : profile.body;
  const trimFill = hitFlash ? '#ffffff' : profile.trim;

  // 1. Flowing asymmetrical scarf behind torso (iconic Kestrel silhouette!)
  drawKestrelScarf(ctx, shoulderX - 10, shoulderY + 6, state, phase, t, profile, hitFlash);

  // 2. Back leg
  drawLimbSegment(ctx, hipX - 6, hipY + 4, (hipX + trailLegX) * 0.5 - 8, hipY * 0.46, 13, profile.bodyShade, outlineColor);
  drawLimbSegment(ctx, (hipX + trailLegX) * 0.5 - 8, hipY * 0.46, trailLegX, trailFootY - 6, 11, suitFill, outlineColor);
  drawBoot(ctx, trailLegX, trailFootY, 18, 10, profile.accentDark, outlineColor);

  // 3. Back arm + secondary crescent blade
  const backHand = computeKestrelBackHand(shoulderX, shoulderY, state, phase, moveKind, reachPx);
  drawLimbSegment(ctx, shoulderX - 8, shoulderY + 6, backHand.elbowX, backHand.elbowY, 10, profile.bodyShade, outlineColor);
  drawLimbSegment(ctx, backHand.elbowX, backHand.elbowY, backHand.x, backHand.y, 9, suitFill, outlineColor);
  drawCrescentBlade(ctx, backHand.x, backHand.y, backHand.angle, 42, profile, phase === 'active' && moveKind !== 'light');

  // 4. Front leg
  drawLimbSegment(ctx, hipX + 6, hipY + 4, (hipX + leadLegX) * 0.5 + 12, hipY * 0.46, 14, suitFill, outlineColor);
  drawLimbSegment(ctx, (hipX + leadLegX) * 0.5 + 12, hipY * 0.46, leadLegX, leadFootY - 6, 11, trimFill, outlineColor);
  drawBoot(ctx, leadLegX + 2, leadFootY, 20, 10, profile.accent, outlineColor);

  // 5. Sleek angular torso jacket with high collar and cyan sash
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(bodyLean);

  // Jacket tail flare
  ctx.fillStyle = profile.bodyShade;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-16, -6);
  ctx.lineTo(-34, 24);
  ctx.lineTo(-6, 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main upper torso
  ctx.fillStyle = suitFill;
  ctx.beginPath();
  ctx.moveTo(-17, 4);
  ctx.lineTo(-22, -48);
  ctx.lineTo(20, -52);
  ctx.lineTo(15, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Ivory chest plate chevron
  ctx.fillStyle = trimFill;
  ctx.beginPath();
  ctx.moveTo(-12, -46);
  ctx.lineTo(18, -48);
  ctx.lineTo(11, -18);
  ctx.lineTo(-5, -24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Electric cyan core stripe
  ctx.fillStyle = hitFlash ? '#ffffff' : profile.accent;
  ctx.fillRect(-3, -44, 7, 36);
  ctx.restore();

  // 6. Head with angular cyber-film visor & swept hair crest
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(bodyLean * 0.45);
  ctx.fillStyle = trimFill;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 3;

  // Swept angular hood/hair crest pointing backward
  ctx.beginPath();
  ctx.moveTo(-10, -14);
  ctx.lineTo(-32, -22);
  ctx.lineTo(-20, -4);
  ctx.lineTo(-28, 6);
  ctx.lineTo(-8, 10);
  ctx.closePath();
  ctx.fillStyle = profile.body;
  ctx.fill();
  ctx.stroke();

  // Head silhouette
  ctx.fillStyle = trimFill;
  ctx.beginPath();
  ctx.moveTo(-12, -16);
  ctx.lineTo(12, -14);
  ctx.lineTo(16, 4);
  ctx.lineTo(4, 14);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dark mask bezel + permanent electric cyan slit visor (reads sharply even on hitflash!)
  ctx.fillStyle = STAGE_COLORS.ink;
  ctx.beginPath();
  ctx.moveTo(-2, -9);
  ctx.lineTo(17, -6);
  ctx.lineTo(15, 5);
  ctx.lineTo(-4, 3);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = profile.accent;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(16, -4);
  ctx.lineTo(14, 3);
  ctx.lineTo(-2, 1);
  ctx.closePath();
  ctx.fill();

  // Crisp bright visor specular glint
  ctx.fillStyle = '#e8feff';
  ctx.fillRect(4, -5, 8, 2);
  ctx.restore();

  // Victory wind streaks when Kestrel wins
  if (state === 'win') {
    ctx.save();
    ctx.strokeStyle = profile.accentBright;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const wy = -132 + i * 36 + Math.sin(t * 7 + i) * 5;
      ctx.beginPath();
      ctx.moveTo(-58, wy);
      ctx.lineTo(-16, wy - 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. Lead arm + primary hooked razor blade (scales cleanly to reachPx on active attacks!)
  const frontHand = computeKestrelFrontHand(shoulderX, shoulderY, state, phase, moveKind, reachPx, stateFrame);
  drawLimbSegment(ctx, shoulderX + 6, shoulderY + 4, frontHand.elbowX, frontHand.elbowY, 11, suitFill, outlineColor);
  drawLimbSegment(ctx, frontHand.elbowX, frontHand.elbowY, frontHand.x, frontHand.y, 10, trimFill, outlineColor);

  const bladeLen =
    state === 'attack' && phase === 'active'
      ? moveKind === 'light'
        ? Math.max(54, reachPx - frontHand.x + 10)
        : Math.max(82, reachPx - frontHand.x + 14)
      : 54;

  drawCrescentBlade(ctx, frontHand.x, frontHand.y, frontHand.angle, bladeLen, profile, state === 'attack' && phase === 'active');

  // 8. Attack startup charge glint or active cel-shaded slash/grab arc
  if (state === 'attack' && phase === 'startup') {
    drawStartupGlint(ctx, frontHand.x, frontHand.y, moveKind === 'throw' ? STAGE_COLORS.throwViolet : profile.accent, moveKind);
  } else if (state === 'attack' && phase === 'active') {
    if (moveKind === 'throw') {
      drawThrowGrabArc(ctx, shoulderX, shoulderY, reachPx);
    } else if (moveKind === 'air') {
      drawKestrelAirSlashArc(ctx, shoulderX, shoulderY, reachPx, profile);
    } else {
      drawKestrelSlashArc(ctx, shoulderX, shoulderY, reachPx, moveKind, profile, stateFrame);
    }
  }
}

function drawKestrelScarf(ctx, sx, sy, state, phase, t, profile, hitFlash) {
  const wave1 = Math.sin(t * 9) * 8;
  const wave2 = Math.cos(t * 11) * 11;
  const wind = state === 'attack' && phase === 'active' ? -38 : state === 'walk' ? -24 : -12;

  ctx.save();
  ctx.fillStyle = hitFlash ? profile.accentBright : profile.scarf;
  ctx.strokeStyle = hitFlash ? '#ffffff' : STAGE_COLORS.ink;
  ctx.lineWidth = 3;

  // Primary billowing scarf ribbon
  ctx.beginPath();
  ctx.moveTo(sx + 10, sy - 6);
  ctx.quadraticCurveTo(sx - 34 + wind * 0.4, sy - 14 + wave1, sx - 78 + wind, sy - 4 + wave2);
  ctx.lineTo(sx - 64 + wind, sy + 16 + wave2 * 0.8);
  ctx.quadraticCurveTo(sx - 28 + wind * 0.4, sy + 10 + wave1 * 0.6, sx + 4, sy + 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Secondary lower streamer
  ctx.fillStyle = hitFlash ? '#dffeff' : profile.scarfShade;
  ctx.beginPath();
  ctx.moveTo(sx + 2, sy + 4);
  ctx.quadraticCurveTo(sx - 26 + wind * 0.3, sy + 16 - wave1 * 0.5, sx - 58 + wind * 0.8, sy + 28 - wave2 * 0.5);
  ctx.lineTo(sx - 46 + wind * 0.8, sy + 36 - wave2 * 0.5);
  ctx.quadraticCurveTo(sx - 18, sy + 22, sx + 6, sy + 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function computeKestrelFrontHand(sx, sy, state, phase, moveKind, reachPx, stateFrame) {
  if (state === 'block' || state === 'blockstun') {
    return { elbowX: sx + 18, elbowY: sy + 14, x: sx + 32, y: sy - 10, angle: -1.35 };
  }
  if (state === 'hitstun') {
    return { elbowX: sx - 16, elbowY: sy + 16, x: sx - 30, y: sy - 2, angle: -2.4 };
  }
  if (state === 'win') {
    return { elbowX: sx + 22, elbowY: sy - 18, x: sx + 36, y: sy - 46, angle: -1.1 };
  }
  if (state === 'attack') {
    if (phase === 'startup') {
      if (moveKind === 'air') {
        return { elbowX: sx - 12, elbowY: sy - 22, x: sx - 26, y: sy - 42, angle: -2.1 };
      }
      if (moveKind === 'throw') {
        return { elbowX: sx + 14, elbowY: sy + 6, x: sx + 34, y: sy - 4, angle: -0.35 };
      }
      return { elbowX: sx - 20, elbowY: sy + 10, x: sx - 38, y: sy - 12, angle: -2.6 };
    }
    if (phase === 'active') {
      if (moveKind === 'air') {
        const ext = clamp(reachPx - 36, 48, 66);
        return { elbowX: sx + ext * 0.45, elbowY: sy + 16, x: sx + ext, y: sy + 36, angle: 0.78 };
      }
      if (moveKind === 'throw') {
        const ext = clamp(reachPx - 20, 44, 62);
        return { elbowX: sx + ext * 0.55, elbowY: sy - 10, x: sx + ext, y: sy - 14, angle: -0.5 };
      }
      if (moveKind === 'light') {
        const ext = Math.min(reachPx - 36, 56);
        return { elbowX: sx + ext * 0.52, elbowY: sy + 4, x: sx + ext, y: sy - 4, angle: 0.08 };
      }
      if (moveKind === 'heavy') {
        const ext = Math.min(reachPx - 58, 76);
        return { elbowX: sx + ext * 0.5, elbowY: sy + 12, x: sx + ext, y: sy + 8, angle: 0.24 };
      }
      // Special flash splice
      const ext = Math.min(reachPx - 64, 86);
      return { elbowX: sx + ext * 0.55, elbowY: sy - 6, x: sx + ext, y: sy - 10, angle: -0.05 };
    }
    // Recovery
    return { elbowX: sx + 26, elbowY: sy + 24, x: sx + 44, y: sy + 36, angle: 0.72 };
  }
  return { elbowX: sx + 16, elbowY: sy + 20, x: sx + 34, y: sy + 10, angle: -0.22 };
}

function computeKestrelBackHand(sx, sy, state, phase, moveKind) {
  if (state === 'block' || state === 'blockstun') {
    return { elbowX: sx + 12, elbowY: sy + 20, x: sx + 26, y: sy + 4, angle: -1.0 };
  }
  if (state === 'win') {
    return { elbowX: sx - 24, elbowY: sy - 8, x: sx - 42, y: sy - 28, angle: -2.2 };
  }
  if (state === 'attack' && phase === 'active') {
    if (moveKind === 'throw') {
      return { elbowX: sx + 22, elbowY: sy + 14, x: sx + 54, y: sy + 8, angle: 0.28 };
    }
    if (moveKind === 'special') {
      return { elbowX: sx + 24, elbowY: sy + 16, x: sx + 54, y: sy + 18, angle: 0.12 };
    }
    return { elbowX: sx - 22, elbowY: sy + 14, x: sx - 42, y: sy + 18, angle: 2.6 };
  }
  return { elbowX: sx - 18, elbowY: sy + 22, x: sx - 32, y: sy + 30, angle: 2.35 };
}

function drawCrescentBlade(ctx, x, y, angle, length, profile, glowing) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Hilt
  ctx.fillStyle = '#1b2234';
  ctx.strokeStyle = STAGE_COLORS.ink;
  ctx.lineWidth = 2.5;
  ctx.fillRect(-10, -4, 14, 8);
  ctx.strokeRect(-10, -4, 14, 8);

  // Curved razor shear blade
  if (glowing) {
    ctx.shadowColor = profile.bladeGlow;
    ctx.shadowBlur = 14;
  }
  ctx.fillStyle = glowing ? profile.bladeCore : profile.trim;
  ctx.beginPath();
  ctx.moveTo(4, -5);
  ctx.quadraticCurveTo(length * 0.55, -14, length, -2);
  ctx.quadraticCurveTo(length * 0.62, 6, 4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing cyan cutting edge
  ctx.strokeStyle = profile.accent;
  ctx.lineWidth = glowing ? 3.5 : 2;
  ctx.beginPath();
  ctx.moveTo(6, -4);
  ctx.quadraticCurveTo(length * 0.56, -13, length, -2);
  ctx.stroke();

  ctx.restore();
}

function drawKestrelAirSlashArc(ctx, sx, sy, reachPx, profile) {
  // Steep diagonal downward air slash aimed into the front-lower hitbox
  ctx.save();
  const radius = clamp(reachPx * 0.96, 78, 128);
  const cx = sx + 14;
  const cy = sy + 24;

  const grad = ctx.createRadialGradient(cx, cy, radius * 0.34, cx, cy, radius);
  grad.addColorStop(0, 'rgba(34, 230, 255, 0)');
  grad.addColorStop(0.62, 'rgba(34, 230, 255, 0.58)');
  grad.addColorStop(0.88, 'rgba(225, 253, 255, 0.95)');
  grad.addColorStop(1, 'rgba(34, 230, 255, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -0.35, 1.38);
  ctx.arc(cx - 12, cy - 10, radius * 0.66, 1.38, -0.35, true);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#e8feff';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.9, -0.25, 1.28);
  ctx.stroke();

  // Secondary sharp dive-cut wind trail cleanly off the outer blade arc
  ctx.strokeStyle = profile.accent;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx + 34, cy - 16);
  ctx.lineTo(cx + radius * 0.88, cy + radius * 0.54);
  ctx.stroke();
  ctx.restore();
}

function drawKestrelSlashArc(ctx, sx, sy, reachPx, moveKind, profile) {
  ctx.save();
  const radius = clamp(reachPx * 0.92, 72, 185);
  const centerX = sx + (moveKind === 'light' ? 16 : 24);
  const centerY = sy + (moveKind === 'heavy' ? 10 : -2);

  // Outer electric cyan crescent smear
  const grad = ctx.createRadialGradient(centerX, centerY, radius * 0.35, centerX, centerY, radius);
  grad.addColorStop(0, 'rgba(34, 230, 255, 0)');
  grad.addColorStop(0.62, moveKind === 'special' ? 'rgba(34, 230, 255, 0.72)' : 'rgba(34, 230, 255, 0.52)');
  grad.addColorStop(0.88, 'rgba(225, 253, 255, 0.94)');
  grad.addColorStop(1, 'rgba(34, 230, 255, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  const startA = moveKind === 'light' ? -0.68 : -1.05;
  const endA = moveKind === 'light' ? 0.58 : 0.92;
  ctx.arc(centerX, centerY, radius, startA, endA);
  ctx.arc(centerX - 18, centerY, radius * 0.68, endA, startA, true);
  ctx.closePath();
  ctx.fill();

  // Crisp bright comic slash rim
  ctx.strokeStyle = '#e8feff';
  ctx.lineWidth = moveKind === 'light' ? 3 : 5;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius * 0.9, startA + 0.1, endA - 0.1);
  ctx.stroke();

  if (moveKind === 'special') {
    // Double X-cross sonic cut lines for Special
    ctx.strokeStyle = profile.accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(centerX - 10, centerY - 46);
    ctx.lineTo(centerX + radius + 16, centerY + 38);
    ctx.moveTo(centerX - 10, centerY + 42);
    ctx.lineTo(centerX + radius + 16, centerY - 36);
    ctx.stroke();
  }
  ctx.restore();
}

// ============================================================================
// ANVIL (P2 default): Towering broad vermilion/gold chain-hammer juggernaut
// ============================================================================
function drawAnvilBody(ctx, p) {
  const { profile, state, stateFrame, move, moveKind, reachPx, t, hitFlash, isParryHero } = p;

  if (state === 'ko') {
    drawSprawledFighter(ctx, profile, true, t);
    return;
  }
  if (state === 'knockdown') {
    drawKnockdownFighter(ctx, profile, stateFrame, hitFlash, t);
    return;
  }

  const breath = Math.sin(t * 3.8 + 1.1) * 2.5;
  const walkCycle = state === 'walk' ? Math.sin(t * 10) : 0;
  const phase = move ? move.phase : null;

  let bodyLean = 0.06;
  let hipY = -78 + breath * 0.4;
  let hipX = 0;
  let leadLegX = 28 + walkCycle * 15;
  let trailLegX = -30 - walkCycle * 15;
  let leadFootY = 0;
  let trailFootY = 0;

  if (state === 'jump') {
    hipY = -88;
    bodyLean = 0.14;
    leadLegX = 22;
    leadFootY = -18;
    trailLegX = -24;
    trailFootY = -12;
  } else if (state === 'block' || state === 'blockstun') {
    hipY = -72;
    hipX = -6;
    bodyLean = -0.06;
    leadLegX = 26;
    trailLegX = -32;
  } else if (state === 'hitstun') {
    hipY = -78;
    hipX = -12;
    bodyLean = -0.26;
  } else if (state === 'win') {
    hipY = -82 + breath * 0.5;
    bodyLean = -0.04;
  } else if (state === 'attack') {
    const airborne = !p.onGround || moveKind === 'air';
    if (airborne) {
      leadFootY = -18;
      trailFootY = -14;
    }
    if (phase === 'startup') {
      hipY = airborne ? -90 : -74;
      hipX = -14;
      bodyLean = airborne ? -0.18 : -0.24;
      leadLegX = airborne ? 18 : 22;
      trailLegX = airborne ? -28 : -36;
    } else if (phase === 'active') {
      const lunge = moveKind === 'light' ? 6 : moveKind === 'air' ? 10 : moveKind === 'throw' ? 12 : moveKind === 'heavy' ? 12 : 16;
      hipY = airborne ? -84 : moveKind === 'special' ? -70 : -74;
      hipX = lunge;
      bodyLean = airborne ? 0.3 : moveKind === 'light' ? 0.18 : moveKind === 'throw' ? 0.3 : 0.26;
      leadLegX = airborne ? 26 : lunge + 28;
      trailLegX = airborne ? -28 : -32;
      if (airborne) {
        leadFootY = -10;
        trailFootY = -26;
      }
    } else {
      hipY = airborne ? -84 : -72;
      hipX = moveKind === 'throw' ? 12 : 8;
      bodyLean = moveKind === 'throw' ? 0.26 : 0.16;
      leadLegX = 28;
      trailLegX = -28;
    }
  }

  const shoulderX = hipX + Math.sin(bodyLean) * 62;
  const shoulderY = hipY - Math.cos(bodyLean) * 62;
  const headX = shoulderX + 4;
  const headY = shoulderY - 22;

  const outlineColor = hitFlash ? '#fff2e0' : isParryHero ? STAGE_COLORS.parryGold : STAGE_COLORS.ink;
  const armorFill = hitFlash ? '#4a322e' : profile.body;
  const plateFill = hitFlash ? '#ff9966' : profile.accent;
  const goldFill = hitFlash ? '#fff4b8' : profile.trim;

  // 1. Heavy rear steam-cape / furnace apron
  ctx.save();
  ctx.fillStyle = hitFlash ? '#6e2816' : profile.scarfShade;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(shoulderX - 18, shoulderY + 6);
  ctx.lineTo(shoulderX - 46, hipY + 34);
  ctx.lineTo(hipX - 16, hipY + 42);
  ctx.lineTo(hipX - 6, hipY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 2. Back heavy armored leg
  drawLimbSegment(ctx, hipX - 10, hipY + 6, (hipX + trailLegX) * 0.5 - 6, hipY * 0.48, 20, profile.bodyShade, outlineColor);
  drawLimbSegment(ctx, (hipX + trailLegX) * 0.5 - 6, hipY * 0.48, trailLegX, trailFootY - 8, 18, armorFill, outlineColor);
  drawBoot(ctx, trailLegX - 2, trailFootY, 26, 14, profile.accentDark, outlineColor);

  // 3. Back arm (heavy counterweight bracing arm)
  const backHandX = state === 'win' ? shoulderX - 36 : shoulderX - 28;
  const backHandY = state === 'win' ? shoulderY - 26 : shoulderY + 26;
  drawLimbSegment(ctx, shoulderX - 16, shoulderY + 8, shoulderX - 28, shoulderY + 18, 16, profile.bodyShade, outlineColor);
  drawLimbSegment(ctx, shoulderX - 28, shoulderY + 18, backHandX, backHandY, 15, armorFill, outlineColor);

  // 4. Front heavy armored leg
  drawLimbSegment(ctx, hipX + 10, hipY + 6, (hipX + leadLegX) * 0.5 + 10, hipY * 0.48, 22, armorFill, outlineColor);
  drawLimbSegment(ctx, (hipX + leadLegX) * 0.5 + 10, hipY * 0.48, leadLegX, leadFootY - 8, 19, plateFill, outlineColor);
  drawBoot(ctx, leadLegX + 2, leadFootY, 28, 14, goldFill, outlineColor);

  // 5. Broad hulking furnace-chassis torso
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(bodyLean);

  ctx.fillStyle = armorFill;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-24, 6);
  ctx.lineTo(-34, -60);
  ctx.lineTo(30, -64);
  ctx.lineTo(24, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Vermilion breastplate & glowing furnace core
  ctx.fillStyle = plateFill;
  ctx.beginPath();
  ctx.moveTo(-22, -56);
  ctx.lineTo(26, -58);
  ctx.lineTo(18, -22);
  ctx.lineTo(-14, -22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing molten core grille
  ctx.fillStyle = hitFlash ? '#ffffff' : goldFill;
  ctx.fillRect(-6, -48, 18, 16);
  ctx.strokeStyle = STAGE_COLORS.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(-6, -48, 18, 16);

  // Gold belt buckle
  ctx.fillStyle = goldFill;
  ctx.fillRect(-20, -8, 42, 11);
  ctx.strokeRect(-20, -8, 42, 11);

  // Twin exhaust stacks on back shoulder
  ctx.fillStyle = '#3b2e2c';
  ctx.fillRect(-38, -76, 10, 26);
  ctx.strokeRect(-38, -76, 10, 26);

  // Rising celebratory steam/ember puffs from exhaust when Anvil wins
  if (state === 'win') {
    for (let i = 0; i < 3; i++) {
      const phase = (t * 2.2 + i * 0.33) % 1;
      const sx = -33 - phase * 18;
      const sy = -80 - phase * 42;
      ctx.fillStyle = i === 0 ? 'rgba(255, 210, 102, 0.55)' : `rgba(255, 232, 200, ${0.42 * (1 - phase)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 4 + phase * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 6. Armored welding-helm head with single blazing amber optic visor
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(bodyLean * 0.35);

  ctx.fillStyle = armorFill;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-16, -18);
  ctx.lineTo(14, -18);
  ctx.lineTo(20, 0);
  ctx.lineTo(14, 14);
  ctx.lineTo(-16, 14);
  ctx.lineTo(-20, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold crown ridge
  ctx.fillStyle = goldFill;
  ctx.fillRect(-10, -22, 22, 6);
  ctx.strokeRect(-10, -22, 22, 6);

  // Glowing vermilion/gold horizontal optic slit
  ctx.fillStyle = hitFlash ? '#ffffff' : '#ffe066';
  ctx.fillRect(-2, -6, 19, 7);
  ctx.restore();

  // 7. Massive asymmetrical shoulder pauldron (instant Anvil silhouette landmark!)
  ctx.save();
  ctx.translate(shoulderX - 2, shoulderY - 6);
  ctx.rotate(bodyLean * 0.5);
  ctx.fillStyle = plateFill;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-26, -14);
  ctx.lineTo(18, -22);
  ctx.lineTo(28, 8);
  ctx.lineTo(-14, 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold trim stripe on pauldron
  ctx.fillStyle = goldFill;
  ctx.fillRect(-14, -8, 32, 7);
  ctx.restore();

  // 8. Lead piston arm + Giant Chain-Hammer / Forge Mace
  drawAnvilWeaponAndArm(ctx, {
    sx: shoulderX + 10,
    sy: shoulderY + 8,
    state,
    phase,
    moveKind,
    reachPx,
    profile,
    outlineColor,
    hitFlash,
    t,
  });
}

function drawAnvilWeaponAndArm(ctx, p) {
  const { sx, sy, state, phase, moveKind, reachPx, profile, outlineColor, hitFlash, t } = p;

  // Determine gauntlet and hammer head positions for maximum readability & reach contrast
  let handX = sx + 32;
  let handY = sy + 18;
  let hammerX = handX + 16;
  let hammerY = handY + 24;
  let chainMode = false;
  let hammerAngle = 0.45;
  let glowing = false;

  if (state === 'block' || state === 'blockstun') {
    handX = sx + 30;
    handY = sy - 6;
    hammerX = handX + 10;
    hammerY = handY - 12;
    hammerAngle = -1.35;
  } else if (state === 'hitstun') {
    handX = sx - 20;
    handY = sy + 12;
    hammerX = handX - 18;
    hammerY = handY + 24;
    hammerAngle = 2.4;
  } else if (state === 'win') {
    handX = sx + 18;
    handY = sy - 42;
    hammerX = handX + 14;
    hammerY = handY - 38;
    hammerAngle = -0.35;
    glowing = true;
  } else if (state === 'attack') {
    if (phase === 'startup') {
      if (moveKind === 'air') {
        // Overhead mid-air hammer hoist telegraph
        handX = sx - 8;
        handY = sy - 38;
        hammerX = sx - 24;
        hammerY = sy - 68;
        hammerAngle = -1.6;
        glowing = true;
      } else if (moveKind === 'throw') {
        // Two-handed reach-in clinch telegraph
        handX = sx + 38;
        handY = sy - 8;
        hammerX = sx - 16;
        hammerY = sy + 28;
        hammerAngle = 2.1;
      } else {
        // Dramatic rear wind-up telegraph!
        handX = sx - 32;
        handY = sy - 16;
        hammerX = sx - 64;
        hammerY = sy - 40;
        hammerAngle = -2.3;
        glowing = true;
      }
    } else if (phase === 'active') {
      glowing = true;
      if (moveKind === 'air') {
        // Overhead downward meteor hammer slam into front-below hitbox
        handX = sx + clamp(reachPx * 0.56, 44, 62);
        handY = sy + 28;
        hammerX = Math.max(sx + 68, reachPx - 14);
        hammerY = sy + 56;
        hammerAngle = 0.85;
      } else if (moveKind === 'throw') {
        handX = sx + clamp(reachPx - 14, 52, 68);
        handY = sy - 10;
        hammerX = sx - 12;
        hammerY = sy + 32;
        hammerAngle = 2.0;
      } else if (moveKind === 'light') {
        // Short, snappy armored piston jab
        handX = sx + clamp(reachPx - 36, 48, 72);
        handY = sy - 2;
        hammerX = handX + 18;
        hammerY = handY;
        hammerAngle = 0;
      } else if (moveKind === 'heavy') {
        // HUGE extending Chain Breaker swing reaching full heavy hitbox!
        chainMode = true;
        handX = sx + 44;
        handY = sy - 2;
        hammerX = Math.max(sx + 108, reachPx - 14);
        hammerY = sy + 2;
        hammerAngle = 0.06;
      } else {
        // SPECIAL: Forge Slam molten shockwave surge
        chainMode = true;
        handX = sx + 50;
        handY = sy + 12;
        hammerX = Math.max(sx + 122, reachPx - 12);
        hammerY = sy + 36;
        hammerAngle = 0.42;
      }
    } else {
      // Heavy recovery lag — hammer dropped low and forward
      handX = sx + 38;
      handY = sy + 34;
      hammerX = sx + 74;
      hammerY = sy + 64;
      chainMode = moveKind !== 'light';
      hammerAngle = 1.05;
    }
  }

  // Draw lead armored bicep + oversized piston gauntlet
  drawLimbSegment(ctx, sx, sy, (sx + handX) * 0.5, (sy + handY) * 0.5 + 8, 17, profile.body, outlineColor);
  drawLimbSegment(ctx, (sx + handX) * 0.5, (sy + handY) * 0.5 + 8, handX, handY, 18, profile.accent, outlineColor);

  // Oversized brass piston fist
  ctx.save();
  ctx.translate(handX, handY);
  ctx.fillStyle = hitFlash ? '#ffffff' : profile.trim;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Draw connecting iron chain links during heavy/special extension
  if (chainMode) {
    drawGlowingChain(ctx, handX, handY, hammerX, hammerY, profile, glowing);
  } else {
    // Solid steel handle
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(hammerX, hammerY);
    ctx.stroke();
    ctx.strokeStyle = '#6f798c';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Massive Forge Hammer / Wrecking Mace Head
  drawHammerHead(ctx, hammerX, hammerY, hammerAngle, profile, outlineColor, glowing, moveKind === 'heavy' || moveKind === 'special' || moveKind === 'air');

  // Startup charge or active molten sweep / violet guard-break grab / aerial smash arc
  if (state === 'attack' && phase === 'startup') {
    drawStartupGlint(ctx, moveKind === 'throw' ? handX : hammerX, moveKind === 'throw' ? handY : hammerY, moveKind === 'throw' ? STAGE_COLORS.throwViolet : profile.trim, moveKind);
  } else if (state === 'attack' && phase === 'active') {
    if (moveKind === 'throw') {
      drawThrowGrabArc(ctx, sx, sy, reachPx);
    } else if (moveKind === 'air') {
      drawAnvilAirSmashArc(ctx, sx, sy, hammerX, hammerY, profile);
    } else {
      drawAnvilImpactTrail(ctx, sx, sy, hammerX, hammerY, moveKind, profile, t);
    }
  }
}

function drawGlowingChain(ctx, x1, y1, x2, y2, profile, glowing) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(3, Math.floor(dist / 16));
  const angle = Math.atan2(dy, dx);

  ctx.save();
  if (glowing) {
    ctx.shadowColor = profile.accent;
    ctx.shadowBlur = 10;
  }
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    const lx = lerp(x1, x2, f);
    const ly = lerp(y1, y2, f);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);
    ctx.strokeStyle = STAGE_COLORS.ink;
    ctx.lineWidth = 6;
    ctx.strokeRect(-7, -4, 14, 8);
    ctx.strokeStyle = i % 2 === 0 ? profile.trim : '#b0bac9';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-7, -4, 14, 8);
    ctx.restore();
  }
  ctx.restore();
}

function drawHammerHead(ctx, x, y, angle, profile, outlineColor, glowing, bigMode) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const w = bigMode ? 38 : 26;
  const h = bigMode ? 48 : 34;

  if (glowing) {
    ctx.shadowColor = profile.accent;
    ctx.shadowBlur = 18;
  }

  // Heavy iron anvil head
  ctx.fillStyle = '#2d2424';
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -h * 0.5);
  ctx.lineTo(w * 0.45, -h * 0.56);
  ctx.lineTo(w * 0.56, 0);
  ctx.lineTo(w * 0.45, h * 0.56);
  ctx.lineTo(-w * 0.5, h * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing molten striking face
  ctx.fillStyle = glowing ? profile.bladeCore : profile.accent;
  ctx.fillRect(w * 0.2, -h * 0.42, w * 0.28, h * 0.84);

  // Brass gear rivet center
  ctx.fillStyle = profile.trim;
  ctx.beginPath();
  ctx.arc(-w * 0.05, 0, bigMode ? 8 : 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawAnvilAirSmashArc(ctx, sx, sy, hx, hy, profile) {
  // Overhead molten arc sweeping steeply down into front-below hitbox
  ctx.save();
  const radius = Math.max(82, Math.hypot(hx - sx, hy - sy) + 22);
  const cx = sx + 8;
  const cy = sy + 12;

  const grad = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius);
  grad.addColorStop(0, 'rgba(255, 94, 43, 0)');
  grad.addColorStop(0.58, 'rgba(255, 94, 43, 0.62)');
  grad.addColorStop(0.88, 'rgba(255, 224, 128, 0.94)');
  grad.addColorStop(1, 'rgba(255, 94, 43, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -1.15, 1.02);
  ctx.arc(cx - 10, cy - 6, radius * 0.62, 1.02, -1.15, true);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#fff0b8';
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.9, -1.0, 0.92);
  ctx.stroke();

  // Glowing impact cone under descending hammer head
  ctx.strokeStyle = profile.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx - 14, hy + 18);
  ctx.lineTo(hx + 22, hy + 24);
  ctx.stroke();
  ctx.restore();
}

function drawAnvilImpactTrail(ctx, sx, sy, hx, hy, moveKind, profile) {
  ctx.save();
  const reach = Math.max(76, hx - sx + 26);

  if (moveKind === 'light') {
    // Crisp forward piston punch shock-cone
    const grad = ctx.createLinearGradient(sx + 20, sy, hx + 32, hy);
    grad.addColorStop(0, 'rgba(255, 110, 43, 0)');
    grad.addColorStop(0.7, 'rgba(255, 184, 56, 0.72)');
    grad.addColorStop(1, 'rgba(255, 245, 200, 0.95)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(sx + 28, sy - 18);
    ctx.lineTo(hx + 34, hy);
    ctx.lineTo(sx + 28, sy + 18);
    ctx.closePath();
    ctx.fill();
  } else {
    // Massive fiery sweeping arc for Heavy & Special!
    const grad = ctx.createRadialGradient(sx + 18, sy, reach * 0.35, sx + 18, sy, reach);
    grad.addColorStop(0, 'rgba(255, 94, 43, 0)');
    grad.addColorStop(0.6, 'rgba(255, 94, 43, 0.58)');
    grad.addColorStop(0.88, 'rgba(255, 224, 128, 0.92)');
    grad.addColorStop(1, 'rgba(255, 94, 43, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx + 18, sy + 6, reach, -0.92, 0.88);
    ctx.arc(sx - 6, sy + 6, reach * 0.64, 0.88, -0.92, true);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#fff0b8';
    ctx.lineWidth = moveKind === 'special' ? 6 : 4.5;
    ctx.beginPath();
    ctx.arc(sx + 18, sy + 6, reach * 0.92, -0.78, 0.75);
    ctx.stroke();

    if (moveKind === 'special') {
      // Ground molten shockwave plume at hammer strike zone
      ctx.fillStyle = 'rgba(255, 184, 56, 0.78)';
      ctx.beginPath();
      ctx.moveTo(hx - 40, 0);
      ctx.lineTo(hx, -46);
      ctx.lineTo(hx + 46, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff5cf';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ============================================================================
// Shared fighter helper parts (limbs, boots, guards, sprawled KO, portraits)
// ============================================================================
function drawLimbSegment(ctx, x1, y1, x2, y2, width, fillColor, outlineColor) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = width + 5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = fillColor;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawBoot(ctx, x, y, w, h, color, outlineColor) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.45, y - h);
  ctx.lineTo(x + w * 0.3, y - h);
  ctx.lineTo(x + w * 0.65, y);
  ctx.lineTo(x - w * 0.5, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawThrowGrabArc(ctx, sx, sy, reachPx) {
  // Electric violet-gold clinch bracket showing unmistakable guard-break throw reach
  ctx.save();
  const gx = sx + clamp(reachPx * 0.72, 46, 78);
  const gy = sy - 2;

  ctx.shadowColor = STAGE_COLORS.throwViolet;
  ctx.shadowBlur = 14;

  // Dual closing grab claws / shock brackets
  ctx.strokeStyle = STAGE_COLORS.throwViolet;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(gx, gy, 34, -1.15, -0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(gx, gy, 34, 0.2, 1.15);
  ctx.stroke();

  ctx.strokeStyle = STAGE_COLORS.throwCore;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(gx, gy, 24, -0.95, 0.95);
  ctx.stroke();
  ctx.restore();
}

function drawStartupGlint(ctx, x, y, color, moveKind) {
  const size = moveKind === 'light' ? 12 : moveKind === 'heavy' ? 20 : 28;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.22, -size * 0.22);
  ctx.lineTo(size, 0);
  ctx.lineTo(size * 0.22, size * 0.22);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * 0.22, size * 0.22);
  ctx.lineTo(-size, 0);
  ctx.lineTo(-size * 0.22, -size * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGuardShield(ctx, profile, blockFlash, t) {
  const pulse = 0.85 + Math.sin(t * 16) * 0.12;
  ctx.save();
  ctx.translate(46, -86);

  // Translucent angled guard energy barrier
  ctx.fillStyle = blockFlash ? 'rgba(255, 255, 255, 0.55)' : `${profile.accent}38`;
  ctx.strokeStyle = blockFlash ? '#ffffff' : profile.accent;
  ctx.lineWidth = blockFlash ? 4.5 : 3;

  ctx.beginPath();
  ctx.moveTo(-6, -64);
  ctx.lineTo(14, -46);
  ctx.lineTo(18, 44);
  ctx.lineTo(-6, 62);
  ctx.lineTo(-14, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner hexagon energy lines
  ctx.globalAlpha = 0.55 * pulse;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-4, -36);
  ctx.lineTo(12, -20);
  ctx.lineTo(12, 20);
  ctx.lineTo(-4, 36);
  ctx.stroke();
  ctx.restore();
}

function drawParryShield(ctx, profile, t) {
  ctx.save();
  ctx.translate(54, -92);
  const pulse = 1 + Math.sin(t * 36) * 0.08;
  ctx.scale(pulse, pulse);

  ctx.shadowColor = STAGE_COLORS.parryGold;
  ctx.shadowBlur = 24;

  // Outer golden diamond parry crest
  ctx.fillStyle = 'rgba(255, 245, 194, 0.42)';
  ctx.strokeStyle = STAGE_COLORS.parryGold;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.lineTo(38, 0);
  ctx.lineTo(0, 78);
  ctx.lineTo(-26, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp inner white core ring
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(4, 0, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawKnockdownFighter(ctx, profile, stateFrame, hitFlash, t) {
  // Dynamic reeling knockback pose (distinct from flat KO) so launched fighters read clearly even near the attacker
  const isAnvil = profile.id === 'anvil';
  const settle = clamp((stateFrame || 0) / 14, 0, 1);
  const offsetX = lerp(-72, -44, settle);
  const offsetY = lerp(-62, -26, settle);
  const tilt = lerp(-0.92, -1.24, settle);
  const outline = hitFlash ? '#fff2e0' : STAGE_COLORS.ink;

  ctx.save();
  ctx.translate(offsetX, offsetY);

  // Subtle knockback speed streaks behind the launched fighter
  ctx.strokeStyle = profile.accentBright;
  ctx.globalAlpha = 0.5 * (1 - settle * 0.5);
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    const sy = -22 + i * 18;
    ctx.beginPath();
    ctx.moveTo(22, sy);
    ctx.lineTo(54 + i * 8, sy - 6);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.rotate(tilt);

  // Bent reeling legs
  const legW = isAnvil ? 18 : 13;
  drawLimbSegment(ctx, -4, 18, 22, 48, legW, profile.body, outline);
  drawLimbSegment(ctx, 22, 48, 8, 74, legW - 2, profile.accent, outline);
  drawLimbSegment(ctx, -10, 14, -22, 54, legW - 2, profile.bodyShade, outline);

  // Torso with bright accent armor/chest so silhouette separates from attacker and floor
  ctx.fillStyle = profile.body;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 3.5;
  const tw = isAnvil ? 56 : 40;
  const th = isAnvil ? 62 : 52;
  drawRoundedRect(ctx, -tw * 0.5, -th + 16, tw, th, 8);
  ctx.fill();
  ctx.stroke();

  // Bright chest plate / accent band
  ctx.fillStyle = profile.accent;
  ctx.fillRect(-tw * 0.36, -th + 24, tw * 0.72, isAnvil ? 26 : 18);
  ctx.strokeRect(-tw * 0.36, -th + 24, tw * 0.72, isAnvil ? 26 : 18);

  if (isAnvil) {
    // Prominent vermilion/gold shoulder pauldron
    ctx.fillStyle = profile.trim;
    ctx.fillRect(-tw * 0.45, -th + 14, 24, 14);
    ctx.strokeRect(-tw * 0.45, -th + 14, 24, 14);
  }

  // Flailing arms
  drawLimbSegment(ctx, 10, -th + 28, 38, -th + 6, isAnvil ? 14 : 10, profile.accent, outline);
  drawLimbSegment(ctx, -14, -th + 28, -38, -th + 10, isAnvil ? 13 : 9, profile.bodyShade, outline);

  // Head + bright visor
  ctx.fillStyle = isAnvil ? profile.body : profile.trim;
  ctx.beginPath();
  ctx.arc(0, -th - 2, isAnvil ? 17 : 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isAnvil ? '#ffe066' : profile.accent;
  ctx.fillRect(2, -th - 7, 15, 6);

  ctx.restore();
}

function drawSprawledFighter(ctx, profile, isKo, t) {
  ctx.save();
  const isAnvil = profile.id === 'anvil';
  const scaleW = isAnvil ? 1.15 : 1.0;

  if (!isAnvil) {
    // Kestrel's splayed cyan scarf trailing behind KO body
    ctx.fillStyle = profile.scarfShade;
    ctx.strokeStyle = STAGE_COLORS.ink;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(16, -24);
    ctx.quadraticCurveTo(46, -34, 78, -10);
    ctx.lineTo(66, -2);
    ctx.quadraticCurveTo(40, -18, 12, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Sprawled body resting on the stage floor
  ctx.fillStyle = profile.body;
  ctx.strokeStyle = STAGE_COLORS.ink;
  ctx.lineWidth = 3.2;

  // Bent legs
  drawRoundedRect(ctx, -84 * scaleW, -20, 56 * scaleW, 18, 7);
  ctx.fill();
  ctx.stroke();

  // Boot highlight
  ctx.fillStyle = profile.accent;
  ctx.fillRect(-82 * scaleW, -18, 14, 14);
  ctx.strokeRect(-82 * scaleW, -18, 14, 14);

  // Torso
  ctx.fillStyle = profile.body;
  drawRoundedRect(ctx, -30 * scaleW, -32, 58 * scaleW, 30, 8);
  ctx.fill();
  ctx.stroke();

  // Signature chest/pauldron detail
  ctx.fillStyle = profile.accent;
  ctx.fillRect(-16 * scaleW, -28, 30 * scaleW, isAnvil ? 16 : 11);
  ctx.strokeRect(-16 * scaleW, -28, 30 * scaleW, isAnvil ? 16 : 11);

  if (isAnvil) {
    ctx.fillStyle = profile.trim;
    ctx.fillRect(-26 * scaleW, -32, 12, 26);
    ctx.strokeRect(-26 * scaleW, -32, 12, 26);
  }

  // Head with iconic hood/helm silhouette
  ctx.fillStyle = isAnvil ? profile.body : profile.trim;
  ctx.beginPath();
  ctx.arc(38 * scaleW, -16, isAnvil ? 16 : 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (!isAnvil) {
    // Hood crest on KO head
    ctx.fillStyle = profile.body;
    ctx.beginPath();
    ctx.moveTo(28, -28);
    ctx.lineTo(44, -36);
    ctx.lineTo(42, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Dimmed visor
  ctx.fillStyle = isKo ? '#5c6a82' : profile.accent;
  ctx.fillRect(36 * scaleW, -20, 14, 5);

  // Fallen signature weapon resting beside fighter
  if (isAnvil) {
    ctx.fillStyle = '#2d2424';
    ctx.strokeStyle = STAGE_COLORS.ink;
    ctx.lineWidth = 2.5;
    ctx.fillRect(62, -22, 24, 18);
    ctx.strokeRect(62, -22, 24, 18);
    ctx.fillStyle = profile.accent;
    ctx.fillRect(80, -20, 5, 14);
  } else {
    ctx.strokeStyle = profile.accent;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(52, -4);
    ctx.quadraticCurveTo(74, -12, 92, -6);
    ctx.stroke();
  }

  // Subtle KO dizzy stars orbiting above head
  if (isKo) {
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + (i * Math.PI * 2) / 3;
      const sx = 38 * scaleW + Math.cos(a) * 19;
      const sy = -44 + Math.sin(a) * 6;
      ctx.fillStyle = STAGE_COLORS.gold;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ============================================================================
// Reusable crisp vector portrait for HUD, Title, Select, and Result screens
// ============================================================================
export function drawFighterPortrait(ctx, profile, cx, cy, size, facing = 1, lowHp = false) {
  ctx.save();
  ctx.translate(cx, cy);

  // Portrait badge background
  const half = size * 0.5;
  ctx.beginPath();
  ctx.rect(-half, -half, size, size);
  ctx.clip();

  const bgGrad = ctx.createLinearGradient(-half, -half, half, half);
  bgGrad.addColorStop(0, lowHp ? '#3b111c' : '#141a2c');
  bgGrad.addColorStop(1, profile.accentDark);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(-half, -half, size, size);

  // Diagonal speed stripe behind portrait
  ctx.fillStyle = `${profile.accent}30`;
  ctx.beginPath();
  ctx.moveTo(-half, half);
  ctx.lineTo(half * 0.25, -half);
  ctx.lineTo(half, -half);
  ctx.lineTo(-half * 0.15, half);
  ctx.closePath();
  ctx.fill();

  ctx.scale(facing * (size / 76), size / 76);

  if (profile.id === 'anvil') {
    // Broad pauldron + armored welding helm portrait
    ctx.fillStyle = profile.accent;
    ctx.strokeStyle = STAGE_COLORS.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-34, 38);
    ctx.lineTo(-26, 6);
    ctx.lineTo(28, 12);
    ctx.lineTo(36, 38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = profile.body;
    ctx.beginPath();
    ctx.moveTo(-18, -22);
    ctx.lineTo(16, -22);
    ctx.lineTo(24, -2);
    ctx.lineTo(16, 18);
    ctx.lineTo(-18, 18);
    ctx.lineTo(-24, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = profile.trim;
    ctx.fillRect(-10, -28, 22, 7);
    ctx.strokeRect(-10, -28, 22, 7);

    // Blazing optic slit
    ctx.fillStyle = '#ffe573';
    ctx.fillRect(-2, -6, 22, 8);
  } else {
    // Kestrel flowing scarf + sleek hooded visor portrait
    ctx.fillStyle = profile.scarf;
    ctx.strokeStyle = STAGE_COLORS.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-36, 38);
    ctx.lineTo(-24, 6);
    ctx.lineTo(24, 10);
    ctx.lineTo(30, 38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Swept hair crest
    ctx.fillStyle = profile.body;
    ctx.beginPath();
    ctx.moveTo(-8, -22);
    ctx.lineTo(-34, -26);
    ctx.lineTo(-22, -6);
    ctx.lineTo(-30, 8);
    ctx.lineTo(-8, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ivory face/mask
    ctx.fillStyle = profile.trim;
    ctx.beginPath();
    ctx.moveTo(-12, -22);
    ctx.lineTo(14, -18);
    ctx.lineTo(20, 4);
    ctx.lineTo(6, 18);
    ctx.lineTo(-14, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Electric cyan visor
    ctx.fillStyle = profile.accent;
    ctx.beginPath();
    ctx.moveTo(-1, -7);
    ctx.lineTo(20, -4);
    ctx.lineTo(17, 4);
    ctx.lineTo(-3, 2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}
