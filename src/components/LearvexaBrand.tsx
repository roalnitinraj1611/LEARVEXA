import React, { useEffect, useState } from 'react';

export const LEARVEXA_BRAND = {
  name: 'LEARVEXA',
  tagline: 'Your All-in-One Student Solution.',
  hindiTagline: 'पढ़ाई से सफलता तक, सब कुछ एक जगह।',
  category: 'Smart AI-Powered Student Ecosystem',
  aboutDescription:
    'LEARVEXA is an intelligent student platform designed to bring study management, PDF learning, smart alarms, attendance tracking, digital tools, exam preparation and AI-powered learning experiences together in one place.',
  aboutDescriptionHi:
    'LEARVEXA एक स्मार्ट स्टूडेंट प्लेटफ़ॉर्म है जो पढ़ाई प्रबंधन, PDF लर्निंग, स्मार्ट अलार्म, अटेंडेंस ट्रैकिंग, डिजिटल टूल्स, परीक्षा तैयारी और स्मार्ट लर्निंग अनुभवों को एक ही जगह पर जोड़ता है।',
} as const;

interface LearvexaMarkProps {
  className?: string;
  size?: number;
}

/**
 * Crisp scalable vector emblem matching the LEARVEXA app icon:
 * Fused geometric L + ascending V book-wing + top AI prism node.
 */
export const LearvexaMark: React.FC<LearvexaMarkProps> = ({
  className = '',
  size = 32,
}) => {
  const gradId = React.useId();
  const wingId = `${gradId}-wing`;
  const nodeId = `${gradId}-node`;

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
        <linearGradient id={gradId} x1="10" y1="16" x2="54" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="52%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id={wingId} x1="12" y1="16" x2="52" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="48%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#A78BFA" />
        </linearGradient>
        <linearGradient id={nodeId} x1="28" y1="10" x2="36" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="#080E1E" />
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="14"
        stroke="#6366F1"
        strokeOpacity="0.32"
        strokeWidth="1.2"
      />
      {/* Top prism node */}
      <path d="M32 10L36.2 14.2L32 18.4L27.8 14.2Z" fill={`url(#${nodeId})`} />
      {/* Upper open-book wing */}
      <path d="M12.5 16.5L32 27.5L51.5 16.5L46.5 25L32 33L17.5 25Z" fill={`url(#${wingId})`} />
      {/* Left geometric L pillar */}
      <path d="M14.5 27.5H20.8V44.2H31.2V50.2H14.5Z" fill={`url(#${gradId})`} />
      {/* Right ascending V chevron */}
      <path d="M23.5 31.2L32 42.2L48.5 23.2L42.8 34.5L32 50.6L22.5 37.8Z" fill={`url(#${gradId})`} />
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
  const iconSize = size === 'sm' ? 26 : size === 'lg' ? 48 : 34;
  const gapCls = size === 'sm' ? 'gap-2' : 'gap-2.5';
  const titleCls =
    size === 'sm'
      ? 'text-[14px] tracking-[0.05em]'
      : size === 'lg'
      ? 'text-2xl sm:text-3xl tracking-[0.12em]'
      : 'text-[18px] tracking-[0.08em]';

  return (
    <div className={`inline-flex items-center ${gapCls} min-w-0 max-w-full ${className}`}>
      <LearvexaMark size={iconSize} />
      <div className="min-w-0">
        <div
          className={`font-display font-extrabold leading-none whitespace-nowrap truncate text-[#F5F7F7] ${titleCls}`}
        >
          <span>LEAR</span>
          <span className="bg-gradient-to-r from-[#3B82F6] via-[#6366F1] to-[#8B5CF6] bg-clip-text text-transparent">
            VEXA
          </span>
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
 * Lightweight, non-blocking branded splash screen shown briefly on initial load.
 * Auto-dismisses quickly and respects prefers-reduced-motion.
 */
export const LearvexaSplashScreen: React.FC<LearvexaSplashScreenProps> = ({
  onDone,
}) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fadeTimer = window.setTimeout(
      () => setFading(true),
      reduceMotion ? 150 : 750
    );
    const doneTimer = window.setTimeout(onDone, reduceMotion ? 220 : 1080);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div
      role="status"
      aria-label="Loading LEARVEXA"
      onClick={() => {
        setFading(true);
        window.setTimeout(onDone, 180);
      }}
      className={`fixed inset-0 z-[140] flex flex-col items-center justify-center bg-[#050810] px-6 text-center transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle radial blue/violet ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-72 w-72 rounded-full blur-3xl opacity-25"
        style={{
          background:
            'radial-gradient(circle, rgba(99,102,241,0.55) 0%, rgba(59,130,246,0.22) 45%, transparent 72%)',
        }}
      />

      <div className="relative flex flex-col items-center gap-4">
        <div className="relative">
          <img
            src="/pwa-192x192.png"
            alt="LEARVEXA logo"
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl object-cover shadow-[0_0_48px_rgba(99,102,241,0.28)]"
            onError={(e) => {
              // Fall back seamlessly to inline SVG if asset fails
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[0.16em] text-white">
            <span>LEAR</span>
            <span className="bg-gradient-to-r from-[#3B82F6] via-[#6366F1] to-[#A78BFA] bg-clip-text text-transparent">
              VEXA
            </span>
          </h1>
          <p className="text-sm font-medium text-slate-300">
            {LEARVEXA_BRAND.tagline}
          </p>
          <p className="text-xs text-slate-400">
            {LEARVEXA_BRAND.hindiTagline}
          </p>
        </div>

        <div className="mt-4 w-36 h-1 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#3B82F6] via-[#6366F1] to-[#8B5CF6] animate-pulse" />
        </div>
      </div>
    </div>
  );
};
