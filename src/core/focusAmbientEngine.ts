import { AmbientSoundId, FocusCompletionToneId } from './types';

export interface AmbientSoundOption {
  id: AmbientSoundId;
  name: string;
  subtitle: string;
  isVip?: boolean;
}

export const FOCUS_AMBIENT_SOUNDS: AmbientSoundOption[] = [
  {
    id: 'none',
    name: 'Silence',
    subtitle: 'Pure quiet mode',
  },
  {
    id: 'rain',
    name: 'Soft Rain',
    subtitle: 'Gentle steady rainfall',
  },
  {
    id: 'white_noise',
    name: 'Study Noise',
    subtitle: 'Balanced soft masking',
  },
  {
    id: 'library_hum',
    name: 'Library Room',
    subtitle: 'Cozy reading room tone',
  },
  {
    id: 'deep_focus',
    name: 'Deep Drone',
    subtitle: 'Warm harmonic fifth',
  },
  {
    id: 'vip_binaural_alpha',
    name: 'Alpha Flow 10 Hz',
    subtitle: 'Stereo focus wave · Use headphones',
    isVip: true,
  },
  {
    id: 'vip_binaural_theta',
    name: 'Memory Theta 6 Hz',
    subtitle: 'Recall & revision · Use headphones',
    isVip: true,
  },
  {
    id: 'vip_night_forest',
    name: 'Night Forest',
    subtitle: 'Pines breeze & soft calm air',
    isVip: true,
  },
  {
    id: 'vip_brown_shield',
    name: 'Brown Noise Shield',
    subtitle: 'Deep hostel / traffic blocker',
    isVip: true,
  },
];

export interface FocusCompletionToneOption {
  id: FocusCompletionToneId;
  name: string;
  subtitle: string;
  isVip?: boolean;
}

export const FOCUS_COMPLETION_TONES: FocusCompletionToneOption[] = [
  {
    id: 'classic_chime',
    name: 'Emerald Chime',
    subtitle: 'Clean ascending bell',
  },
  {
    id: 'vip_royal_bell',
    name: 'Royal Bell',
    subtitle: 'Cathedral harmonic strike',
    isVip: true,
  },
  {
    id: 'vip_crystal_bowl',
    name: 'Crystal Bowl',
    subtitle: 'Resonant singing bowl',
    isVip: true,
  },
  {
    id: 'vip_zen_gong',
    name: 'Zen Gong',
    subtitle: 'Warm grounded temple gong',
    isVip: true,
  },
];

export function getAmbientSoundInfo(id: AmbientSoundId | undefined): AmbientSoundOption {
  return (
    FOCUS_AMBIENT_SOUNDS.find((s) => s.id === id) || FOCUS_AMBIENT_SOUNDS[0]
  );
}

export function getCompletionToneInfo(
  id: FocusCompletionToneId | undefined
): FocusCompletionToneOption {
  return (
    FOCUS_COMPLETION_TONES.find((t) => t.id === id) || FOCUS_COMPLETION_TONES[0]
  );
}

class FocusAmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeSoundId: AmbientSoundId = 'none';
  private previewStopTimer: number | null = null;
  private noiseBufferCache: Partial<Record<'white' | 'pink' | 'brown', AudioBuffer>> = {};

  private ensureContext(): { ctx: AudioContext; gain: GainNode } | null {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new AudioCtx();
        this.noiseBufferCache = {};
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.001, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return { ctx: this.ctx, gain: this.masterGain! };
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    color: 'white' | 'pink' | 'brown'
  ): AudioBuffer {
    const cached = this.noiseBufferCache[color];
    if (cached && cached.sampleRate === ctx.sampleRate) {
      return cached;
    }
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (color === 'white') {
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } else if (color === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
          b6 = white * 0.115926;
        }
      } else {
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 2.8;
        }
      }
    }
    this.noiseBufferCache[color] = buffer;
    return buffer;
  }

  private clearActiveNodes(): void {
    this.activeNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
      } catch {
        // Ignore already-stopped nodes
      }
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    });
    this.activeNodes = [];
  }

  private buildGraph(soundId: AmbientSoundId, ctx: AudioContext, dest: GainNode): void {
    const push = (...nodes: AudioNode[]) => {
      this.activeNodes.push(...nodes);
    };

    const startNoiseLoop = (
      color: 'white' | 'pink' | 'brown',
      filterType: BiquadFilterType,
      freq: number,
      q: number,
      level: number
    ) => {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, color);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, ctx.currentTime);
      filter.Q.setValueAtTime(q, ctx.currentTime);

      const g = ctx.createGain();
      g.gain.setValueAtTime(level, ctx.currentTime);

      src.connect(filter);
      filter.connect(g);
      g.connect(dest);
      src.start();
      push(src, filter, g);
      return { src, filter, g };
    };

    const startBinaural = (baseHz: number, beatHz: number, level: number) => {
      if (typeof ctx.createStereoPanner === 'function') {
        const oscL = ctx.createOscillator();
        const oscR = ctx.createOscillator();
        const panL = ctx.createStereoPanner();
        const panR = ctx.createStereoPanner();
        const gL = ctx.createGain();
        const gR = ctx.createGain();

        oscL.type = 'sine';
        oscR.type = 'sine';
        oscL.frequency.setValueAtTime(baseHz, ctx.currentTime);
        oscR.frequency.setValueAtTime(baseHz + beatHz, ctx.currentTime);
        panL.pan.setValueAtTime(-0.75, ctx.currentTime);
        panR.pan.setValueAtTime(0.75, ctx.currentTime);
        gL.gain.setValueAtTime(level, ctx.currentTime);
        gR.gain.setValueAtTime(level, ctx.currentTime);

        oscL.connect(gL);
        gL.connect(panL);
        panL.connect(dest);

        oscR.connect(gR);
        gR.connect(panR);
        panR.connect(dest);

        oscL.start();
        oscR.start();
        push(oscL, oscR, panL, panR, gL, gR);
      } else {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseHz, ctx.currentTime);
        g.gain.setValueAtTime(level, ctx.currentTime);
        osc.connect(g);
        g.connect(dest);
        osc.start();
        push(osc, g);
      }
    };

    switch (soundId) {
      case 'rain': {
        const { filter } = startNoiseLoop('pink', 'bandpass', 1050, 0.55, 0.55);
        startNoiseLoop('brown', 'lowpass', 380, 0.7, 0.25);
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(0.11, ctx.currentTime);
        lfoGain.gain.setValueAtTime(220, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
        push(lfo, lfoGain);
        break;
      }
      case 'white_noise': {
        startNoiseLoop('pink', 'lowpass', 2400, 0.6, 0.36);
        break;
      }
      case 'library_hum': {
        startNoiseLoop('brown', 'lowpass', 260, 0.8, 0.42);
        startNoiseLoop('pink', 'bandpass', 620, 0.9, 0.08);
        break;
      }
      case 'deep_focus': {
        const freqs = [110, 165, 220];
        freqs.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = idx === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(f, ctx.currentTime);
          g.gain.setValueAtTime(idx === 0 ? 0.16 : 0.06, ctx.currentTime);
          osc.connect(g);
          g.connect(dest);
          osc.start();
          push(osc, g);
        });
        startNoiseLoop('brown', 'lowpass', 280, 0.7, 0.18);
        break;
      }
      case 'vip_binaural_alpha': {
        // 10 Hz alpha flow over gentle warm rain-like air
        startBinaural(216, 10, 0.11);
        startNoiseLoop('pink', 'lowpass', 620, 0.7, 0.16);
        break;
      }
      case 'vip_binaural_theta': {
        // 6 Hz theta revision & memory wave over soft library hush
        startBinaural(184, 6, 0.11);
        startNoiseLoop('brown', 'lowpass', 320, 0.7, 0.22);
        break;
      }
      case 'vip_night_forest': {
        // Rolling wind-in-pines hush + warm resonant nocturnal undertone
        const wind = startNoiseLoop('pink', 'bandpass', 520, 0.9, 0.32);
        startNoiseLoop('brown', 'lowpass', 240, 0.7, 0.28);
        const windLfo = ctx.createOscillator();
        const windLfoGain = ctx.createGain();
        windLfo.frequency.setValueAtTime(0.08, ctx.currentTime);
        windLfoGain.gain.setValueAtTime(240, ctx.currentTime);
        windLfo.connect(windLfoGain);
        windLfoGain.connect(wind.filter.frequency);
        windLfo.start();
        push(windLfo, windLfoGain);

        // Subtle distant evening chime warmth
        const bed = ctx.createOscillator();
        const bedGain = ctx.createGain();
        bed.type = 'sine';
        bed.frequency.setValueAtTime(144, ctx.currentTime);
        bedGain.gain.setValueAtTime(0.045, ctx.currentTime);
        bed.connect(bedGain);
        bedGain.connect(dest);
        bed.start();
        push(bed, bedGain);
        break;
      }
      case 'vip_brown_shield': {
        // Deep low-pass brown noise engineered to mask voices & traffic
        startNoiseLoop('brown', 'lowpass', 210, 0.65, 0.72);
        startNoiseLoop('pink', 'lowpass', 540, 0.8, 0.12);
        break;
      }
      default:
        break;
    }
  }

  public start(soundId: AmbientSoundId, volumePercent = 45): void {
    if (this.previewStopTimer !== null) {
      window.clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    if (soundId === 'none') {
      this.stop();
      return;
    }
    const graph = this.ensureContext();
    if (!graph) return;
    const { ctx, gain } = graph;

    if (this.activeSoundId === soundId && this.activeNodes.length > 0) {
      this.setVolume(volumePercent);
      return;
    }

    this.clearActiveNodes();
    this.activeSoundId = soundId;
    this.buildGraph(soundId, ctx, gain);
    this.setVolume(volumePercent);
  }

  public preview(soundId: AmbientSoundId, volumePercent = 50, durationMs = 4500): void {
    if (soundId === 'none') {
      this.stop();
      return;
    }
    this.start(soundId, volumePercent);
    this.previewStopTimer = window.setTimeout(() => {
      this.stop();
    }, durationMs);
  }

  public setVolume(volumePercent: number): void {
    if (!this.ctx || !this.masterGain) return;
    const clamped = Math.max(0, Math.min(100, volumePercent)) / 100;
    const target = clamped === 0 ? 0 : clamped * 0.65;
    const now = this.ctx.currentTime;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(target, now, 0.14);
    } catch {
      // Ignore
    }
  }

  public stop(): void {
    if (this.previewStopTimer !== null) {
      window.clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    this.activeSoundId = 'none';
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(0, now);
      } catch {
        // Ignore
      }
    }
    this.clearActiveNodes();
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public getActiveSoundId(): AmbientSoundId {
    return this.activeSoundId;
  }
}

export const focusAmbientEngine = new FocusAmbientAudioEngine();
