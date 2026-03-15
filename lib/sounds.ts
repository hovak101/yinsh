export type SoundName =
  | 'place-ring'
  | 'move-ring'
  | 'remove-row'
  | 'remove-ring'
  | 'select-ring'
  | 'game-over';

class SoundManager {
  private ctx: AudioContext | null = null;
  private _muted = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  play(name: SoundName) {
    if (this._muted) return;
    try {
      const ctx = this.ensureContext();
      switch (name) {
        case 'place-ring':
          this.playTone(ctx, 800, 0.05, 'sine', 0.3);
          break;
        case 'move-ring':
          this.playSweep(ctx, 400, 600, 0.15, 0.25);
          break;
        case 'remove-row':
          this.playSweep(ctx, 600, 200, 0.2, 0.3);
          break;
        case 'remove-ring':
          this.playTone(ctx, 1000, 0.08, 'sine', 0.25);
          break;
        case 'select-ring':
          this.playTone(ctx, 1200, 0.03, 'sine', 0.15);
          break;
        case 'game-over':
          this.playChord(ctx);
          break;
      }
    } catch {
      // Silently ignore audio errors
    }
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration + 0.01);
  }

  private playSweep(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(endFreq, ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration + 0.01);
  }

  private playChord(ctx: AudioContext) {
    const duration = 0.5;
    const volume = 0.15;
    for (const freq of [400, 500, 600]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + duration + 0.01);
    }
  }

  toggleMute() {
    this._muted = !this._muted;
  }

  get muted() {
    return this._muted;
  }
}

export const soundManager = new SoundManager();
