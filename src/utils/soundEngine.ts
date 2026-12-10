import { useSettingsStore } from '@/stores/settingsStore';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    delaySec = 0,
    gainScale = 0.25
  ) {
    const { soundEnabled, volume } = useSettingsStore.getState();
    if (!soundEnabled || volume <= 0) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.01, volume * gainScale), start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  private playWoodyImpact(delaySec = 0, cutoffHz = 1200, gainScale = 0.22) {
    const { soundEnabled, volume } = useSettingsStore.getState();
    if (!soundEnabled || volume <= 0) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delaySec;

    if (typeof ctx.createBuffer === 'function' && typeof ctx.createBiquadFilter === 'function') {
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 0.045));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.28));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(cutoffHz, start);
      filter.Q.setValueAtTime(2.6, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.max(0.01, volume * gainScale), start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(start);
      noise.stop(start + 0.05);
    }

    // Short resonant ivory click body
    this.playTone(cutoffHz * 0.24, 0.045, 'triangle', delaySec, gainScale * 0.65);
  }

  playButtonTap() {
    this.playTone(540, 0.06, 'triangle', 0, 0.14);
  }

  /** Multi-bounce rattle synced with the 2.5s physical dice toss & gravity bounces. */
  playDiceTumble(animated = true) {
    if (!animated) return;
    // Cup shake -> high arc rattle -> bounce #1 (~42%) -> bounce #2 (~74%) -> micro skitter (~86%)
    this.playWoodyImpact(0.02, 1650, 0.16);
    this.playWoodyImpact(0.16, 1950, 0.14);
    this.playWoodyImpact(0.32, 1750, 0.13);
    this.playWoodyImpact(1.04, 1080, 0.28);
    this.playWoodyImpact(1.16, 1480, 0.17);
    this.playWoodyImpact(1.84, 1220, 0.2);
    this.playWoodyImpact(2.14, 1520, 0.14);
  }

  /** Crisp solid ivory settle thud when landed (with subtle sparkle on a 6). */
  playDiceRoll(landedValue?: number | null) {
    this.playWoodyImpact(0, 960, 0.26);
    if (landedValue === 6) {
      this.playTone(783.99, 0.1, 'triangle', 0.03, 0.16);
      this.playTone(1046.5, 0.16, 'sine', 0.08, 0.18);
    }
  }

  playTokenMove() {
    this.playTone(460, 0.08, 'sine', 0, 0.2);
    this.playTone(640, 0.09, 'sine', 0.05, 0.16);
  }

  playStepHop(step = 0) {
    const pitch = Math.min(760, 440 + step * 35);
    this.playTone(pitch, 0.045, 'sine', 0, 0.12);
  }

  playTokenFinish() {
    this.playTone(587.33, 0.1, 'triangle', 0, 0.22);
    this.playTone(783.99, 0.12, 'triangle', 0.08, 0.24);
    this.playTone(1046.5, 0.2, 'triangle', 0.16, 0.26);
  }

  playForfeit() {
    this.playTone(300, 0.11, 'sawtooth', 0, 0.16);
    this.playTone(210, 0.18, 'sawtooth', 0.09, 0.18);
  }

  playTokenCapture() {
    this.playTone(520, 0.11, 'sawtooth', 0, 0.22);
    this.playTone(340, 0.14, 'sawtooth', 0.08, 0.22);
    this.playTone(760, 0.18, 'triangle', 0.14, 0.24);
  }

  playYourTurn() {
    this.playTone(587.33, 0.11, 'sine', 0, 0.18);
    this.playTone(880, 0.16, 'sine', 0.09, 0.18);
  }

  playVictory() {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.playTone(freq, 0.24, 'triangle', idx * 0.11, 0.25);
    });
  }

  playDefeat() {
    [392, 349.23, 293.66].forEach((freq, idx) => {
      this.playTone(freq, 0.22, 'sine', idx * 0.14, 0.18);
    });
  }

  syncAmbientMusic() {
    const { musicEnabled, volume } = useSettingsStore.getState();
    if (!musicEnabled || volume <= 0) {
      this.stopAmbientMusic();
      return;
    }
    if (this.musicTimer !== null || typeof window === 'undefined') return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = volume * 0.05;
    this.musicGain.connect(ctx.destination);

    const notes = [261.63, 293.66, 329.63, 392.0, 440.0];
    let step = 0;

    const triggerPad = () => {
      const state = useSettingsStore.getState();
      if (!state.musicEnabled || !this.ctx || !this.musicGain) {
        this.stopAmbientMusic();
        return;
      }
      this.musicGain.gain.value = state.volume * 0.05;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = notes[step % notes.length] ?? 261.63;
      step += 1;

      const now = this.ctx.currentTime;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(1, now + 0.35);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);

      osc.connect(env);
      env.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 1.85);
    };

    triggerPad();
    this.musicTimer = window.setInterval(triggerPad, 1900);
  }

  stopAmbientMusic() {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicGain) {
      this.musicGain.disconnect();
      this.musicGain = null;
    }
  }
}

export const soundEngine = new SoundEngine();
