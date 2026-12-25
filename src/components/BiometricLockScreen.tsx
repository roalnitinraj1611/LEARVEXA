import React, { useEffect, useState } from 'react';
import { Fingerprint, Lock, ShieldCheck } from 'lucide-react';
import { verifyBiometricIdentity } from '../core/nativeAndroid';

interface BiometricLockScreenProps {
  onUnlocked: () => void;
}

export const BiometricLockScreen: React.FC<BiometricLockScreenProps> = ({
  onUnlocked,
}) => {
  const [statusMessage, setStatusMessage] = useState(
    'Verify your Fingerprint or Face to open LEARVEXA.'
  );
  const [checking, setChecking] = useState(false);

  const attemptUnlock = async () => {
    setChecking(true);
    setStatusMessage('Waiting for biometric verification…');
    const ok = await verifyBiometricIdentity('Unlock LEARVEXA study workspace');
    setChecking(false);
    if (ok) {
      onUnlocked();
    } else {
      setStatusMessage('Verification cancelled or failed. Tap below to try again.');
    }
  };

  useEffect(() => {
    void attemptUnlock();
  }, []);

  return (
    <div
      className="fixed inset-0 h-[100dvh] z-[120] bg-[#050607] text-[#F5F7F7] flex flex-col items-center justify-center px-6 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-center"
      role="dialog"
      aria-modal="true"
      aria-label="LEARVEXA Biometric Lock"
    >
      <div className="w-full max-w-sm rounded-3xl bg-[#121719] border border-white/[0.1] p-7 shadow-2xl space-y-6">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#00D68F]/15 border border-[#00D68F]/35 flex items-center justify-center">
          <Lock className="w-7 h-7 text-[#00D68F]" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-tight text-[#F5F7F7]">
            LEARVEXA Locked
          </h1>
          <p className="text-xs text-[#929B9B] leading-relaxed">
            {statusMessage}
          </p>
        </div>

        <button
          type="button"
          disabled={checking}
          onClick={() => void attemptUnlock()}
          className="w-full min-h-[48px] rounded-2xl bg-[#00D68F] hover:bg-[#00C07F] disabled:opacity-60 text-[#050607] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Fingerprint className="w-5 h-5" />
          {checking ? 'Checking…' : 'Unlock with Fingerprint / Face'}
        </button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#929B9B]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#00D68F]" />
          <span>Protected by Android Biometrics</span>
        </div>
      </div>
    </div>
  );
};
