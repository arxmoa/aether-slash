(() => {
  'use strict';

  // D minor / F major luminous pentatonic scale (Hz)
  const SCALE = [
    587.33, // D5
    698.46, // F5
    783.99, // G5
    880.00, // A5
    1046.50, // C6
    1174.66, // D6
    1396.91, // F6
    1567.98, // G6
    1760.00, // A6
  ];

  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.14;

      master = ctx.createGain();
      master.gain.value = 0.42;
      master.connect(compressor);
      compressor.connect(ctx.destination);

      const len = Math.floor(ctx.sampleRate * 0.35);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(next) {
    muted = Boolean(next);
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.02);
    }
  }

  function isMuted() {
    return muted;
  }

  function haptic(pattern) {
    if (muted) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // ignore unsupported browsers
      }
    }
  }

  function playTone(freq, duration, type, volume, slideTo = null, delay = 0) {
    const c = ensureContext();
    if (!c || !master) return;
    const t = c.currentTime + delay;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), t + duration);
    }

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  function playNoise(duration, filterFreq, q, volume, slideFreq = null) {
    const c = ensureContext();
    if (!c || !master || !noiseBuffer) return;
    const t = c.currentTime;

    const src = c.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t);
    filter.Q.value = q;
    if (slideFreq !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, slideFreq), t + duration);
    }

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  function playAimStart() {
    playTone(220, 0.14, 'sine', 0.12, 146.83);
  }

  function playDash(power = 1) {
    const p = Math.max(0.4, Math.min(1.2, power));
    playNoise(0.16, 1900 * p, 1.3, 0.28, 320);
    playTone(155 * p, 0.14, 'triangle', 0.24, 52);
    haptic(10);
  }

  function playSlice(combo = 1, heavy = false) {
    const idx = Math.min(SCALE.length - 1, Math.max(0, combo - 1));
    const freq = SCALE[idx];
    playTone(freq, heavy ? 0.28 : 0.2, 'triangle', heavy ? 0.28 : 0.22);
    playTone(freq * 1.5, 0.14, 'sine', 0.12);
    playNoise(0.06, 3600, 2.2, 0.16, 1200);
    if (heavy) {
      playTone(110, 0.22, 'sawtooth', 0.16, 42);
      haptic([14, 18, 20]);
    } else {
      haptic(12);
    }
  }

  function playBounce() {
    playTone(980, 0.11, 'sine', 0.18, 1480);
    playTone(490, 0.08, 'triangle', 0.1, 320);
    haptic(8);
  }

  function playParry() {
    playTone(1318.5, 0.18, 'sine', 0.22, 1760);
    playTone(880, 0.12, 'triangle', 0.15, 1318.5, 0.02);
    haptic([10, 12, 14]);
  }

  function playLightning() {
    playNoise(0.12, 4800, 3.5, 0.2, 900);
    playTone(1420, 0.09, 'sawtooth', 0.09, 520);
  }

  function playExplosion(scale = 1) {
    playNoise(0.24 * scale, 520, 0.8, 0.24, 95);
    playTone(96, 0.26 * scale, 'sine', 0.26, 30);
  }

  function playPlayerHit() {
    playNoise(0.32, 340, 0.7, 0.34, 70);
    playTone(150, 0.34, 'sawtooth', 0.25, 38);
    playTone(95, 0.3, 'square', 0.16, 32);
    haptic([35, 30, 50]);
  }

  function playEnemyShot() {
    playTone(540, 0.09, 'sawtooth', 0.07, 210);
  }

  function playWaveClear() {
    const notes = [587.33, 783.99, 880.0, 1174.66];
    notes.forEach((n, i) => {
      playTone(n, 0.32, 'triangle', 0.18, null, i * 0.065);
    });
    haptic([12, 24, 18]);
  }

  function playUpgrade() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      playTone(n, 0.26, 'sine', 0.16, null, i * 0.05);
    });
    haptic(15);
  }

  function playBossWarn() {
    playTone(92, 0.55, 'sawtooth', 0.24, 55);
    playTone(138, 0.45, 'triangle', 0.16, 82, 0.08);
    playTone(92, 0.65, 'sawtooth', 0.24, 48, 0.34);
    haptic([40, 60, 60]);
  }

  function playOverdrive() {
    const chord = [440, 587.33, 880, 1174.66, 1396.91];
    chord.forEach((n, i) => {
      playTone(n, 0.45, 'triangle', 0.16, n * 1.02, i * 0.04);
    });
    haptic([18, 22, 30]);
  }

  window.AetherAudio = {
    unlock,
    setMuted,
    isMuted,
    haptic,
    playAimStart,
    playDash,
    playSlice,
    playBounce,
    playParry,
    playLightning,
    playExplosion,
    playPlayerHit,
    playEnemyShot,
    playWaveClear,
    playUpgrade,
    playBossWarn,
    playOverdrive,
  };
})();
