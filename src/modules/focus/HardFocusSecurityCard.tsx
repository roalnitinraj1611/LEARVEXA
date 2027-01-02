import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Calculator,
  Download,
  KeyRound,
  Keyboard,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppDatabaseState } from '../../core/types';
import {
  FocusExitChallengeMode,
  hashFocusPin,
  isValidFocusPinFormat,
  verifyFocusPin,
} from '../../core/focusHardSecurity';
import {
  generateSecureQrToken,
  maskQrTokenForDisplay,
} from '../../core/alarmUtils';
import {
  getNativeAppBlockerStatus,
  openNativeAccessibilitySettings,
  saveOrShareBlob,
} from '../../core/nativeAndroid';
import { isNativeCapacitor } from '../../core/nativeNotifications';
import { ProBadge } from '../../components/ProBadge';

interface HardFocusSecurityCardProps {
  preferences: AppDatabaseState['preferences'];
  onUpdatePreferences: (prefs: AppDatabaseState['preferences']) => void;
  onStatusMessage?: (msg: string) => void;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mime = parts[0]?.match(/:(.*?);/)?.[1] || 'image/png';
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export const HardFocusSecurityCard: React.FC<HardFocusSecurityCardProps> = ({
  preferences,
  onUpdatePreferences,
  onStatusMessage,
}) => {
  const isNative = isNativeCapacitor();
  const pinActive = Boolean(preferences.focusHardPinEnabled && preferences.focusHardPinHash);
  const exitMode: FocusExitChallengeMode = preferences.focusExitChallengeMode ?? 'phrase';
  const guardOn = Boolean(preferences.focusAntiBypassGuard);

  // PIN form state
  const [showPinForm, setShowPinForm] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [removeConfirm, setRemoveConfirm] = useState(false);

  // QR preview state
  const [qrPreviewUrl, setQrPreviewUrl] = useState('');
  const [qrStatus, setQrStatus] = useState('');

  // Android Accessibility readiness check for Anti-Bypass Guard
  const [accessibilityReady, setAccessibilityReady] = useState<boolean | null>(null);

  useEffect(() => {
    const token = preferences.focusExitQrPayload?.trim();
    if (!token) {
      setQrPreviewUrl('');
      return;
    }
    QRCode.toDataURL(token, {
      width: 220,
      margin: 2,
      color: { dark: '#050607', light: '#F5F7F7' },
    })
      .then(setQrPreviewUrl)
      .catch(() => setQrPreviewUrl(''));
  }, [preferences.focusExitQrPayload]);

  useEffect(() => {
    if (!isNative || !guardOn) return;
    let mounted = true;
    const refresh = () => {
      void getNativeAppBlockerStatus().then((st) => {
        if (mounted) setAccessibilityReady(st.accessibilityEnabled);
      });
    };
    refresh();
    const onVis = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isNative, guardOn]);

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    if (pinActive && !verifyFocusPin(currentPin, preferences.focusHardPinHash)) {
      setPinError('Current PIN is incorrect.');
      return;
    }
    if (!isValidFocusPinFormat(newPin)) {
      setPinError('PIN must be 4 to 6 digits (numbers only).');
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      setPinError('PIN and Confirm PIN do not match.');
      return;
    }
    onUpdatePreferences({
      ...preferences,
      focusHardPinEnabled: true,
      focusHardPinHash: hashFocusPin(newPin),
    });
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setShowPinForm(false);
    onStatusMessage?.('Hard Mode PIN saved locally.');
  };

  const handleRemovePin = () => {
    if (pinActive && !currentPin.trim()) {
      setPinError('Enter your current PIN first to remove it.');
      return;
    }
    if (pinActive && !verifyFocusPin(currentPin, preferences.focusHardPinHash)) {
      setPinError('Current PIN is incorrect.');
      return;
    }
    onUpdatePreferences({
      ...preferences,
      focusHardPinEnabled: false,
      focusHardPinHash: '',
    });
    setCurrentPin('');
    setPinError('');
    setRemoveConfirm(false);
    setShowPinForm(false);
    onStatusMessage?.('Hard Mode PIN removed.');
  };

  const handleGenerateQr = () => {
    const token = generateSecureQrToken();
    onUpdatePreferences({
      ...preferences,
      focusExitChallengeMode: 'qr',
      focusExitQrPayload: token,
    });
    setQrStatus('New Focus Exit QR generated & linked. Download/print it and keep it away from your desk.');
    onStatusMessage?.('Focus Exit QR linked.');
  };

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(data.data, data.width, data.height, {
          inversionAttempts: 'attemptBoth',
        });
        const decoded = code?.data?.trim();
        if (!decoded) {
          setQrStatus('No readable QR code found in this image. Try a clearer photo.');
          return;
        }
        onUpdatePreferences({
          ...preferences,
          focusExitChallengeMode: 'qr',
          focusExitQrPayload: decoded,
        });
        setQrStatus('Custom QR scanned and linked for Focus Lock exit.');
        onStatusMessage?.('Focus Exit QR linked.');
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setQrStatus('Could not read the selected image.');
    };
    img.src = url;
  };

  const handleDownloadQr = async () => {
    if (!qrPreviewUrl) return;
    try {
      const res = await saveOrShareBlob(
        dataUrlToBlob(qrPreviewUrl),
        'learvexa-focus-exit-qr.png',
        {
          title: 'LEARVEXA Focus Exit QR',
          text: 'Print this QR and keep it away from your study desk to unlock Strict Focus Lock.',
          share: true,
        }
      );
      setQrStatus(res.nativePath ? `QR saved to ${res.nativePath}.` : 'Focus Exit QR PNG downloaded.');
    } catch {
      setQrStatus('Could not save QR PNG on this device.');
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Custom Hard Mode PIN */}
      <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5 flex-wrap">
              <KeyRound className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
              <span>Custom Hard Mode PIN</span>
              <ProBadge />
            </div>
            <p className="text-[11px] text-[#929B9B] mt-0.5">
              {pinActive
                ? 'Active — 4–6 digit PIN required to abort Strict or Kiosk Focus sessions.'
                : 'Require your own 4–6 digit PIN before aborting a Strict or Kiosk session.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowPinForm((v) => !v);
                setRemoveConfirm(false);
                setPinError('');
              }}
              className="min-h-[40px] sm:min-h-[36px] px-3 rounded-lg bg-[#121719] border border-white/[0.12] text-xs font-semibold text-[#F5F7F7] hover:border-[#00D68F]/50"
            >
              {pinActive ? 'Change PIN' : 'Set PIN'}
            </button>
            {pinActive && (
              <button
                type="button"
                onClick={() => {
                  setRemoveConfirm((v) => !v);
                  setShowPinForm(false);
                  setPinError('');
                }}
                className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] px-2.5 rounded-lg bg-[#121719] border border-red-500/30 text-xs text-red-400 inline-flex items-center justify-center"
                aria-label="Remove Hard Mode PIN"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {(showPinForm || removeConfirm) && (
          <form
            onSubmit={
              removeConfirm
                ? (e) => {
                    e.preventDefault();
                    handleRemovePin();
                  }
                : handleSavePin
            }
            className="pt-3 border-t border-white/[0.06] space-y-2.5"
          >
            {pinActive && (
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Current PIN"
                className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.1] px-3 text-xs font-mono text-[#F5F7F7]"
              />
            )}
            {!removeConfirm && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="New PIN (4–6 digits)"
                  className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.1] px-3 text-xs font-mono text-[#F5F7F7]"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Confirm PIN"
                  className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.1] px-3 text-xs font-mono text-[#F5F7F7]"
                />
              </div>
            )}
            {pinError && <p className="text-xs text-red-400">{pinError}</p>}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowPinForm(false);
                  setRemoveConfirm(false);
                  setCurrentPin('');
                  setNewPin('');
                  setConfirmPin('');
                  setPinError('');
                }}
                className="min-h-[40px] sm:min-h-[36px] px-3 rounded-lg bg-[#121719] border border-white/[0.1] text-xs text-[#929B9B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`min-h-[40px] sm:min-h-[36px] px-3.5 rounded-lg text-xs font-semibold ${
                  removeConfirm
                    ? 'bg-red-500 text-white'
                    : 'bg-[#00D68F] text-[#050607]'
                }`}
              >
                {removeConfirm ? 'Remove PIN' : 'Save PIN'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2. Exit Challenge Mode (No-Paste Phrase / Math / QR) */}
      <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-3">
        <div>
          <div className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5 flex-wrap">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Strict Exit Challenge</span>
            <ProBadge />
          </div>
          <p className="text-[11px] text-[#929B9B] mt-0.5">
            Choose what must be completed (after cooldown) to permanently abort Strict or Kiosk Lock.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              { id: 'phrase', label: 'No-Paste Phrase', desc: 'Random study line', icon: Keyboard },
              { id: 'math', label: 'Math (3 Problems)', desc: 'Solve to unlock', icon: Calculator },
              { id: 'qr', label: 'QR Code Scan', desc: 'Scan linked QR', icon: QrCode },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = exitMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onUpdatePreferences({
                    ...preferences,
                    focusExitChallengeMode: opt.id,
                  });
                }}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  active
                    ? 'bg-[#00D68F]/12 border-[#00D68F]/55 text-[#F5F7F7]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:border-white/[0.16]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#00D68F]' : 'text-[#929B9B]'}`} />
                  <span>{opt.label}</span>
                </div>
                <p className="text-[11px] text-[#929B9B] mt-0.5">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        {exitMode === 'qr' && (
          <div className="rounded-xl bg-[#121719] border border-white/[0.08] p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              {qrPreviewUrl ? (
                <img
                  src={qrPreviewUrl}
                  alt="Focus Exit QR"
                  className="w-24 h-24 rounded-lg shrink-0 bg-[#F5F7F7] self-center sm:self-auto"
                />
              ) : (
                <div className="w-24 h-24 rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center shrink-0 self-center sm:self-auto">
                  <QrCode className="w-8 h-8 text-[#929B9B]" />
                </div>
              )}
              <div className="flex-1 min-w-0 space-y-2 text-xs">
                <div className="text-[#F5F7F7] font-medium break-words">
                  {preferences.focusExitQrPayload
                    ? `Linked: ${maskQrTokenForDisplay(preferences.focusExitQrPayload)}`
                    : 'No QR linked yet (falls back to No-Paste Phrase until linked)'}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateQr}
                    className="min-h-[40px] sm:min-h-[36px] px-3 rounded-lg bg-[#00D68F] text-[#050607] font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {preferences.focusExitQrPayload ? 'Regenerate QR' : 'Generate QR'}
                  </button>
                  {qrPreviewUrl && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadQr()}
                      className="min-h-[40px] sm:min-h-[36px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.12] text-[#F5F7F7] inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Save PNG
                    </button>
                  )}
                  <label className="min-h-[40px] sm:min-h-[36px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.12] text-[#F5F7F7] inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#438BFF]" />
                    Link Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
            {qrStatus && <p className="text-[11px] text-[#00D68F]">{qrStatus}</p>}
          </div>
        )}
      </div>

      {/* 3. Android Anti-Bypass Guard */}
      <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-2.5">
        <label className="flex items-start justify-between gap-3 cursor-pointer">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5 flex-wrap">
              <ShieldCheck className="w-3.5 h-3.5 text-[#438BFF] shrink-0" />
              <span>Anti-Bypass Guard (Android)</span>
              <ProBadge />
            </div>
            <p className="text-[11px] text-[#929B9B] mt-0.5 leading-relaxed">
              Temporarily blocks Settings, Play Store, and Package Installer while a Focus session is actively running. Automatically lifted when the session ends or pauses (Play Store–safe).
            </p>
          </div>
          <input
            type="checkbox"
            checked={guardOn}
            onChange={(e) =>
              onUpdatePreferences({
                ...preferences,
                focusAntiBypassGuard: e.target.checked,
              })
            }
            className="mt-0.5 w-5 h-5 accent-[#00D68F] shrink-0"
          />
        </label>

        {isNative && guardOn && accessibilityReady === false && (
          <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-amber-300">
              Enable LEARVEXA Accessibility Service so Anti-Bypass Guard can intercept Settings &amp; Play Store.
            </span>
            <button
              type="button"
              onClick={() => void openNativeAccessibilitySettings()}
              className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 font-semibold shrink-0"
            >
              Enable Accessibility
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
