import React, { useEffect, useState } from 'react';

export const LEARVEXA_BRAND = {
  name: 'LEARVEXA',
  packageId: 'com.learvexa.app',
  releaseYear: '2026',
  tagline: 'Your All-in-One Student Solution.',
  hindiTagline: 'पढ़ाई से सफलता तक, सब कुछ एक जगह।',
  category: 'Offline-First Student Ecosystem',
  origin: 'Made in India',
  aboutDescription:
    'LEARVEXA is built with one clear purpose: helping students study with real discipline, zero distractions, and complete privacy on Android phones and tablets. It brings together Focus Lock (Vertical & Horizontal Desk Mode with Android Screen Pinning), Lock-Screen Smart Alarms, Study Plans, Library Attendance, Timetable, Calc Speed Master, OMR Tests, Offline PDF Library, Document Scanner, Job Utilities, and Student Health — 100% offline on your device with no account or ads.',
  aboutDescriptionHi:
    'LEARVEXA का एक ही मकसद है — छात्रों को बिना भटकाव, पूरे अनुशासन और पूर्ण प्राइवेसी के साथ पढ़ाई में आगे बढ़ाना। इस एक ही ऑफ़लाइन ऐप में Focus Lock (Vertical व Horizontal Desk Mode + Screen Pinning), Lock-Screen Smart Alarm, Study Plan, Library Attendance, Timetable, Calc Speed Master, OMR Sheet, PDF Library, Document Scanner, Job Utility और Health & Wellness मिलते हैं — सारा डेटा सिर्फ आपके फ़ोन पर सुरक्षित रहता है, बिना किसी अकाउंट या विज्ञापन के।',
} as const;

interface LearvexaMarkProps {
  className?: string;
  size?: number;
}

/**
 * Refined flagship LEARVEXA emblem:
 * Architectural brushed-silver L pillar with ascending emerald-mint twin wings on deep obsidian.
 */
export const LearvexaMark: React.FC<LearvexaMarkProps> = ({
  className = '',
  size = 32,
}) => {
  const uid = React.useId().replace(/:/g, '');
  const bgId = `lv-bg-${uid}`;
  const silverId = `lv-sil-${uid}`;
  const emeraldId = `lv-em-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={bgId} cx="50%" cy="38%" r="68%">
          <stop offset="0%" stopColor="#122821" />
          <stop offset="56%" stopColor="#080C12" />
          <stop offset="100%" stopColor="#05070A" />
        </radialGradient>
        <linearGradient id={silverId} x1="17" y1="15" x2="39" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#D7E0EA" />
          <stop offset="100%" stopColor="#8E9BAE" />
        </linearGradient>
        <linearGradient id={emeraldId} x1="23" y1="16" x2="49" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7AF0C5" />
          <stop offset="50%" stopColor="#00D68F" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${bgId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="62.5"
        height="62.5"
        rx="15.25"
        stroke="#FFFFFF"
        strokeOpacity="0.12"
        strokeWidth="1"
      />
      {/* Architectural L pillar */}
      <path d="M18 16H24.6V41.2H39.2L43 47H18V16Z" fill={`url(#${silverId})`} />
      <path d="M24.6 16L27.5 19V38.2H37.2L39.2 41.2H24.6V16Z" fill={`url(#${emeraldId})`} />
      {/* Ascending twin chevron wings */}
      <path
        d="M28.5 31.6C31.2 24.4 39.2 21.8 48 16.2C47 21.8 43.4 25.8 37 28.4C33.6 29.8 30.8 30.6 28.5 31.6Z"
        fill={`url(#${silverId})`}
      />
      <path
        d="M29.6 36.2C32.6 30.2 39 28 45.6 23.8C44.6 28.4 41.6 32 36 34C33.5 34.9 31.6 35.5 29.6 36.2Z"
        fill={`url(#${emeraldId})`}
      />
    </svg>
  );
};

interface LearvexaLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}

export const LearvexaLogo: React.FC<LearvexaLogoProps> = ({
  size = 'md',
  showTagline = false,
  className = '',
}) => {
  const iconSize = size === 'sm' ? 28 : size === 'lg' ? 48 : 34;
  const gapCls = size === 'sm' ? 'gap-2.5' : 'gap-2.5';
  const titleCls =
    size === 'sm'
      ? 'text-[15px] tracking-[0.06em]'
      : size === 'lg'
      ? 'text-2xl sm:text-3xl tracking-[0.1em]'
      : 'text-[17px] tracking-[0.08em]';

  return (
    <div className={`inline-flex items-center ${gapCls} min-w-0 max-w-full ${className}`}>
      <div className="rounded-[10px] shadow-[0_6px_18px_-6px_rgba(0,214,143,0.35)] shrink-0">
        <LearvexaMark size={iconSize} />
      </div>
      <div className="min-w-0">
        <div
          className={`font-display font-extrabold leading-none whitespace-nowrap truncate text-[#F5F7F7] ${titleCls}`}
        >
          <span>LEAR</span>
          <span className="text-[#00D68F]">VEXA</span>
        </div>
        {showTagline && (
          <p className="mt-1 text-[10px] text-[#929B9B] font-medium truncate">
            {LEARVEXA_BRAND.tagline}
          </p>
        )}
      </div>
    </div>
  );
};

interface LearvexaSplashScreenProps {
  onDone: () => void;
}

/**
 * Flagship minimal obsidian splash screen with the new LEARVEXA emblem.
 * Auto-dismisses quickly and respects prefers-reduced-motion.
 */
export const LearvexaSplashScreen: React.FC<LearvexaSplashScreenProps> = ({
  onDone,
}) => {
  const [fading, setFading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const dismissedRef = React.useRef(false);
  const timersRef = React.useRef<number[]>([]);

  const clearTimers = React.useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const finishOnce = React.useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    clearTimers();
    onDone();
  }, [clearTimers, onDone]);

  useEffect(() => {
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fadeTimer = window.setTimeout(
      () => setFading(true),
      reduceMotion ? 150 : 780
    );
    const doneTimer = window.setTimeout(finishOnce, reduceMotion ? 220 : 1120);
    timersRef.current.push(fadeTimer, doneTimer);
    return clearTimers;
  }, [clearTimers, finishOnce]);

  return (
    <div
      role="status"
      aria-label="Loading LEARVEXA"
      onClick={() => {
        if (dismissedRef.current) return;
        clearTimers();
        setFading(true);
        timersRef.current.push(window.setTimeout(finishOnce, 180));
      }}
      className={`fixed inset-0 z-[140] flex flex-col items-center justify-center bg-[#F6F8FB] dark:bg-[#06080B] px-6 text-center transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle ambient emerald halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-80 w-80 rounded-full blur-3xl opacity-20 dark:opacity-30"
        style={{
          background:
            'radial-gradient(circle, rgba(0,214,143,0.28) 0%, rgba(16,185,129,0.08) 45%, transparent 72%)',
        }}
      />

      <div className="relative flex flex-col items-center gap-5">
        <div className="rounded-[26px] p-1 bg-white dark:bg-gradient-to-b dark:from-white/15 dark:to-white/[0.02] border border-slate-200/80 dark:border-transparent shadow-[0_18px_40px_-16px_rgba(15,23,42,0.22),0_0_32px_-12px_rgba(0,214,143,0.28)] dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85),0_0_42px_-12px_rgba(0,214,143,0.32)]">
          {!imgFailed ? (
            <img
              src="/pwa-192x192.png"
              alt="LEARVEXA emblem"
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-[22px] object-cover"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <LearvexaMark size={104} />
          )}
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[0.14em] text-[#0B1220] dark:text-white">
            <span>LEAR</span>
            <span className="text-[#059669] dark:text-[#00D68F]">VEXA</span>
          </h1>
          <p className="text-[13px] font-medium text-slate-600 dark:text-slate-300/90 tracking-tight">
            {LEARVEXA_BRAND.tagline}
          </p>
        </div>

        <div className="mt-2 w-28 h-[2px] rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
          <div className="h-full w-full bg-gradient-to-r from-transparent via-[#00D68F] to-transparent animate-pulse" />
        </div>
      </div>
    </div>
  );
};
