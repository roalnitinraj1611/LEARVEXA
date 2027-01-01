import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  BatteryCharging,
  BellOff,
  CheckCircle2,
  Lock,
  PhoneCall,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';

export type FocusGuideVariant =
  | 'strict_pin'
  | 'kiosk_pin'
  | 'flexible_info'
  | 'dnd_strict'
  | 'dnd_kiosk'
  | 'blocker_accessibility'
  | 'blocker_battery';

const STORAGE_KEY_PREFIX = 'learvexa_focus_guide_seen_v1_';

export function hasSeenFocusGuide(variant: FocusGuideVariant): boolean {
  try {
    return localStorage.getItem(`${STORAGE_KEY_PREFIX}${variant}`) === '1';
  } catch {
    return false;
  }
}

export function markFocusGuideSeen(variant: FocusGuideVariant): void {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${variant}`, '1');
  } catch {
    // Ignore storage errors
  }
}

interface GuideCopy {
  icon: React.FC<{ className?: string }>;
  title: string;
  subtitle: string;
  points: Array<{ label: string; detail: string }>;
  reassurance: string;
  primaryLabel: string;
  secondaryLabel: string;
}

const GUIDE_CONTENT: Record<FocusGuideVariant, GuideCopy> = {
  strict_pin: {
    icon: Lock,
    title: 'Strict Lock — Quick Guide',
    subtitle: 'What happens next on your phone or tablet',
    points: [
      {
        label: 'Android popup: "Pin this app?"',
        detail: 'Tap Pin / Got it so Home & Recents stay locked while you study. Tap No thanks to study with timer only.',
      },
      {
        label: 'Auto-unlocks at 00:00',
        detail: 'Your screen unpins and DND restores automatically when your session ends (or after Emergency Override).',
      },
      {
        label: 'Manual unpin anytime',
        detail: '3-button bar: hold Back + Recents. Gestures: swipe up and hold.',
      },
    ],
    reassurance: 'Shown once — your choice is never forced.',
    primaryLabel: 'Got it, Start Lock',
    secondaryLabel: 'Cancel',
  },
  kiosk_pin: {
    icon: PhoneCall,
    title: 'Kiosk Lock — Quick Guide',
    subtitle: 'Calls & messages stay open while you study',
    points: [
      {
        label: 'Calls & messages keep coming',
        detail: 'Important phone calls and texts are allowed; noisy distracting apps stay muted.',
      },
      {
        label: 'Android popup: "Pin this app?"',
        detail: 'Tap Pin / Got it to lock the screen, or No thanks to keep studying with the timer only.',
      },
      {
        label: 'Manual unpin anytime',
        detail: '3-button bar: hold Back + Recents. Gestures: swipe up and hold.',
      },
    ],
    reassurance: 'Unlocks and restores your sound automatically at 00:00.',
    primaryLabel: 'Got it, Start Lock',
    secondaryLabel: 'Cancel',
  },
  flexible_info: {
    icon: Smartphone,
    title: 'Flexible Mode — Quick Guide',
    subtitle: 'No screen pinning required',
    points: [
      {
        label: 'Works instantly',
        detail: 'Start studying right away with zero mandatory permissions. Pause or minimize anytime.',
      },
      {
        label: 'Optional App Blocker',
        detail: 'Only if you turn it on and select apps, Learvexa asks for Accessibility so selected distractions return you to study.',
      },
      {
        label: 'Complete privacy',
        detail: 'Screen text, chats, and passwords are never read or uploaded.',
      },
    ],
    reassurance: 'App blocking runs only while your Flexible timer is active.',
    primaryLabel: 'Got it',
    secondaryLabel: 'Close',
  },
  dnd_strict: {
    icon: BellOff,
    title: 'Allow Full Silence (DND)',
    subtitle: 'Optional — silences calls & notifications during Strict Lock',
    points: [
      {
        label: 'What to do next',
        detail: 'In Android Settings, find LEARVEXA and switch Do Not Disturb access ON.',
      },
      {
        label: 'Alarms still ring',
        detail: 'Your Learvexa alarms and Focus completion ring will still play on time.',
      },
      {
        label: 'Automatic restore',
        detail: 'Your previous sound/DND setting returns automatically as soon as Focus ends.',
      },
    ],
    reassurance: 'Skip if you prefer receiving calls — Strict Lock still works.',
    primaryLabel: 'Open DND Settings',
    secondaryLabel: 'Not Now',
  },
  dnd_kiosk: {
    icon: PhoneCall,
    title: 'Allow Priority DND',
    subtitle: 'Keeps calls & messages active while muting other apps',
    points: [
      {
        label: 'What to do next',
        detail: 'In Android Settings, find LEARVEXA and switch Do Not Disturb access ON.',
      },
      {
        label: 'Calls & texts stay allowed',
        detail: 'Only non-essential app notifications are quieted during Kiosk Lock.',
      },
      {
        label: 'Automatic restore',
        detail: 'Everything goes back to normal automatically when your timer finishes.',
      },
    ],
    reassurance: 'Completely optional — you can turn this off anytime.',
    primaryLabel: 'Open DND Settings',
    secondaryLabel: 'Not Now',
  },
  blocker_accessibility: {
    icon: ShieldCheck,
    title: 'AccessibilityService Disclosure',
    subtitle: 'Optional: LEARVEXA uses the Android AccessibilityService API only when you enable the Study App Blocker.',
    points: [
      {
        label: 'What is checked',
        detail: 'Only detects when one of your selected distracting apps opens during an active Focus Lock session so you can be returned to study.',
      },
      {
        label: 'Zero data collection',
        detail: 'No screen text, passwords, messages, or personal data are ever read, stored, or sent off your device.',
      },
      {
        label: 'How to enable',
        detail: 'Tap Agree & Open Settings below, open Installed/Downloaded apps, and turn on LEARVEXA Study App Blocker. You can turn it off anytime.',
      },
    ],
    reassurance: '100% optional — blocks only apps you choose while your timer is running.',
    primaryLabel: 'Agree & Open Settings',
    secondaryLabel: 'Not Now',
  },
  blocker_battery: {
    icon: BatteryCharging,
    title: 'Keep Blocker Active in Background',
    subtitle: 'Prevents Android from pausing blocking during 1–2h sessions',
    points: [
      {
        label: 'What to choose',
        detail: 'Allow Unrestricted / No restrictions when Android asks.',
      },
      {
        label: 'Battery safe',
        detail: 'The blocker sleeps completely whenever your Focus timer is off.',
      },
    ],
    reassurance: 'Optional — recommended on phones/tablets with aggressive battery saving.',
    primaryLabel: 'Allow Unrestricted',
    secondaryLabel: 'Not Now',
  },
};

interface FocusPermissionGuideSheetProps {
  variant: FocusGuideVariant | null;
  onConfirm: (variant: FocusGuideVariant) => void;
  onDismiss: () => void;
}

export const FocusPermissionGuideSheet: React.FC<FocusPermissionGuideSheetProps> = ({
  variant,
  onConfirm,
  onDismiss,
}) => {
  useEffect(() => {
    if (!variant) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    const onBack = (e: Event) => {
      e.preventDefault();
      onDismiss();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('learvexa:back-intercept', onBack);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('learvexa:back-intercept', onBack);
    };
  }, [variant, onDismiss]);

  if (!variant || typeof document === 'undefined') return null;

  const copy = GUIDE_CONTENT[variant];
  const Icon = copy.icon;
  const isInfoOnly = variant === 'flexible_info';

  return createPortal(
    <div
      className="fixed inset-0 z-[130] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onDismiss}
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mobile-sheet-enter w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#121719] border border-white/[0.12] p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-4 shadow-2xl"
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0D1012] border border-[#00D68F]/35 flex items-center justify-center text-[#00D68F] shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#F5F7F7] leading-snug">
                {copy.title}
              </h3>
              <p className="text-xs text-[#929B9B] mt-0.5 leading-snug">
                {copy.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close guide"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#0D1012] border border-white/[0.07] divide-y divide-white/[0.06]">
          {copy.points.map((pt) => (
            <div key={pt.label} className="px-3.5 py-3 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#00D68F] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F5F7F7]">{pt.label}</p>
                <p className="text-[11px] text-[#929B9B] leading-relaxed mt-0.5">
                  {pt.detail}
                </p>
              </div>
            </div>
          ))}
        </div>

        <p className="text-[11px] text-[#929B9B] text-center leading-snug">
          {copy.reassurance}
        </p>

        <div className="flex items-center gap-2.5 pt-0.5">
          {!isInfoOnly && (
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] transition-colors shrink-0"
            >
              {copy.secondaryLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => onConfirm(variant)}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs sm:text-sm font-semibold hover:bg-[#00C07F] transition-colors"
          >
            {copy.primaryLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
