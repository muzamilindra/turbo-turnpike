// Every sound in Turbo Turnpike is generated with WebAudio primitives: a speed-following engine
// hum, pickup blips, boost whoosh, spin chirp, lap chime and countdown beeps. No audio files.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let engineSub = null;
  let subGain = null;
  let unlocked = false;

  function ensure() {
    if (unlocked) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 70;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineGain).connect(master);
      engineOsc.start();
      engineSub = ctx.createOscillator();
      engineSub.type = 'square';
      engineSub.frequency.value = 35;
      subGain = ctx.createGain();
      subGain.gain.value = 0;
      engineSub.connect(subGain).connect(master);
      engineSub.start();
      unlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  function unlock() {
    if (!ensure()) return;
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, startFreq, duration, type = 'sine', volume = 0.22, slideTo = null) {
    if (!unlocked && !ensure()) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq ?? freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    } catch {
      // Audio is a nicety; gameplay continues even if the context refuses.
    }
  }

  function noise(duration, volume = 0.2) {
    if (!unlocked && !ensure()) return;
    try {
      const t = ctx.currentTime;
      const length = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      src.connect(filter).connect(gain).connect(master);
      src.start(t);
    } catch {
      // ignore
    }
  }

  return {
    unlock,
    setEngine(speedNorm, boosting, active) {
      if (!unlocked || !engineOsc) return;
      try {
        const t = ctx.currentTime;
        const target = active ? 62 + speedNorm * 170 + (boosting ? 45 : 0) : 40;
        engineOsc.frequency.setTargetAtTime(target, t, 0.06);
        engineSub.frequency.setTargetAtTime(target * 0.5, t, 0.06);
        engineGain.gain.setTargetAtTime(active ? 0.045 + speedNorm * 0.035 : 0.0, t, 0.08);
        subGain.gain.setTargetAtTime(active ? 0.03 : 0.0, t, 0.08);
      } catch {
        // ignore
      }
    },
    beep(high = false) {
      tone(high ? 880 : 440, high ? 880 : 440, high ? 0.5 : 0.16, 'square', 0.16);
    },
    pickup() {
      tone(0, 660, 0.09, 'triangle', 0.18, 1180);
      setTimeout(() => tone(0, 1180, 0.1, 'triangle', 0.14, 1480), 70);
    },
    boost() {
      noise(0.35, 0.22);
      tone(0, 180, 0.3, 'sawtooth', 0.14, 520);
    },
    driftCharge(tier) {
      tone(0, tier === 2 ? 760 : 540, 0.12, 'square', 0.1, tier === 2 ? 1100 : 760);
    },
    spin() {
      tone(0, 620, 0.35, 'triangle', 0.18, 150);
      noise(0.22, 0.12);
    },
    lap() {
      tone(0, 620, 0.12, 'sine', 0.16, 780);
      setTimeout(() => tone(0, 930, 0.16, 'sine', 0.14, 930), 110);
    },
    finish() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((n, i) => setTimeout(() => tone(0, n, 0.28, 'triangle', 0.18), i * 130));
    },
  };
}
