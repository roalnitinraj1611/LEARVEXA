import React, { useState } from 'react';
import {
  AlarmClock,
  ArrowLeft,
  ArrowRight,
  Check,
  Shield,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';

import { LEARVEXA_BRAND, LearvexaMark } from './LearvexaBrand';

export const FIRST_TIME_GUIDE_KEY = 'vyroniq_first_time_guide_seen_v1';

interface GuideSlide {
  id: string;
  badge: string;
  title: string;
  summary: string;
  points: string[];
  accent: string;
  Icon: React.FC<{ className?: string }>;
}

const GUIDE_SLIDES: GuideSlide[] = [
  {
    id: 'welcome',
    badge: '1 of 4',
    title: 'Welcome to LEARVEXA',
    summary: `${LEARVEXA_BRAND.tagline} — ${LEARVEXA_BRAND.hindiTagline}`,
    points: [
      'Everything saves privately on your device — zero account needed.',
      'Built for students — study, focus, exams & health, Made in India.',
      'Tap the ? button anytime to reopen this quick guide.',
    ],
    accent: '#00D68F',
    Icon: Sparkles,
  },
  {
    id: 'study',
    badge: '2 of 4',
    title: 'Strict Focus Lock & Study Routine',
    summary: 'Zero distractions with automatic fullscreen and desk-clock mode.',
    points: [
      'Focus Lock with Vertical & Horizontal Desk Mode + Screen Pinning.',
      'Flexible Normal, Strict & Kiosk modes with clean Fullscreen toggle.',
      'Synced Study Plan, Timetable, Attendance & OMR tests.',
    ],
    accent: '#438BFF',
    Icon: Shield,
  },
  {
    id: 'alarm',
    badge: '3 of 4',
    title: 'Smart Alarm',
    summary: 'Reliable wake-up alarms that ring automatically even when locked.',
    points: [
      'Auto-rings on time with screen ON or OFF, plus 5m / 10m snooze countdown.',
      'Wake missions: Math, Memory, Typing, Shake & native camera QR scan.',
      'Custom ringtones stored safely on device with validation & loud stream.',
    ],
    accent: '#06B6D4',
    Icon: AlarmClock,
  },
  {
    id: 'control',
    badge: '4 of 4',
    title: 'Full Control in Settings',
    summary: 'Keep only the tools that match your routine.',
    points: [
      'Show or hide any Main App or Health module.',
      'Customize attendance hour limits & category names.',
      'Switch Dark / Light / System theme or save backups.',
    ],
    accent: '#00D68F',
    Icon: SlidersHorizontal,
  },
];

interface FirstTimeGuideModalProps {
  onClose: () => void;
}

export const FirstTimeGuideModal: React.FC<FirstTimeGuideModalProps> = ({
  onClose,
}) => {
  const [step, setStep] = useState(0);
  const slide = GUIDE_SLIDES[step];
  const Icon = slide.Icon;
  const isLast = step === GUIDE_SLIDES.length - 1;

  const handleFinish = () => {
    try {
      localStorage.setItem(FIRST_TIME_GUIDE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/45 dark:bg-[#06080B]/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl bg-white dark:bg-[#10151D] border border-slate-200 dark:border-white/[0.1] shadow-2xl mobile-sheet-enter">
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <span
            className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
            style={{
              backgroundColor: `${slide.accent}1A`,
              color: slide.accent,
            }}
          >
            Quick Guide · {slide.badge}
          </span>
          <button
            type="button"
            onClick={handleFinish}
            className="min-h-[36px] px-2.5 rounded-xl text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] flex items-center gap-1"
            aria-label="Skip guide"
          >
            Skip
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Slide Body */}
        <div className="px-6 py-5 text-center space-y-4">
          {slide.id === 'welcome' ? (
            <div className="mx-auto w-fit rounded-2xl shadow-[0_0_28px_rgba(0,214,143,0.3)]">
              <LearvexaMark size={64} />
            </div>
          ) : (
            <div
              className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center border"
              style={{
                backgroundColor: `${slide.accent}18`,
                borderColor: `${slide.accent}45`,
                color: slide.accent,
              }}
            >
              <Icon className="w-8 h-8" />
            </div>
          )}

          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-[#F5F7F7] tracking-tight">
              {slide.title}
            </h2>
            <p className="text-sm text-[#929B9B]">{slide.summary}</p>
          </div>

          <ul className="text-left space-y-2.5 bg-[#0D1012] border border-white/[0.07] rounded-2xl p-4">
            {slide.points.map((pt, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[#F5F7F7] leading-snug"
              >
                <span
                  className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    backgroundColor: `${slide.accent}25`,
                    color: slide.accent,
                  }}
                >
                  <Check className="w-2.5 h-2.5" />
                </span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Progress Dots */}
        <div className="flex items-center justify-center gap-1.5 pb-3">
          {GUIDE_SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Go to slide ${idx + 1}`}
              className="h-2 rounded-full transition-all"
              style={{
                width: idx === step ? '22px' : '8px',
                backgroundColor: idx === step ? slide.accent : 'rgba(148,163,184,0.3)',
              }}
            />
          ))}
        </div>

        {/* Bottom Actions */}
        <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-2.5">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5 disabled:opacity-30"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={handleFinish}
              className="flex-1 min-h-[44px] px-5 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-xs font-bold text-black flex items-center justify-center gap-1.5"
            >
              Get Started
              <Check className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(GUIDE_SLIDES.length - 1, s + 1))}
              className="flex-1 min-h-[44px] px-5 rounded-xl text-xs font-bold text-black flex items-center justify-center gap-1.5"
              style={{ backgroundColor: slide.accent }}
            >
              Next
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
