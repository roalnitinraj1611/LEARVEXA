export type SleepSoundId = 'rain' | 'white' | 'brown' | 'ocean';

export interface SleepSoundSpec {
  id: SleepSoundId;
  label: string;
}

export const SLEEP_SOUNDS: SleepSoundSpec[] = [
  { id: 'rain', label: 'Soft Rain' },
  { id: 'brown', label: 'Deep Brown Noise' },
  { id: 'white', label: 'White Noise' },
  { id: 'ocean', label: 'Ocean Waves' },
];

/**
 * 100% offline Web Audio API ambient sound generator for sleep, power naps & focus.
 * Zero external audio downloads required.
 */
class SleepAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private fadeTimer: number | null = null;
  private autoStopTimer: number | null = null;
  private autoStopEndsAtMs: number | null = null;
  private autoStopMinutes = 30;
  private lastVolume = 0.55;
  private activeSound: SleepSoundId | null = null;
  private stopListeners = new Set<() => void>();
  private autoStopListeners = new Set<(endsAtMs: number | null) => void>();

  public getActiveSound(): SleepSoundId | null {
    return this.activeSound;
  }

  public getAutoStopEndsAtMs(): number | null {
    return this.autoStopEndsAtMs;
  }

  public getAutoStopMinutes(): number {
    return this.autoStopMinutes;
  }

  public getVolume(): number {
    return this.lastVolume;
  }

  public subscribeStop(listener: () => void): () => void {
    this.stopListeners.add(listener);
    return () => {
      this.stopListeners.delete(listener);
    };
  }

  public subscribeAutoStop(listener: (endsAtMs: number | null) => void): () => void {
    this.autoStopListeners.add(listener);
    return () => {
      this.autoStopListeners.delete(listener);
    };
  }

  private notifyAutoStop(endsAtMs: number | null): void {
    this.autoStopListeners.forEach((fn) => {
      try {
        fn(endsAtMs);
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  public cancelAutoStopTimer(): void {
    const hadTimer = this.autoStopEndsAtMs !== null;
    if (this.autoStopTimer) {
      window.clearTimeout(this.autoStopTimer);
      this.autoStopTimer = null;
    }
    this.autoStopEndsAtMs = null;
    if (hadTimer) {
      this.notifyAutoStop(null);
    }
  }

  public setAutoStopTimer(minutes: number): void {
    this.autoStopMinutes = Math.max(0, minutes);
    if (this.autoStopTimer) {
      window.clearTimeout(this.autoStopTimer);
      this.autoStopTimer = null;
    }
    if (!this.activeSound || minutes <= 0) {
      this.autoStopEndsAtMs = null;
      this.notifyAutoStop(null);
      return;
    }
    const ms = minutes * 60_000;
    const endsAt = Date.now() + ms;
    this.autoStopEndsAtMs = endsAt;
    this.notifyAutoStop(endsAt);
    this.autoStopTimer = window.setTimeout(() => {
      this.autoStopTimer = null;
      this.autoStopEndsAtMs = null;
      this.notifyAutoStop(null);
      this.fadeOutAndStop(2200);
    }, ms);
  }

  private notifyStopped(): void {
    this.stopListeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  public start(soundId: SleepSoundId, volume = 0.55): void {
    this.stop();
    this.lastVolume = Math.max(0.05, Math.min(1, volume));
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const sampleRate = ctx.sampleRate;
    const bufferLen = sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferLen, sampleRate);
    const data = buffer.getChannelData(0);

    if (soundId === 'brown' || soundId === 'ocean') {
      let lastOut = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.8;
      }
    } else {
      // Soft pink-ish filtered noise for rain, pure noise for white
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        if (soundId === 'rain') {
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          data[i] = (b0 + b1 + b2 + white * 0.14) * 0.55;
        } else {
          data[i] = white * 0.25;
        }
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (soundId === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.45;
    } else if (soundId === 'brown') {
      filter.type = 'lowpass';
      filter.frequency.value = 380;
    } else if (soundId === 'ocean') {
      filter.type = 'lowpass';
      filter.frequency.value = 460;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 3600;
    }

    const masterGain = ctx.createGain();
    const targetGain = Math.max(0.02, Math.min(1, volume)) * 0.7;
    masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(targetGain, ctx.currentTime + 1.2);

    source.connect(filter);
    filter.connect(masterGain);

    // Gentle rolling wave modulation for ocean sound
    if (soundId === 'ocean') {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14; // ~7s wave cycle
      lfoGain.gain.value = targetGain * 0.42;
      lfo.connect(lfoGain);
      lfoGain.connect(masterGain.gain);
      lfo.start();
      this.lfoOsc = lfo;
    }

    masterGain.connect(ctx.destination);
    source.start();

    this.sourceNode = source;
    this.masterGain = masterGain;
    this.activeSound = soundId;
  }

  public setVolume(volume: number): void {
    this.lastVolume = Math.max(0.05, Math.min(1, volume));
    if (!this.ctx || !this.masterGain) return;
    const target = Math.max(0.01, Math.min(1, volume)) * 0.7;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  public fadeOutAndStop(durationMs = 2000): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') {
      this.stop();
      return;
    }
    if (this.fadeTimer) window.clearTimeout(this.fadeTimer);
    try {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + durationMs / 1000);
      this.fadeTimer = window.setTimeout(() => this.stop(), durationMs + 100);
    } catch {
      this.stop();
    }
  }

  public stop(): void {
    const wasActive = this.activeSound !== null;
    const hadAutoStop = this.autoStopEndsAtMs !== null;
    if (this.autoStopTimer) {
      window.clearTimeout(this.autoStopTimer);
      this.autoStopTimer = null;
    }
    this.autoStopEndsAtMs = null;
    if (this.fadeTimer) {
      window.clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (hadAutoStop) {
      this.notifyAutoStop(null);
    }
    try {
      this.lfoOsc?.stop();
      this.lfoOsc?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.sourceNode?.stop();
      this.sourceNode?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.masterGain?.disconnect();
    } catch {
      // ignore
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.sourceNode = null;
    this.lfoOsc = null;
    this.activeSound = null;
    if (wasActive) {
      this.notifyStopped();
    }
  }
}

export const sleepAudioEngine = new SleepAudioEngine();
