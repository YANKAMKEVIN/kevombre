import type { Vec2 } from '../core/math';
import type { GameEvent } from '../sim/types';

/**
 * Audio entièrement synthétisé (WebAudio) : nappe d'ambiance, battement de tension
 * indexé sur le danger, pas, cliquetis, carillons et sirène. Aucun fichier à charger.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private sfx: GainNode | null = null;
  private tension: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private beatTimer = 0;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  musicVolume = 0.6;
  sfxVolume = 0.8;

  /** Appli en arrière-plan : le contexte audio s'arrête (batterie), puis repart au retour. */
  sleep(on: boolean): void {
    if (!this.ctx) return;
    void (on ? this.ctx.suspend() : this.ctx.resume());
  }

  /** À appeler sur un geste utilisateur (politique d'autoplay). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.tension = ctx.createGain();
    this.tension.gain.value = 0;
    this.tension.connect(this.music);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.startPad();
    this.applyVolumes();
  }

  applyVolumes(): void {
    if (this.music) this.music.gain.value = this.musicVolume * 0.5;
    if (this.sfx) this.sfx.gain.value = this.sfxVolume;
  }

  private startPad(): void {
    const ctx = this.ctx;
    if (!ctx || !this.music) return;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    filter.Q.value = 0.7;
    const pad = ctx.createGain();
    pad.gain.value = 0.11;
    filter.connect(pad);
    pad.connect(this.music);
    // Accord mineur suspendu, désaccordé, très lent.
    for (const [f, det] of [
      [55, -6],
      [82.4, 5],
      [110, -3],
      [130.8, 7],
      [164.8, -8],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.value = 0.18;
      o.connect(g);
      g.connect(filter);
      o.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 320;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
  }

  private env(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, glide?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(dur: number, freq: number, vol: number, q = 1, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfx || !this.noise) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfx);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  onEvent(e: GameEvent, listener: Vec2): void {
    if (!this.ctx) return;
    const d = Math.hypot(e.pos.x - listener.x, e.pos.y - listener.y);
    const near = Math.max(0.15, 1 - d / 14);
    switch (e.type) {
      case 'step': {
        const v = e.value ?? 0;
        this.burst(0.07, v > 3 ? 900 : 600, (v > 0 ? 0.06 + v * 0.02 : 0.025) * near, 1.4);
        break;
      }
      case 'loot':
        [0, 0.07, 0.14].forEach((at, i) => this.env([1046, 1318, 1568][i]!, 0.35, 'triangle', 0.12, at));
        break;
      case 'target':
        [0, 0.09, 0.18, 0.27, 0.36].forEach((at, i) => this.env([523, 659, 784, 1046, 1318][i]!, 0.6, 'triangle', 0.13, at));
        break;
      case 'suspicious':
        this.env(392, 0.25, 'sine', 0.08 * near, 0, 466);
        break;
      case 'alert':
        this.env(220, 0.5, 'sawtooth', 0.14, 0, 330);
        this.env(233, 0.5, 'sawtooth', 0.12, 0, 349);
        break;
      case 'pebble-throw':
        this.burst(0.12, 2400, 0.04, 2, 'highpass');
        break;
      case 'pebble-land':
        this.env(1800, 0.06, 'square', 0.05 * near, 0, 900);
        this.env(1500, 0.05, 'square', 0.04 * near, 0.08, 800);
        break;
      case 'smoke':
        this.burst(1.2, 500, 0.25, 0.5, 'lowpass');
        break;
      case 'unlock':
        this.env(2600, 0.04, 'square', 0.05);
        this.env(1900, 0.08, 'square', 0.06, 0.06);
        break;
      case 'switch':
        this.env(e.value ? 1200 : 700, 0.05, 'square', 0.06);
        break;
      case 'takedown':
        this.burst(0.18, 240, 0.3, 0.8, 'lowpass');
        break;
      case 'caught':
        this.env(196, 1.2, 'sawtooth', 0.15, 0, 98);
        break;
      case 'escaped':
        [0, 0.12, 0.24].forEach((at, i) => this.env([392, 523, 784][i]!, 0.8, 'triangle', 0.14, at));
        break;
      default:
        break;
    }
  }

  /** Musique adaptative : battement de cœur selon le danger, sirène pendant l'alarme. */
  update(dt: number, danger: number, alarm: boolean, active: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.tension) return;
    this.tension.gain.setTargetAtTime(active ? danger : 0, ctx.currentTime, 0.3);
    this.beatTimer -= dt;
    if (active && danger > 0.15 && this.beatTimer <= 0) {
      this.beatTimer = 1.1 - danger * 0.6;
      const t = ctx.currentTime;
      for (const [at, v] of [
        [0, 1],
        [0.16, 0.6],
      ] as const) {
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(70, t + at);
        o.frequency.exponentialRampToValueAtTime(40, t + at + 0.15);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + at);
        g.gain.exponentialRampToValueAtTime(0.5 * v * danger, t + at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.18);
        o.connect(g);
        g.connect(this.tension);
        o.start(t + at);
        o.stop(t + at + 0.2);
      }
    }
    if (alarm && active && !this.sirenOsc && this.sfx) {
      this.sirenOsc = ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 1.2;
      const lg = ctx.createGain();
      lg.gain.value = 180;
      lfo.connect(lg);
      lg.connect(this.sirenOsc.frequency);
      this.sirenOsc.frequency.value = 660;
      this.sirenGain = ctx.createGain();
      this.sirenGain.gain.value = 0.03;
      this.sirenOsc.connect(this.sirenGain);
      this.sirenGain.connect(this.sfx);
      this.sirenOsc.start();
      lfo.start();
    } else if ((!alarm || !active) && this.sirenOsc) {
      this.sirenGain?.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      this.sirenOsc.stop(ctx.currentTime + 0.6);
      this.sirenOsc = null;
    }
  }
}
