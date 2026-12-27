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
  private activeSound: SleepSoundId | null = null;
  private stopListeners = new Set<() => void>();

  public getActiveSound(): SleepSoundId | null {
    return this.activeSound;
  }

  public subscribeStop(listener: () => void): () => void {
    this.stopListeners.add(listener);
    return () => {
      this.stopListeners.delete(listener);
    };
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
    if (this.fadeTimer) {
      window.clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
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
