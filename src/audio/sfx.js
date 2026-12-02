/**
 * Generador de efectos de sonido 8-bit con Web Audio API (sin archivos externos).
 */
class RetroSFX {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _getCtx() {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, duration = 0.08, type = 'square', gainVal = 0.05, delay = 0) {
    const ctx = this._getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  blip() {
    this.tone(660, 0.05, 'square', 0.04);
  }

  confirm() {
    this.tone(523.25, 0.06, 'square', 0.04, 0);
    this.tone(783.99, 0.08, 'square', 0.04, 0.06);
  }

  error() {
    this.tone(220, 0.1, 'sawtooth', 0.045, 0);
    this.tone(165, 0.14, 'sawtooth', 0.045, 0.1);
  }

  victory() {
    this.tone(523.25, 0.08, 'square', 0.05, 0);
    this.tone(659.25, 0.08, 'square', 0.05, 0.08);
    this.tone(783.99, 0.08, 'square', 0.05, 0.16);
    this.tone(1046.5, 0.18, 'square', 0.05, 0.24);
  }
}

export const sfx = new RetroSFX();
