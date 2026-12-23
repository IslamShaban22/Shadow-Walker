/**
 * AudioSystem.js — procedural sound effects + background music (Web Audio API).
 *
 * Everything is synthesised at run time (oscillators, filtered noise,
 * envelopes) so no audio files need to be downloaded or licensed.
 * The AudioContext is created on the first user gesture (Start button).
 */
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.musicVolume = 0.5;
    this.sfxVolume = 0.8;
    this.muted = false;
    this._musicTimer = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain();
    this.sfx.gain.value = this.sfxVolume;
    this.sfx.connect(this.master);
    this.music = this.ctx.createGain();
    this.music.gain.value = this.musicVolume * 0.5;
    // Simple feedback-delay "reverb" for the museum hall.
    this.delay = this.ctx.createDelay(1);
    this.delay.delayTime.value = 0.23;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.35;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.3;
    this.delay.connect(fb).connect(this.delay);
    this.delay.connect(wet).connect(this.master);
    this.sfx.connect(this.delay);
    this.music.connect(this.master);
    this.music.connect(this.delay);
    this._noise = this._makeNoise();
    this.setMuted(this.muted);
  }

  _makeNoise() {
    const len = this.ctx.sampleRate * 1;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 1;
  }
  setMusicVolume(v) {
    this.musicVolume = v;
    if (this.music) this.music.gain.value = v * 0.5;
  }
  setSfxVolume(v) {
    this.sfxVolume = v;
    if (this.sfx) this.sfx.gain.value = v;
  }

  // --- primitives ---
  _tone(freq, dur, { type = 'sine', vol = 0.3, attack = 0.005, slideTo = null, delay = 0, dest = null } = {}) {
    const c = this.ctx;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  _noiseBurst(dur, { vol = 0.3, freq = 1000, q = 1, type = 'bandpass', delay = 0, slideTo = null } = {}) {
    const c = this.ctx;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this._noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfx);
    s.start(t);
    s.stop(t + dur + 0.05);
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'step':
        this._noiseBurst(0.09, { vol: 0.12, freq: 380 + Math.random() * 120, q: 2 });
        break;
      case 'jump':
        this._noiseBurst(0.12, { vol: 0.12, freq: 600, q: 1.5, slideTo: 1200 });
        break;
      case 'land':
        this._noiseBurst(0.1, { vol: 0.22, freq: 260, q: 2 });
        break;
      case 'pickup':
        this._tone(440, 0.12, { type: 'triangle', vol: 0.2 });
        this._tone(660, 0.15, { type: 'triangle', vol: 0.2, delay: 0.07 });
        break;
      case 'place':
        this._noiseBurst(0.12, { vol: 0.25, freq: 220, q: 3 });
        this._tone(160, 0.15, { type: 'sine', vol: 0.25 });
        break;
      case 'grab':
        this._tone(300, 0.08, { type: 'square', vol: 0.06 });
        break;
      case 'select':
        this._tone(880, 0.08, { type: 'sine', vol: 0.15 });
        break;
      case 'color':
        this._tone(520, 0.1, { type: 'sine', vol: 0.15, slideTo: 780 });
        break;
      case 'deny':
        this._tone(180, 0.18, { type: 'square', vol: 0.08 });
        break;
      case 'lampOn':
        this._noiseBurst(0.05, { vol: 0.2, freq: 3000, q: 1 });
        this._tone(120, 0.3, { type: 'sawtooth', vol: 0.04 });
        break;
      case 'lampOff':
        this._noiseBurst(0.05, { vol: 0.2, freq: 1800, q: 1 });
        break;
      case 'reveal':
        [523, 659, 784, 1046].forEach((f, i) => this._tone(f, 0.6, { type: 'sine', vol: 0.12, delay: i * 0.08 }));
        break;
      case 'button':
        this._noiseBurst(0.08, { vol: 0.3, freq: 1200, q: 4 });
        this._tone(300, 0.1, { type: 'square', vol: 0.08 });
        break;
      case 'door':
        this._noiseBurst(1.6, { vol: 0.22, freq: 120, q: 0.7, type: 'lowpass', slideTo: 60 });
        this._tone(55, 1.4, { type: 'sawtooth', vol: 0.06, slideTo: 40 });
        break;
      case 'success':
        [392, 523, 659, 784].forEach((f, i) => this._tone(f, 0.5, { type: 'triangle', vol: 0.16, delay: i * 0.1 }));
        break;
      case 'fail':
        this._tone(220, 0.35, { type: 'sawtooth', vol: 0.1, slideTo: 110 });
        break;
      case 'battery':
        this._tone(600, 0.2, { type: 'sine', vol: 0.18, slideTo: 1200 });
        break;
      case 'lowBattery':
        this._tone(880, 0.12, { type: 'square', vol: 0.08 });
        this._tone(660, 0.12, { type: 'square', vol: 0.08, delay: 0.18 });
        break;
      case 'fall':
        this._noiseBurst(1.0, { vol: 0.25, freq: 2000, q: 1, slideTo: 200 });
        this._tone(400, 1.0, { type: 'sine', vol: 0.12, slideTo: 60 });
        break;
      case 'victory':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this._tone(f, 1.2, { type: 'triangle', vol: 0.14, delay: i * 0.15 }));
        break;
      case 'gameover':
        [392, 330, 262, 196].forEach((f, i) => this._tone(f, 0.9, { type: 'sine', vol: 0.16, delay: i * 0.3 }));
        break;
      case 'tick':
        this._tone(1500, 0.03, { type: 'square', vol: 0.05 });
        break;
      default:
        break;
    }
  }

  /** Slow, dark ambient music: drone pad + sparse music-box melody in A minor. */
  startMusic() {
    if (!this.ctx || this._musicTimer) return;
    const c = this.ctx;
    // Drone pad (two detuned saws through a slowly sweeping lowpass).
    const pad = c.createGain();
    pad.gain.value = 0.12;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = 0.05;
    lfoGain.gain.value = 250;
    lfo.connect(lfoGain).connect(lp.frequency);
    lfo.start();
    this._drones = [];
    for (const f of [55, 55.4, 82.4]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(lp);
      o.start();
      this._drones.push(o);
    }
    lp.connect(pad).connect(this.music);
    this._drones.push(lfo);
    // Music box notes.
    const scale = [440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    let step = 0;
    const tick = () => {
      if (!this.ctx) return;
      if (Math.random() < 0.7) {
        const f = scale[Math.floor(Math.random() * scale.length)] / (Math.random() < 0.3 ? 2 : 1);
        this._tone(f, 2.2, { type: 'sine', vol: 0.05, dest: this.music });
        this._tone(f * 2, 1.2, { type: 'sine', vol: 0.015, dest: this.music });
      }
      step++;
      this._musicTimer = setTimeout(tick, 900 + Math.random() * 1400);
    };
    tick();
  }

  stopMusic() {
    if (this._musicTimer) clearTimeout(this._musicTimer);
    this._musicTimer = null;
    if (this._drones) for (const o of this._drones) o.stop();
    this._drones = null;
  }
}
