import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, RefreshCw, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../core/usePWAInstall';
import { isNativeCapacitor } from '../core/nativeNotifications';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'sidebar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isNativeCapacitor()) {
    if (variant === 'card') {
      return (
        <div className="rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/35 px-4 py-3 text-xs text-[#00D68F] flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          LEARVEXA is running natively as an Android app with offline support.
        </div>
      );
    }
    return null;
  }

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/35 px-4 py-3 text-xs text-[#00D68F] flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          LEARVEXA is installed and running in standalone offline app mode.
        </div>
      );
    }
    return null;
  }

  const guideModalContent = showGuideModal ? (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setShowGuideModal(false);
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="mobile-sheet-enter w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#121719] border-t sm:border border-white/[0.12] px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 shadow-xl">
        <div className="sm:hidden w-10 h-1.5 bg-white/20 rounded-full mx-auto" />
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#F5F7F7] flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#00D68F]" />
            Install LEARVEXA App
          </h3>
          <button
            type="button"
            onClick={() => setShowGuideModal(false)}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#929B9B] hover:text-[#F5F7F7]"
            aria-label="Close install instructions"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <div className="space-y-2 text-xs sm:text-sm text-[#929B9B] leading-relaxed">
            <p className="text-[#F5F7F7] font-medium">On iPhone / iPad (Safari):</p>
            <p className="flex items-center gap-1.5">
              1. Tap the <Share className="w-3.5 h-3.5 text-[#438BFF] inline" />{' '}
              <strong className="text-[#F5F7F7]">Share</strong> icon in Safari.
            </p>
            <p>
              2. Scroll down and tap{' '}
              <strong className="text-[#F5F7F7]">Add to Home Screen</strong>.
            </p>
            <p>3. Tap Add to launch LEARVEXA full-screen offline.</p>
          </div>
        ) : (
          <div className="space-y-2 text-xs sm:text-sm text-[#929B9B] leading-relaxed">
            <p className="text-[#F5F7F7] font-medium">
              On Android Chrome / Desktop Edge or Chrome:
            </p>
            <p>
              1. Open your browser menu (⋮) or address bar Install icon.
            </p>
            <p>
              2. Tap <strong className="text-[#F5F7F7]">Install App</strong> or{' '}
              <strong className="text-[#F5F7F7]">Add to Home Screen</strong>.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowGuideModal(false)}
          className="w-full min-h-[42px] rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
        >
          Got It
        </button>
      </div>
    </div>
  ) : null;

  const guideModal =
    guideModalContent && typeof document !== 'undefined'
      ? createPortal(guideModalContent, document.body)
      : null;

  // Direct Chromium/Android install prompt available
  if (isInstallable) {
    if (variant === 'compact') {
      return (
        <button
          type="button"
          onClick={install}
          className="min-h-[44px] px-3 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/40 text-xs font-semibold text-[#00D68F] inline-flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Install
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={install}
        className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/40 text-xs font-semibold text-[#00D68F] hover:bg-[#00D68F]/25 inline-flex items-center justify-center gap-2 transition-colors"
      >
        <Download className="w-4 h-4 shrink-0" />
        Install LEARVEXA App
      </button>
    );
  }

  // Fallback for iOS Safari or Settings card guidance
  if (isIOS || variant === 'card') {
    if (variant === 'compact') {
      return (
        <>
          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            className="min-h-[44px] px-3 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/40 text-xs font-semibold text-[#438BFF] inline-flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Install
          </button>
          {guideModal}
        </>
      );
    }

    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7] hover:border-[#00D68F]/50 inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Smartphone className="w-4 h-4 text-[#00D68F] shrink-0" />
          {isIOS ? 'Install on iPhone / iPad' : 'How to Install App (PWA)'}
        </button>
        {guideModal}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-40 flex items-center gap-2 rounded-xl bg-[#121719] border border-amber-500/40 px-3.5 py-2 text-xs font-medium text-amber-400 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Local data active</span>
    </div>
  );
};

export const PWAUpdateBanner: React.FC = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    const handler = () => setUpdateAvailable(true);
    window.addEventListener('vyroniq:sw-need-refresh', handler);
    return () => window.removeEventListener('vyroniq:sw-need-refresh', handler);
  }, []);

  if (isNativeCapacitor() || !updateAvailable) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 right-4 z-40 flex items-center gap-3 rounded-xl bg-[#121719] border border-[#00D68F]/45 px-3.5 py-2.5 text-xs shadow-xl">
      <RefreshCw className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
      <span className="text-[#F5F7F7] font-medium">New update available</span>
      <button
        type="button"
        onClick={() => {
          if (typeof window.__vyroniqUpdateSW === 'function') {
            void window.__vyroniqUpdateSW(true);
          } else {
            window.location.reload();
          }
        }}
        className="min-h-[28px] px-2.5 rounded-lg bg-[#00D68F] text-[#050607] text-[11px] font-semibold"
      >
        Update Now
      </button>
      <button
        type="button"
        onClick={() => setUpdateAvailable(false)}
        className="text-[#929B9B] hover:text-[#F5F7F7]"
        aria-label="Dismiss update banner"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
