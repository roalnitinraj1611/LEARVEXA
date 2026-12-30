import {
  AlarmAlertMode,
  AlarmRingtoneCategory,
  AlarmSoundId,
  AlarmVibrationMode,
} from './types';
import { getCustomRingtoneBlob } from './storage';

export const VIBRATION_PATTERN_SPECS: Record<
  AlarmVibrationMode,
  { label: string; pattern: number[]; repeatMs: number; description: string }
> = {
  strong: {
    label: 'Strong Vibration',
    pattern: [900, 140, 900, 140, 1100],
    repeatMs: 3250,
    description: 'High-duty wake bursts designed for heavy sleepers.',
  },
  continuous: {
    label: 'Continuous Vibration',
    pattern: [1500, 80, 1500, 80],
    repeatMs: 3180,
    description: 'Sustained near-continuous motor drive until dismissed.',
  },
  pulse: {
    label: 'Pulse Vibration',
    pattern: [420, 180, 420, 180, 700, 220],
    repeatMs: 2200,
    description: 'Sharp rhythmic escalating alarm pulse cadence.',
  },
};

export interface RingtoneCatalogItem {
  id: AlarmSoundId;
  name: string;
  category: AlarmRingtoneCategory;
  categoryLabel: string;
  loudnessLabel: 'Very Loud' | 'Loud' | 'Soft';
  description: string;
  isDefault?: boolean;
}

/** 100% original, copyright-free procedural tones organized into Hard, Medium, and Soft. */
export const ALARM_RINGTONE_CATALOG: RingtoneCatalogItem[] = [
  // HARD — Maximum clean wake-up power
  {
    id: 'learvexa_bass_wake',
    name: 'Wake Pulse Pro',
    category: 'hard',
    categoryLabel: 'Hard',
    loudnessLabel: 'Very Loud',
    description: 'Default signature alarm with deep punchy bass and crisp wake chimes.',
    isDefault: true,
  },
  {
    id: 'classic_twin_bell',
    name: 'Classic Twin Bell',
    category: 'hard',
    categoryLabel: 'Hard',
    loudnessLabel: 'Very Loud',
    description: 'Rapid metallic hammer strike between dual brass bells.',
  },
  {
    id: 'urgent_beacon',
    name: 'Dual Siren Beacon',
    category: 'hard',
    categoryLabel: 'Hard',
    loudnessLabel: 'Very Loud',
    description: 'High-penetration alternating dual-tone siren for deep sleepers.',
  },
  // MEDIUM — Strong, composed wake-up
  {
    id: 'vip_golden_horizon',
    name: 'Golden Horizon',
    category: 'medium',
    categoryLabel: 'Medium',
    loudnessLabel: 'Loud',
    description: 'Warm layered fifth chords with a bright rising wake shimmer.',
  },
  {
    id: 'vip_apex_pulse',
    name: 'Apex Pulse',
    category: 'medium',
    categoryLabel: 'Medium',
    loudnessLabel: 'Loud',
    description: 'Balanced dual-register morning pulse engineered for clear waking.',
  },
  {
    id: 'temple_bronze_bell',
    name: 'Bronze Temple Bell',
    category: 'medium',
    categoryLabel: 'Medium',
    loudnessLabel: 'Loud',
    description: 'Rich resonant strike bell with warm sustaining overtones.',
  },
  // SOFT — Gentle, calm morning start
  {
    id: 'vip_zen_crystal',
    name: 'Zen Crystal',
    category: 'soft',
    categoryLabel: 'Soft',
    loudnessLabel: 'Soft',
    description: 'Calm harmonic singing-bowl bloom for peaceful waking.',
  },
  {
    id: 'vip_velvet_sunrise',
    name: 'Velvet Sunrise',
    category: 'soft',
    categoryLabel: 'Soft',
    loudnessLabel: 'Soft',
    description: 'Smooth ascending major-7th progression for a gentle start.',
  },
  {
    id: 'dawn_birdsong_chime',
    name: 'Dawn Birdsong',
    category: 'soft',
    categoryLabel: 'Soft',
    loudnessLabel: 'Soft',
    description: 'Light morning warble paired with soft wake chimes.',
  },
];

const LEGACY_RINGTONE_META: Record<string, RingtoneCatalogItem> = {
  vip_royal_carillon: {
    id: 'vip_royal_carillon',
    name: 'Royal Carillon',
    category: 'medium',
    categoryLabel: 'Medium',
    loudnessLabel: 'Loud',
    description: 'Resonant bell arpeggio with clear overtones.',
  },
  mechanical_ring: {
    id: 'mechanical_ring',
    name: 'Mechanical Ring',
    category: 'hard',
    categoryLabel: 'Hard',
    loudnessLabel: 'Loud',
    description: 'Wind-up clock resonance with crisp upper harmonics.',
  },
  emerald_pulse: {
    id: 'emerald_pulse',
    name: 'Emerald Pulse',
    category: 'medium',
    categoryLabel: 'Medium',
    loudnessLabel: 'Loud',
    description: 'Crisp repeating digital watch chime.',
  },
  sharp_quartz_beep: {
    id: 'sharp_quartz_beep',
    name: 'Quartz Beep',
    category: 'hard',
    categoryLabel: 'Hard',
    loudnessLabel: 'Very Loud',
    description: 'Rapid quadruple-beep bedside digital clock pattern.',
  },
  deep_chime: {
    id: 'deep_chime',
    name: 'Morning Bell',
    category: 'soft',
    categoryLabel: 'Soft',
    loudnessLabel: 'Soft',
    description: 'Clear harmonic bell chord with warm overtones.',
  },
  hyper_synth_alarm: {
    id: 'hyper_synth_alarm',
    name: 'Synth Arpeggio',
    category: 'hard',
    categoryLabel: 'Hard',
    loudnessLabel: 'Very Loud',
    description: 'Rising high-energy synth sequence.',
  },
  cyber_siren_pro: {
    id: 'cyber_siren_pro',
    name: 'Electro Pulse',
    category: 'hard',
    categoryLabel: 'Hard',
    loudnessLabel: 'Very Loud',
    description: 'Alternating electronic alarm cadence.',
  },
  mountain_stream_rise: {
    id: 'mountain_stream_rise',
    name: 'Morning Cascade',
    category: 'soft',
    categoryLabel: 'Soft',
    loudnessLabel: 'Soft',
    description: 'Ascending acoustic intervals for a calm focus.',
  },
};

export function getRingtoneInfo(soundId: AlarmSoundId, customName?: string): RingtoneCatalogItem {
  if (soundId === 'custom_audio') {
    return {
      id: 'custom_audio',
      name: customName || 'Custom Local Audio',
      category: 'custom',
      categoryLabel: 'Custom',
      loudnessLabel: 'Loud',
      description: 'User-selected audio file stored locally on your device.',
    };
  }
  return (
    ALARM_RINGTONE_CATALOG.find((item) => item.id === soundId) ||
    LEGACY_RINGTONE_META[soundId] ||
    ALARM_RINGTONE_CATALOG[0]
  );
}

interface PlaybackOptions {
  soundId: AlarmSoundId;
  volumePercent?: number;
  highVolumeBoost?: boolean;
  gradualVolume?: boolean;
  vibration?: boolean;
  vibrationMode?: AlarmVibrationMode;
  alertMode?: AlarmAlertMode;
  customRingtoneId?: string;
  loop?: boolean;
  onCustomFallback?: (reason: string) => void;
}

export interface CustomRingtoneValidationResult {
  ok: boolean;
  reason?: string;
}

export interface PlaybackResult {
  usingCustomAudio: boolean;
  customFallbackUsed: boolean;
  customFallbackReason?: string;
  blockedByAutoplay: boolean;
  vibrationTriggered: boolean;
}

class SmartAlarmAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private bassBoost: BiquadFilterNode | null = null;
  private limiter: WaveShaperNode | null = null;
  private masterGain: GainNode | null = null;
  private loopTimer: number | null = null;
  private vibrationTimer: number | null = null;
  private vibrationPreviewStopTimer: number | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private customObjectUrl: string | null = null;
  private previewStopTimer: number | null = null;
  private activeNodes: AudioNode[] = [];
  private playbackToken = 0;

  private buildSoftLimiterCurve(): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      // Smooth studio soft-knee limiter capped safely at 0.94 to avoid speaker distortion
      curve[i] = Math.tanh(x * 1.35) * 0.94;
    }
    return curve;
  }

  private ensureGraph(): { ctx: AudioContext; destination: AudioNode; masterGain: GainNode } {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
      this.bassBoost = this.ctx.createBiquadFilter();
      this.bassBoost.type = 'lowshelf';
      this.bassBoost.frequency.setValueAtTime(175, this.ctx.currentTime);
      this.bassBoost.gain.setValueAtTime(4.5, this.ctx.currentTime);

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(10, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(10, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.002, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.limiter = this.ctx.createWaveShaper();
      this.limiter.curve = this.buildSoftLimiterCurve();
      this.limiter.oversample = '2x';

      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.bassBoost);
      this.bassBoost.connect(this.compressor);
      this.compressor.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return {
      ctx: this.ctx,
      destination: this.masterGain!,
      masterGain: this.masterGain!,
    };
  }

  private computeTargetGain(volumePercent = 100, highVolumeBoost = true): number {
    const normalized = Math.max(0.08, Math.min(1, volumePercent / 100));
    const boostMultiplier = highVolumeBoost ? 1.55 : 0.9;
    return Math.min(1.6, normalized * boostMultiplier);
  }

  private scheduleSynthBurst(soundId: AlarmSoundId, dest: AudioNode, ctx: AudioContext): number {
    const now = ctx.currentTime;

    const triggerTone = (
      freq: number,
      startOffset: number,
      dur: number,
      type: OscillatorType,
      level = 0.55,
      freqEnd?: number
    ) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (freqEnd) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + startOffset + dur);
      }
      g.gain.setValueAtTime(0.001, now + startOffset);
      g.gain.linearRampToValueAtTime(level, now + startOffset + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
      this.activeNodes.push(osc, g);
      if (this.activeNodes.length > 160) {
        const stale = this.activeNodes.splice(0, this.activeNodes.length - 80);
        stale.forEach((n) => {
          try {
            n.disconnect();
          } catch {
            // Ignore
          }
        });
      }
    };

    switch (soundId) {
      case 'learvexa_bass_wake': {
        // Signature full-bass + crisp wake-up transient (safe studio loudness)
        const hits = [
          { t: 0.0, bass: 110.0, chime: 1760.0, d: 0.22 },
          { t: 0.24, bass: 146.83, chime: 2349.32, d: 0.22 },
          { t: 0.50, bass: 164.81, chime: 2637.02, d: 0.28 },
          { t: 0.82, bass: 146.83, chime: 2093.0, d: 0.2 },
        ];
        hits.forEach(({ t, bass, chime, d }) => {
          // Deep bass punch + warm octave harmonic (audible even on small phone speakers)
          triggerTone(bass, t, d, 'sine', 0.78, bass * 0.92);
          triggerTone(bass * 2, t, d * 0.85, 'triangle', 0.56);
          // Ear-sensitive crisp wake transient (cuts straight through sleep)
          triggerTone(chime, t, d * 0.7, 'sawtooth', 0.34);
          triggerTone(chime * 0.5, t, d * 0.78, 'triangle', 0.38);
        });
        return 1180;
      }
      case 'vip_golden_horizon': {
        const chordNotes = [
          { f: 392.0, t: 0.0, d: 0.9 },
          { f: 587.33, t: 0.14, d: 0.85 },
          { f: 783.99, t: 0.28, d: 0.85 },
          { f: 1174.66, t: 0.44, d: 0.95 },
        ];
        chordNotes.forEach(({ f, t, d }) => {
          triggerTone(f, t, d, 'triangle', 0.42);
          triggerTone(f * 2, t + 0.02, d * 0.65, 'sine', 0.18);
        });
        return 1550;
      }
      case 'vip_royal_carillon': {
        const seq = [659.25, 830.61, 987.77, 1318.51, 987.77, 1318.51];
        seq.forEach((f, idx) => {
          const offset = idx * 0.17;
          triggerTone(f, offset, 0.55, 'sine', 0.52);
          triggerTone(f * 1.5, offset, 0.34, 'triangle', 0.2);
          triggerTone(f * 3, offset, 0.18, 'sine', 0.12);
        });
        return 1450;
      }
      case 'vip_apex_pulse': {
        const steps = [0, 0.18, 0.36, 0.62, 0.8];
        steps.forEach((offset, idx) => {
          const base = idx >= 3 ? 1046.5 : 880;
          triggerTone(base, offset, 0.13, 'sawtooth', 0.42);
          triggerTone(base * 0.5, offset, 0.14, 'triangle', 0.52);
          triggerTone(base * 1.5, offset, 0.08, 'sine', 0.22);
        });
        return 1250;
      }
      case 'vip_zen_crystal': {
        triggerTone(432, 0, 1.35, 'sine', 0.52);
        triggerTone(864, 0.06, 1.05, 'sine', 0.26);
        triggerTone(1296, 0.22, 0.85, 'triangle', 0.2);
        triggerTone(648, 0.42, 0.95, 'sine', 0.32);
        return 1650;
      }
      case 'vip_velvet_sunrise': {
        const maj7 = [261.63, 329.63, 392.0, 493.88, 659.25];
        maj7.forEach((f, idx) => {
          const t = idx * 0.19;
          triggerTone(f, t, 0.78, 'sine', 0.38);
          triggerTone(f * 2, t + 0.03, 0.52, 'triangle', 0.16);
        });
        return 1600;
      }
      case 'classic_twin_bell': {
        for (let i = 0; i < 14; i++) {
          const t = i * 0.065;
          triggerTone(i % 2 === 0 ? 1960 : 2120, t, 0.055, 'triangle', 0.65);
          triggerTone(i % 2 === 0 ? 2940 : 3180, t, 0.045, 'sine', 0.35);
        }
        return 1150;
      }
      case 'mechanical_ring': {
        for (let i = 0; i < 10; i++) {
          const t = i * 0.08;
          triggerTone(1480, t, 0.07, 'square', 0.35);
          triggerTone(2220, t, 0.06, 'triangle', 0.45);
        }
        return 1100;
      }
      case 'urgent_beacon': {
        triggerTone(880, 0, 0.28, 'sawtooth', 0.62, 1180);
        triggerTone(1180, 0.3, 0.28, 'sawtooth', 0.62, 880);
        triggerTone(960, 0.62, 0.26, 'square', 0.48, 1320);
        return 1050;
      }
      case 'sharp_quartz_beep': {
        [0, 0.14, 0.28, 0.42].forEach((offset) => {
          triggerTone(2450, offset, 0.09, 'square', 0.55);
          triggerTone(1225, offset, 0.09, 'triangle', 0.3);
        });
        return 1000;
      }
      case 'emerald_pulse': {
        [0, 0.22, 0.44].forEach((offset, idx) => {
          triggerTone(idx === 2 ? 988 : 740, offset, 0.16, 'triangle', 0.6);
          triggerTone(idx === 2 ? 1480 : 1110, offset, 0.14, 'sine', 0.35);
        });
        return 1100;
      }
      case 'temple_bronze_bell': {
        triggerTone(587, 0, 1.15, 'sine', 0.68);
        triggerTone(1174, 0, 0.85, 'triangle', 0.42);
        triggerTone(1760, 0, 0.55, 'sine', 0.25);
        return 1350;
      }
      case 'deep_chime': {
        triggerTone(528, 0, 0.9, 'sine', 0.62);
        triggerTone(792, 0.18, 0.8, 'sine', 0.45);
        triggerTone(1056, 0.36, 0.75, 'triangle', 0.3);
        return 1300;
      }
      case 'hyper_synth_alarm': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((f, i) => {
          triggerTone(f, i * 0.11, 0.12, 'sawtooth', 0.48);
          triggerTone(f * 0.5, i * 0.11, 0.12, 'triangle', 0.4);
        });
        return 900;
      }
      case 'cyber_siren_pro': {
        triggerTone(740, 0, 0.22, 'square', 0.52);
        triggerTone(1108, 0.22, 0.22, 'square', 0.52);
        triggerTone(880, 0.44, 0.22, 'sawtooth', 0.55);
        triggerTone(1318, 0.66, 0.22, 'sawtooth', 0.55);
        return 1000;
      }
      case 'dawn_birdsong_chime': {
        triggerTone(1320, 0, 0.14, 'sine', 0.48, 1760);
        triggerTone(1680, 0.18, 0.16, 'sine', 0.45, 2090);
        triggerTone(1046, 0.42, 0.45, 'triangle', 0.42);
        triggerTone(1568, 0.52, 0.42, 'sine', 0.35);
        return 1300;
      }
      case 'mountain_stream_rise': {
        const freqs = [440, 554.37, 659.25, 880];
        freqs.forEach((f, idx) => {
          triggerTone(f, idx * 0.18, 0.36, 'sine', 0.48);
        });
        return 1250;
      }
      default: {
        triggerTone(880, 0, 0.35, 'triangle', 0.6);
        return 1000;
      }
    }
  }

  public getVibrationPattern(mode: AlarmVibrationMode = 'strong'): number[] {
    return VIBRATION_PATTERN_SPECS[mode]?.pattern ?? VIBRATION_PATTERN_SPECS.strong.pattern;
  }

  public triggerVibration(
    patternOrMode: number[] | AlarmVibrationMode = 'strong'
  ): boolean {
    const pattern = Array.isArray(patternOrMode)
      ? patternOrMode
      : this.getVibrationPattern(patternOrMode);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        return navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported vibrate errors
    }
    return false;
  }

  public startVibrationLoop(
    mode: AlarmVibrationMode = 'strong',
    loop = true
  ): boolean {
    this.stopVibration();
    const spec = VIBRATION_PATTERN_SPECS[mode] ?? VIBRATION_PATTERN_SPECS.strong;
    const triggered = this.triggerVibration(spec.pattern);
    if (loop) {
      this.vibrationTimer = window.setInterval(() => {
        this.triggerVibration(spec.pattern);
      }, spec.repeatMs);
    }
    return triggered;
  }

  public testVibration(mode: AlarmVibrationMode = 'strong', durationMs = 2400): boolean {
    this.stopVibration();
    const spec = VIBRATION_PATTERN_SPECS[mode] ?? VIBRATION_PATTERN_SPECS.strong;
    const ok = this.triggerVibration(spec.pattern);
    this.vibrationPreviewStopTimer = window.setTimeout(() => {
      this.stopVibration();
    }, durationMs);
    return ok;
  }

  public stopVibration(): void {
    if (this.vibrationTimer !== null) {
      clearInterval(this.vibrationTimer);
      this.vibrationTimer = null;
    }
    if (this.vibrationPreviewStopTimer !== null) {
      clearTimeout(this.vibrationPreviewStopTimer);
      this.vibrationPreviewStopTimer = null;
    }
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(0);
      }
    } catch {
      // Ignore
    }
  }

  /** Validate that a custom ringtone exists in IndexedDB and has a non-empty audio payload */
  public async validateCustomRingtone(
    customRingtoneId?: string
  ): Promise<CustomRingtoneValidationResult> {
    if (!customRingtoneId) {
      return { ok: false, reason: 'No custom ringtone file is linked to this alarm.' };
    }
    try {
      const stored = await getCustomRingtoneBlob(customRingtoneId);
      if (!stored || !stored.data || stored.data.byteLength === 0) {
        return { ok: false, reason: 'Selected custom ringtone file is missing or empty.' };
      }
      const mime = (stored.mimeType || 'audio/mpeg').toLowerCase();
      if (typeof Audio !== 'undefined') {
        const probe = document.createElement('audio');
        const support = probe.canPlayType(mime);
        if (support === '' && !/^audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|m4a|aac|webm)$/i.test(mime)) {
          return {
            ok: false,
            reason: `Audio format (${mime}) may not play on this device.`,
          };
        }
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: 'Could not read custom ringtone from device storage.' };
    }
  }

  public async startPlayback(opts: PlaybackOptions): Promise<PlaybackResult> {
    this.stopAll();
    const myToken = this.playbackToken;

    const shouldLoop = opts.loop !== false;
    const vibrationMode: AlarmVibrationMode = opts.vibrationMode ?? 'strong';
    const alertMode: AlarmAlertMode = opts.alertMode ?? 'sound_vibration';
    const enableVibration = alertMode === 'vibration_only' || opts.vibration !== false;

    const vibrationTriggered = enableVibration
      ? this.startVibrationLoop(vibrationMode, shouldLoop)
      : false;

    // Vibration Only mode intentionally skips audible ringtone playback
    if (alertMode === 'vibration_only') {
      if (!shouldLoop) {
        this.previewStopTimer = window.setTimeout(() => {
          if (this.playbackToken === myToken) {
            this.stopVibration();
          }
        }, 2400);
      }
      return {
        usingCustomAudio: false,
        customFallbackUsed: false,
        blockedByAutoplay: false,
        vibrationTriggered,
      };
    }

    const targetGain = this.computeTargetGain(opts.volumePercent, opts.highVolumeBoost);
    let customFallbackUsed = false;
    let customFallbackReason: string | undefined;

    if (opts.soundId === 'custom_audio') {
      if (!opts.customRingtoneId) {
        customFallbackUsed = true;
        customFallbackReason =
          'Custom ringtone reference missing — using fallback alarm tone (Digital Siren Beacon).';
      } else {
        try {
          const stored = await getCustomRingtoneBlob(opts.customRingtoneId);
          if (this.playbackToken !== myToken) {
            return {
              usingCustomAudio: false,
              customFallbackUsed: false,
              blockedByAutoplay: false,
              vibrationTriggered,
            };
          }
          if (!stored || !stored.data || stored.data.byteLength === 0) {
            customFallbackUsed = true;
            customFallbackReason =
              'Custom ringtone file not found on device — using fallback alarm tone (Wake Pulse Pro).';
          } else {
            const blob = new Blob([stored.data], { type: stored.mimeType || 'audio/mpeg' });
            this.customObjectUrl = URL.createObjectURL(blob);
            const el = new Audio(this.customObjectUrl);
            el.loop = shouldLoop;
            el.preload = 'auto';
            const targetVol = Math.min(1, Math.max(0.05, (opts.volumePercent ?? 100) / 100));
            const startVol = Math.min(targetVol, 0.2);
            el.volume = opts.gradualVolume && shouldLoop ? startVol : targetVol;
            this.customAudioEl = el;
            // Controlled single fallback if runtime decoding fails mid-alarm
            el.onerror = () => {
              if (this.playbackToken !== myToken) return;
              if (this.customAudioEl === el) {
                this.customAudioEl = null;
                if (this.customObjectUrl) {
                  URL.revokeObjectURL(this.customObjectUrl);
                  this.customObjectUrl = null;
                }
                opts.onCustomFallback?.(
                  'Custom ringtone could not be played — using fallback alarm tone (Wake Pulse Pro).'
                );
                void this.startPlayback({
                  ...opts,
                  soundId: 'learvexa_bass_wake',
                  gradualVolume: false,
                  customRingtoneId: undefined,
                  onCustomFallback: undefined,
                });
              }
            };
            await el.play();
            if (this.playbackToken !== myToken) {
              el.pause();
              el.src = '';
              if (this.customObjectUrl) {
                URL.revokeObjectURL(this.customObjectUrl);
                this.customObjectUrl = null;
              }
              return {
                usingCustomAudio: false,
                customFallbackUsed: false,
                blockedByAutoplay: false,
                vibrationTriggered,
              };
            }

            if (opts.gradualVolume && shouldLoop && targetVol > startVol) {
              const startTs = Date.now();
              this.loopTimer = window.setInterval(() => {
                if (this.playbackToken !== myToken || !this.customAudioEl) {
                  if (this.loopTimer !== null) {
                    clearInterval(this.loopTimer);
                    this.loopTimer = null;
                  }
                  return;
                }
                const progress = Math.min(1, (Date.now() - startTs) / 15000);
                this.customAudioEl.volume = Math.min(
                  1,
                  startVol + (targetVol - startVol) * progress
                );
                if (progress >= 1 && this.loopTimer !== null) {
                  clearInterval(this.loopTimer);
                  this.loopTimer = null;
                }
              }, 800);
            }
            return {
              usingCustomAudio: true,
              customFallbackUsed: false,
              blockedByAutoplay: false,
              vibrationTriggered,
            };
          }
        } catch (err) {
          if (this.customAudioEl) {
            try {
              this.customAudioEl.pause();
              this.customAudioEl.src = '';
            } catch {
              // Ignore
            }
            this.customAudioEl = null;
          }
          if (this.customObjectUrl) {
            URL.revokeObjectURL(this.customObjectUrl);
            this.customObjectUrl = null;
          }
          const isAutoplay =
            err instanceof Error &&
            (err.name === 'NotAllowedError' || /user gesture|autoplay/i.test(err.message));
          if (isAutoplay) {
            return {
              usingCustomAudio: false,
              customFallbackUsed: false,
              blockedByAutoplay: true,
              vibrationTriggered,
            };
          }
          customFallbackUsed = true;
          customFallbackReason =
            'Custom ringtone could not be decoded — using fallback alarm tone (Wake Pulse Pro).';
        }
      }
    }

    try {
      const { ctx, destination, masterGain } = this.ensureGraph();
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);

      if (opts.gradualVolume && shouldLoop) {
        masterGain.gain.setValueAtTime(Math.max(0.08, targetGain * 0.2), now);
        masterGain.gain.linearRampToValueAtTime(targetGain, now + 15);
      } else {
        masterGain.gain.setValueAtTime(targetGain, now);
      }

      const effectiveSound: AlarmSoundId =
        opts.soundId === 'custom_audio' ? 'learvexa_bass_wake' : opts.soundId;

      const intervalMs = this.scheduleSynthBurst(effectiveSound, destination, ctx);

      if (ctx.state === 'suspended') {
        await Promise.race([
          ctx.resume().catch(() => {}),
          new Promise<void>((resolve) => window.setTimeout(resolve, 120)),
        ]);
        if (this.playbackToken !== myToken) {
          return {
            usingCustomAudio: false,
            customFallbackUsed: false,
            blockedByAutoplay: false,
            vibrationTriggered,
          };
        }
      }

      if (shouldLoop) {
        this.loopTimer = window.setInterval(() => {
          if (this.playbackToken !== myToken || !this.ctx || !this.masterGain) return;
          if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
          this.scheduleSynthBurst(effectiveSound, this.masterGain, this.ctx);
        }, intervalMs);
      } else {
        this.previewStopTimer = window.setTimeout(() => {
          if (this.playbackToken === myToken) {
            this.stopAll();
          }
        }, Math.max(1500, intervalMs + 250));
      }

      return {
        usingCustomAudio: false,
        customFallbackUsed,
        customFallbackReason,
        blockedByAutoplay: ctx.state === 'suspended',
        vibrationTriggered,
      };
    } catch {
      return {
        usingCustomAudio: false,
        customFallbackUsed,
        customFallbackReason,
        blockedByAutoplay: true,
        vibrationTriggered,
      };
    }
  }

  public async preview(
    opts: Omit<PlaybackOptions, 'loop' | 'gradualVolume'>
  ): Promise<PlaybackResult> {
    return this.startPlayback({
      ...opts,
      gradualVolume: false,
      loop: false,
    });
  }

  public stopAll(): void {
    this.playbackToken += 1;
    if (this.loopTimer !== null) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.previewStopTimer !== null) {
      clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.src = '';
      this.customAudioEl = null;
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    this.activeNodes.forEach((n) => {
      try {
        if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
          (n as OscillatorNode).stop();
        }
      } catch {
        // Ignore already-stopped nodes
      }
      try {
        n.disconnect();
      } catch {
        // Ignore
      }
    });
    this.activeNodes = [];
    if (this.masterGain && this.ctx && this.ctx.state !== 'closed') {
      try {
        this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      } catch {
        // Ignore
      }
    }
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
    this.stopVibration();
  }
}

export const alarmAudioEngine = new SmartAlarmAudioEngine();
