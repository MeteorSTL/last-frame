// Pure Web Audio procedural SFX and dynamic fight BGM for LAST FRAME (CONTRACT.md §5).
// Lazy-initialized after user gesture; never throws when autoplay or Web Audio is unavailable.

export function createAudio() {
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let bgmGain = null;
  let noiseBuffer = null;

  let muted = false;
  let musicWanted = false;
  let bgmTimer = null;
  let bgmStep = 0;
  let unlocked = false;

  const BASS_PATTERN = [55, 55, 0, 55, 65.41, 0, 73.42, 65.41, 55, 55, 0, 82.41, 73.42, 0, 65.41, 49];
  const LEAD_PATTERN = [220, 0, 261.63, 0, 293.66, 329.63, 0, 261.63, 220, 0, 329.63, 0, 392.0, 329.63, 293.66, 0];

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        try {
          ctx.resume().catch(() => {});
        } catch {
          // Ignore autoplay restriction errors
        }
      }
      return ctx;
    }

    try {
      const AudioCtor =
        typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtor) return null;

      ctx = new AudioCtor();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.72;
      masterGain.connect(ctx.destination);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.85;
      sfxGain.connect(masterGain);

      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.24;
      bgmGain.connect(masterGain);

      // Reusable 0.6s white-noise buffer for percussion, slashes, and impacts
      const sampleCount = Math.floor(ctx.sampleRate * 0.6);
      noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      return ctx;
    } catch {
      return null;
    }
  }

  function unlock() {
    unlocked = true;
    const c = ensureContext();
    if (c && musicWanted && !bgmTimer) {
      startMusicLoop();
    }
  }

  function onFirstGesture() {
    unlock();
    removeGestureListeners();
  }

  function removeGestureListeners() {
    if (typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('keydown', onFirstGesture, true);
      window.removeEventListener('pointerdown', onFirstGesture, true);
    }
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', onFirstGesture, true);
    window.addEventListener('pointerdown', onFirstGesture, true);
  }

  function playTone(freqStart, freqEnd, duration, type, volume, target = sfxGain, delay = 0) {
    if (!ctx || !target || muted) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.012, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(target);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Safe no-op
    }
  }

  function playNoise(duration, filterType, freqStart, freqEnd, volume, target = sfxGain, delay = 0) {
    if (!ctx || !noiseBuffer || !target || muted) return;
    try {
      const now = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
      if (freqEnd !== freqStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
      }

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(target);
      src.start(now);
      src.stop(now + duration + 0.02);
    } catch {
      // Safe no-op
    }
  }

  function play(event) {
    if (!event || muted || !unlocked) return;
    const c = ensureContext();
    if (!c) return;

    const type = typeof event === 'string' ? event : event.type;
    if (!type) return;

    const moveStr = String(event.move || '').toLowerCase();
    const isHeavy = moveStr.includes('heavy') || (event.damage || 0) >= 14;
    const isSpecial = moveStr.includes('special');
    const isThrow = moveStr.includes('throw');
    const isAir = moveStr.includes('air');

    switch (type) {
      case 'move':
        if (isAir) {
          playTone(540, 175, 0.14, 'triangle', 0.2);
          playNoise(0.13, 'bandpass', 2600, 680, 0.24);
        } else if (isThrow) {
          playNoise(0.08, 'bandpass', 1500, 620, 0.2);
          playTone(340, 520, 0.08, 'triangle', 0.16);
        } else if (isSpecial) {
          playTone(220, 680, 0.22, 'sawtooth', 0.22);
          playNoise(0.2, 'bandpass', 2400, 620, 0.24);
        } else if (isHeavy) {
          playTone(170, 68, 0.19, 'triangle', 0.24);
          playNoise(0.18, 'bandpass', 1200, 280, 0.28);
        } else {
          playNoise(0.09, 'highpass', 1800, 900, 0.18);
          playTone(420, 210, 0.07, 'sine', 0.12);
        }
        break;

      case 'throw':
        // Clinch snap + guard-shatter chime + heavy floor slam thud
        playNoise(0.06, 'bandpass', 2600, 900, 0.3);
        playTone(620, 310, 0.14, 'sawtooth', 0.22, sfxGain, 0.02);
        playTone(125, 32, 0.34, 'sine', 0.56, sfxGain, 0.06);
        playNoise(0.2, 'lowpass', 1100, 200, 0.36, sfxGain, 0.06);
        break;

      case 'whiff':
        playNoise(0.07, 'bandpass', 900, 420, 0.1);
        break;

      case 'hit':
        if (isHeavy || isSpecial || event.counter) {
          playTone(145, 36, 0.24, 'sine', 0.52);
          playTone(320, 88, 0.14, 'sawtooth', 0.24);
          playNoise(0.16, 'lowpass', 2800, 450, 0.42);
          if (event.counter) {
            playTone(760, 1140, 0.16, 'triangle', 0.22, sfxGain, 0.03);
          }
        } else if (isAir) {
          playTone(170, 46, 0.16, 'sine', 0.46);
          playTone(420, 130, 0.1, 'triangle', 0.2);
          playNoise(0.12, 'bandpass', 2600, 650, 0.34);
        } else {
          playTone(190, 58, 0.12, 'sine', 0.4);
          playNoise(0.09, 'bandpass', 2400, 800, 0.3);
        }
        break;

      case 'block':
        playTone(480, 290, 0.09, 'square', 0.18);
        playNoise(0.07, 'bandpass', 3200, 1400, 0.22);
        break;

      case 'parry':
        // Iconic LAST FRAME crystalline chime + sub time-freeze drop + film shutter click!
        playNoise(0.04, 'highpass', 4200, 2400, 0.32);
        playTone(1320, 1760, 0.34, 'triangle', 0.34, sfxGain, 0.01);
        playTone(1980, 2640, 0.28, 'sine', 0.22, sfxGain, 0.02);
        playTone(150, 34, 0.38, 'sine', 0.56, sfxGain, 0.0);
        break;

      case 'jump':
        playTone(190, 410, 0.11, 'sine', 0.16);
        break;

      case 'land':
        playTone(95, 42, 0.08, 'sine', 0.18);
        playNoise(0.05, 'lowpass', 480, 180, 0.14);
        break;

      case 'roundIntro':
        playTone(220, 220, 0.18, 'sawtooth', 0.18, sfxGain, 0);
        playTone(330, 330, 0.24, 'sawtooth', 0.22, sfxGain, 0.14);
        break;

      case 'fight':
        playTone(440, 660, 0.28, 'sawtooth', 0.26, sfxGain, 0);
        playTone(660, 880, 0.32, 'triangle', 0.24, sfxGain, 0.06);
        playNoise(0.14, 'bandpass', 1800, 900, 0.2);
        break;

      case 'ko':
        playTone(130, 26, 0.55, 'sine', 0.62);
        playTone(240, 52, 0.45, 'sawtooth', 0.28);
        playNoise(0.35, 'lowpass', 1800, 220, 0.44);
        break;

      case 'roundEnd':
      case 'matchEnd': {
        const notes = type === 'matchEnd' ? [330, 440, 554.37, 659.25, 880] : [330, 440, 659.25];
        notes.forEach((n, idx) => {
          playTone(n, n, 0.24, 'triangle', 0.2, sfxGain, idx * 0.09);
        });
        break;
      }

      case 'timeWarning':
        playTone(880, 880, 0.07, 'square', 0.14);
        break;

      case 'menuMove':
      case 'uiMove':
        playTone(540, 620, 0.05, 'triangle', 0.12);
        break;

      case 'menuConfirm':
      case 'uiConfirm':
        playTone(520, 780, 0.09, 'triangle', 0.18);
        playTone(780, 1040, 0.11, 'sine', 0.15, sfxGain, 0.06);
        break;

      default:
        break;
    }
  }

  function startMusicLoop() {
    if (bgmTimer || !musicWanted || !unlocked) return;
    const stepMs = Math.round((60 / 126 / 4) * 1000); // 16th-note pulse at 126 BPM
    bgmTimer = setInterval(() => {
      if (muted || !musicWanted || !ctx || ctx.state !== 'running') return;
      const step = bgmStep % 16;

      // Kick on 0, 4, 8, 12
      if (step % 4 === 0) {
        playTone(118, 38, 0.11, 'sine', 0.34, bgmGain);
      }
      // Snare / rim crack on 4 and 12
      if (step === 4 || step === 12) {
        playNoise(0.08, 'bandpass', 1900, 700, 0.22, bgmGain);
      }
      // Crisp offbeat hi-hat
      if (step % 2 === 1) {
        playNoise(0.035, 'highpass', 5800, 4200, 0.09, bgmGain);
      }
      // Driving dark-synth bassline
      const bass = BASS_PATTERN[step];
      if (bass > 0) {
        playTone(bass, bass, 0.11, 'sawtooth', 0.2, bgmGain);
      }
      // Neo-arcade lead stab on alternate bars
      if (Math.floor(bgmStep / 16) % 2 === 1) {
        const lead = LEAD_PATTERN[step];
        if (lead > 0) {
          playTone(lead, lead, 0.1, 'triangle', 0.12, bgmGain);
        }
      }

      bgmStep++;
    }, stepMs);
  }

  function stopMusicLoop() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function music(on) {
    musicWanted = Boolean(on);
    if (musicWanted) {
      if (unlocked) {
        ensureContext();
        startMusicLoop();
      }
    } else {
      stopMusicLoop();
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (masterGain && ctx) {
      try {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.015);
      } catch {
        masterGain.gain.value = muted ? 0 : 0.72;
      }
    }
  }

  function isMuted() {
    return muted;
  }

  function toggleMuted() {
    setMuted(!muted);
    return muted;
  }

  function dispose() {
    stopMusicLoop();
    removeGestureListeners();
    if (ctx && typeof ctx.close === 'function') {
      try {
        ctx.close().catch(() => {});
      } catch {
        // Ignore close error
      }
    }
    ctx = null;
  }

  return {
    play,
    music,
    setMuted,
    isMuted,
    toggleMuted,
    unlock,
    dispose,
  };
}
