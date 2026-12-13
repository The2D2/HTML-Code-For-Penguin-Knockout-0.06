// Tiny WebAudio synth — footsteps, knife whoosh, catch sting, heartbeat.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.noise = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);

    const len = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  noiseBurst(dur, freq, gain, type = 'lowpass') {
    if (!this.enabled || !this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start();
    src.stop(this.ctx.currentTime + dur);
  }

  tone(freq, dur, gain = 0.14, type = 'sine', slideTo = null) {
    if (!this.enabled || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, this.ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    osc.connect(g).connect(this.master);
    osc.start();
    osc.stop(this.ctx.currentTime + dur);
  }

  step() { this.noiseBurst(0.08, 900, 0.05); }
  swing() { this.noiseBurst(0.16, 2400, 0.16, 'highpass'); this.tone(300, 0.12, 0.05, 'triangle', 140); }
  catchSting() { this.tone(520, 0.18, 0.16, 'square', 180); this.tone(160, 0.4, 0.12, 'sawtooth', 70); }
  heartbeat() { this.tone(58, 0.16, 0.22, 'sine'); this.tone(48, 0.2, 0.16, 'sine'); }
  hide() { this.noiseBurst(0.22, 600, 0.1); }
  click() { this.tone(680, 0.06, 0.08, 'triangle'); }
  win() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 0.13, 'triangle'), i * 130)); }
  lose() { [392, 330, 262].forEach((f, i) => setTimeout(() => this.tone(f, 0.36, 0.13, 'triangle'), i * 150)); }
}
