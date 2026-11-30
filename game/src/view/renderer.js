// Main Canvas 2D renderer entry point for LAST FRAME (CONTRACT.md §5).
// Manages responsive 1280x720 letterbox scaling, DPR backing store, and screen/match dispatch.

import { STAGE_WIDTH, STAGE_HEIGHT } from './palette.js';
import { drawStage } from './stage.js';
import { drawFighter } from './fighter.js';
import { createEffectSystem } from './effects.js';
import { createHudState, drawHud } from './hud.js';
import {
  drawTitleScreen,
  drawSelectScreen,
  drawResultScreen,
  drawPauseOverlay,
} from './screens.js';

export function createRenderer(canvas) {
  if (!canvas) {
    throw new Error('createRenderer requires a valid HTMLCanvasElement');
  }
  const ctx = canvas.getContext('2d');
  const effects = createEffectSystem();
  const hudState = createHudState();

  const viewport = {
    cssWidth: STAGE_WIDTH,
    cssHeight: STAGE_HEIGHT,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    muted: false,
  };

  function resize() {
    const parent = canvas.parentElement;
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
    const cssW = Math.max(
      1,
      Math.round(
        (rect && rect.width > 1 ? rect.width : parent ? parent.clientWidth : window.innerWidth) || STAGE_WIDTH
      )
    );
    const cssH = Math.max(
      1,
      Math.round(
        (rect && rect.height > 1 ? rect.height : parent ? parent.clientHeight : window.innerHeight) || STAGE_HEIGHT
      )
    );
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const scale = Math.min(cssW / STAGE_WIDTH, cssH / STAGE_HEIGHT);
    viewport.cssWidth = cssW;
    viewport.cssHeight = cssH;
    viewport.dpr = dpr;
    viewport.scale = scale;
    viewport.offsetX = (cssW - STAGE_WIDTH * scale) * 0.5;
    viewport.offsetY = (cssH - STAGE_HEIGHT * scale) * 0.5;
  }

  function beginLogicalFrame(clear = true) {
    // Keep canvas synced even if layout changed without firing window resize
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
    if (
      rect &&
      rect.width > 1 &&
      rect.height > 1 &&
      (Math.abs(rect.width - viewport.cssWidth) > 1 || Math.abs(rect.height - viewport.cssHeight) > 1)
    ) {
      resize();
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (clear) {
      ctx.fillStyle = '#05070d';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const s = viewport.scale * viewport.dpr;
    const ox = viewport.offsetX * viewport.dpr;
    const oy = viewport.offsetY * viewport.dpr;

    ctx.save();
    ctx.setTransform(s, 0, 0, s, ox, oy);
    ctx.beginPath();
    ctx.rect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    ctx.clip();
  }

  function endLogicalFrame() {
    ctx.restore();
  }

  function drawTitle(ui = null, t = 0) {
    beginLogicalFrame();
    drawTitleScreen(ctx, ui, t);
    endLogicalFrame();
  }

  function drawSelect(ui = null, t = 0) {
    beginLogicalFrame();
    drawSelectScreen(ctx, ui, t);
    endLogicalFrame();
  }

  function drawMatch(match, events = [], t = 0, ui = null) {
    if (!match) return;

    if (ui && typeof ui.muted === 'boolean') {
      viewport.muted = ui.muted;
    }

    effects.ingest(match, events);
    if (Array.isArray(events)) {
      for (const ev of events) {
        if (ev && ev.type === 'fight') {
          hudState.fightBannerTimer = 26;
        }
      }
    }

    const parryActive = effects.state.parryTimer > 0;
    const f0 = match.fighters && match.fighters[0];
    const f1 = match.fighters && match.fighters[1];
    const lowHp =
      (f0 && f0.hp / (f0.maxHp || 100) < 0.25) ||
      (f1 && f1.hp / (f1.maxHp || 100) < 0.25);
    const lowTime = (match.timer ?? 3600) <= 600 && match.phase === 'fight';
    const dangerPulse = lowHp || lowTime ? 0.5 + 0.5 * Math.sin(t * 8) : 0;

    beginLogicalFrame();

    // World layer with camera shake
    ctx.save();
    ctx.translate(effects.state.shakeX, effects.state.shakeY);

    drawStage(ctx, t, { parryActive, dangerPulse });

    // Layer attacking fighter on top so weapons & slash arcs read cleanly
    if (f0 && f1) {
      const f0OnTop = f0.state === 'attack' && f1.state !== 'attack';
      if (f0OnTop) {
        drawFighter(ctx, f1, t, effects.state);
        drawFighter(ctx, f0, t, effects.state);
      } else {
        drawFighter(ctx, f0, t, effects.state);
        drawFighter(ctx, f1, t, effects.state);
      }
    } else if (f0) {
      drawFighter(ctx, f0, t, effects.state);
    }

    effects.drawWorldEffects(ctx, match, t);
    ctx.restore();

    // Screen-space cinema parry / flash overlay + arcade HUD
    effects.drawScreenOverlay(ctx, match, t);
    drawHud(ctx, match, t, hudState, { muted: viewport.muted });

    endLogicalFrame();
  }

  function drawResult(match, ui = null, t = 0) {
    beginLogicalFrame();
    drawResultScreen(ctx, match, ui, t);
    endLogicalFrame();
  }

  function drawPause(ui = null, t = 0) {
    // Overlay onto the already-drawn match canvas without wiping the battle behind it
    beginLogicalFrame(false);
    drawPauseOverlay(ctx, ui, t);
    endLogicalFrame();
  }

  function clientToLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
    const x = (clientX - rect.left - viewport.offsetX) / (viewport.scale || 1);
    const y = (clientY - rect.top - viewport.offsetY) / (viewport.scale || 1);
    return { x, y };
  }

  function setMuted(muted) {
    viewport.muted = Boolean(muted);
  }

  function reset() {
    effects.reset();
    hudState.trailHp[0] = 1;
    hudState.trailHp[1] = 1;
    hudState.fightBannerTimer = 0;
  }

  const onResize = () => resize();
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('resize', onResize);
  }
  resize();

  function dispose() {
    if (typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('resize', onResize);
    }
  }

  return {
    drawTitle,
    drawSelect,
    drawMatch,
    drawResult,
    drawPause,
    setMuted,
    reset,
    resize,
    toLogical: clientToLogical,
    clientToLogical,
    dispose,
  };
}
