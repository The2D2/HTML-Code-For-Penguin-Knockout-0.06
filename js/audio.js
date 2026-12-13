// Tiny synthesized sound effects — no audio files needed.

export function createAudio() {
  let context = null;
  let muted = false;

  function getContext() {
    if (!context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      context = new AudioCtor();
    }
    if (context.state === 'suspended') context.resume();
    return context;
  }

  function blip({ freq = 440, freqEnd = null, duration = 0.12, type = 'sine', volume = 0.14, delay = 0 }) {
    const ctx = getContext();
    if (!ctx || muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  return {
    unlock() {
      getContext();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get isMuted() {
      return muted;
    },
    hit(combo = 1) {
      const base = 380 + Math.min(combo, 10) * 28;
      blip({ freq: base, freqEnd: base * 1.9, duration: 0.11, type: 'triangle', volume: 0.16 });
      blip({ freq: base * 2, duration: 0.07, type: 'sine', volume: 0.06, delay: 0.02 });
    },
    golden() {
      [660, 880, 1180].forEach((freq, i) => {
        blip({ freq, duration: 0.12, type: 'triangle', volume: 0.13, delay: i * 0.07 });
      });
    },
    walrus() {
      blip({ freq: 180, freqEnd: 70, duration: 0.35, type: 'sawtooth', volume: 0.18 });
      blip({ freq: 90, freqEnd: 45, duration: 0.4, type: 'square', volume: 0.1, delay: 0.02 });
    },
    whiff() {
      blip({ freq: 240, freqEnd: 150, duration: 0.1, type: 'sine', volume: 0.07 });
    },
    tick(urgent = false) {
      blip({ freq: urgent ? 900 : 620, duration: 0.06, type: 'square', volume: urgent ? 0.09 : 0.05 });
    },
    start() {
      [523, 659, 784].forEach((freq, i) => {
        blip({ freq, duration: 0.14, type: 'triangle', volume: 0.14, delay: i * 0.09 });
      });
    },
    gameOver() {
      [523, 440, 349, 262].forEach((freq, i) => {
        blip({ freq, duration: 0.22, type: 'triangle', volume: 0.14, delay: i * 0.14 });
      });
    },
  };
}
