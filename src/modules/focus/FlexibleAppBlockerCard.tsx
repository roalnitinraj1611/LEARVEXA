import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BatteryCharging,
  Check,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { isNativeCapacitor } from '../../core/nativeNotifications';
import {
  getNativeAppBlockerStatus,
  getNativeInstalledApps,
  NativeAppBlockerStatus,
  NativeInstalledApp,
  openNativeAccessibilitySettings,
  requestNativeBlockerBatteryExemption,
  resetNativeAppBlockerStats,
} from '../../core/nativeAndroid';
import {
  FocusGuideVariant,
  FocusPermissionGuideSheet,
} from './FocusPermissionGuideSheet';
import { ProBadge } from '../../components/ProBadge';

interface FlexibleAppBlockerCardProps {
  enabled: boolean;
  blockedPackages: string[];
  blockedLabels: Record<string, string>;
  isSessionActive: boolean;
  onChange: (patch: {
    focusAppBlockerEnabled?: boolean;
    focusBlockedAppPackages?: string[];
    focusBlockedAppLabels?: Record<string, string>;
  }) => void;
}

type PickerFilter = 'all' | 'selected' | 'recommended';

function fallbackLabelFromPackage(pkg: string): string {
  const parts = pkg.split('.').filter(Boolean);
  const tail = parts[parts.length - 1] || pkg;
  return tail
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const DEFAULT_STATUS: NativeAppBlockerStatus = {
  supported: false,
  accessibilityEnabled: false,
  batteryUnrestricted: true,
  active: false,
  blockedCount: 0,
  attemptCount: 0,
  lastBlockedApp: '',
};

export const FlexibleAppBlockerCard: React.FC<FlexibleAppBlockerCardProps> = ({
  enabled,
  blockedPackages,
  blockedLabels,
  isSessionActive,
  onChange,
}) => {
  const isNative = isNativeCapacitor();
  const [status, setStatus] = useState<NativeAppBlockerStatus>(DEFAULT_STATUS);
  const [statusLoaded, setStatusLoaded] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [apps, setApps] = useState<NativeInstalledApp[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [appsLoadedOnce, setAppsLoadedOnce] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<PickerFilter>('all');
  const [draftPackages, setDraftPackages] = useState<Set<string>>(() => new Set(blockedPackages));
  const [failedIcons, setFailedIcons] = useState<Set<string>>(() => new Set());
  const [guideVariant, setGuideVariant] = useState<FocusGuideVariant | null>(null);

  const refreshStatus = useCallback(async () => {
    if (!isNative) {
      setStatusLoaded(true);
      return;
    }
    const next = await getNativeAppBlockerStatus();
    setStatus(next);
    setStatusLoaded(true);
  }, [isNative]);

  useEffect(() => {
    void refreshStatus();
    if (!isNative) return;
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void refreshStatus();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [isNative, refreshStatus]);

  const loadInstalledApps = useCallback(async () => {
    if (!isNative) return;
    setLoadingApps(true);
    try {
      const list = await getNativeInstalledApps();
      setApps(list);
      setAppsLoadedOnce(true);
      setFailedIcons(new Set());
    } finally {
      setLoadingApps(false);
    }
  }, [isNative]);

  const openPicker = useCallback(() => {
    setDraftPackages(new Set(blockedPackages));
    setSearchQuery('');
    setFilter('all');
    setPickerOpen(true);
    if (!appsLoadedOnce || apps.length === 0) {
      void loadInstalledApps();
    }
  }, [apps.length, appsLoadedOnce, blockedPackages, loadInstalledApps]);

  const toggleDraftPackage = useCallback((pkg: string) => {
    setDraftPackages((prev) => {
      const next = new Set(prev);
      if (next.has(pkg)) next.delete(pkg);
      else next.add(pkg);
      return next;
    });
  }, []);

  const handleSelectRecommended = useCallback(() => {
    setDraftPackages((prev) => {
      const next = new Set(prev);
      for (const app of apps) {
        if (app.recommended) next.add(app.packageName);
      }
      return next;
    });
  }, [apps]);

  const handleClearDraft = useCallback(() => {
    setDraftPackages(new Set());
  }, []);

  const installedPackageSet = useMemo(
    () => new Set(apps.map((app) => app.packageName)),
    [apps]
  );

  const staleDraftCount = useMemo(() => {
    if (!appsLoadedOnce || apps.length === 0) return 0;
    let count = 0;
    for (const pkg of draftPackages) {
      if (!installedPackageSet.has(pkg)) count += 1;
    }
    return count;
  }, [apps.length, appsLoadedOnce, draftPackages, installedPackageSet]);

  const effectiveSelectedCount = Math.max(0, draftPackages.size - staleDraftCount);

  const handleSaveDraft = useCallback(() => {
    const labelLookup = new Map<string, string>();
    for (const app of apps) {
      labelLookup.set(app.packageName, app.appName);
    }
    const nextPackages = Array.from(draftPackages).filter(
      (pkg) => !appsLoadedOnce || apps.length === 0 || installedPackageSet.has(pkg)
    );
    const nextLabels: Record<string, string> = {};
    for (const pkg of nextPackages) {
      nextLabels[pkg] = labelLookup.get(pkg) || blockedLabels[pkg] || fallbackLabelFromPackage(pkg);
    }
    onChange({
      focusBlockedAppPackages: nextPackages,
      focusBlockedAppLabels: nextLabels,
      ...(nextPackages.length > 0 && !enabled ? { focusAppBlockerEnabled: true } : {}),
    });
    setPickerOpen(false);
  }, [apps, appsLoadedOnce, blockedLabels, draftPackages, enabled, installedPackageSet, onChange]);

  const handleResetStats = useCallback(async () => {
    await resetNativeAppBlockerStats();
    await refreshStatus();
  }, [refreshStatus]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      if (filter === 'selected' && !draftPackages.has(app.packageName)) return false;
      if (filter === 'recommended' && !app.recommended) return false;
      if (!q) return true;
      return (
        app.appName.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q)
      );
    });
  }, [apps, draftPackages, filter, searchQuery]);

  const recommendedCount = useMemo(
    () => apps.reduce((acc, a) => acc + (a.recommended ? 1 : 0), 0),
    [apps]
  );

  const previewChips = useMemo(() => {
    return blockedPackages.slice(0, 4).map((pkg) => ({
      pkg,
      label: blockedLabels[pkg] || fallbackLabelFromPackage(pkg),
    }));
  }, [blockedLabels, blockedPackages]);

  const extraCount = Math.max(0, blockedPackages.length - previewChips.length);
  const nativeSupported = isNative && status.supported;
  const isReady = nativeSupported && status.accessibilityEnabled && status.batteryUnrestricted;

  return (
    <>
      <div className="rounded-xl border border-white/[0.08] bg-[#0D1012] p-3.5 space-y-3">
        {/* Header + Master Toggle */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                enabled && blockedPackages.length > 0
                  ? 'bg-[#00D68F]/15 border-[#00D68F]/40 text-[#00D68F]'
                  : 'bg-[#14191C] border-white/[0.08] text-[#929B9B]'
              }`}
            >
              {enabled && isReady && blockedPackages.length > 0 ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <Shield className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-xs sm:text-sm font-semibold text-[#F5F7F7]">
                  App Blocker
                </h4>
                <ProBadge />
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/[0.06] text-[#929B9B]">
                  Flexible Mode
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#929B9B] leading-snug">
                Block selected distractions (YouTube, Instagram, Facebook, etc.) only while your timer is running.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Enable App Blocker"
            onClick={() => onChange({ focusAppBlockerEnabled: !enabled })}
            className={`relative shrink-0 w-11 h-6 rounded-full transition-colors border ${
              enabled
                ? 'bg-[#00D68F] border-[#00D68F]'
                : 'bg-[#181E21] border-white/[0.12]'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-[18px] h-[18px] rounded-full shadow transition-transform ${
                enabled ? 'translate-x-5 bg-[#050607]' : 'translate-x-0 bg-[#929B9B]'
              }`}
            />
          </button>
        </div>

        {/* Active / Body */}
        {enabled && (
          <div className="space-y-2.5 pt-1 border-t border-white/[0.06]">
            {nativeSupported ? (
              <>
                {/* Permission & Battery Readiness */}
                {!status.accessibilityEnabled && (
                  <div className="flex items-center justify-between gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <p className="text-[11px] leading-snug text-[#F5F7F7]">
                        Turn on <span className="font-semibold">LEARVEXA Study App Blocker</span> in Android Accessibility settings. No screen text is read.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGuideVariant('blocker_accessibility')}
                      className="shrink-0 min-h-[32px] px-2.5 rounded-lg bg-amber-400 text-[#050607] text-[11px] font-semibold hover:bg-amber-300 transition-colors"
                    >
                      Enable
                    </button>
                  </div>
                )}

                {status.accessibilityEnabled && !status.batteryUnrestricted && (
                  <div className="flex items-center justify-between gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <BatteryCharging className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <p className="text-[11px] leading-snug text-[#F5F7F7]">
                        Set battery to <span className="font-semibold">Unrestricted</span> so Android does not pause blocking in the background.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGuideVariant('blocker_battery')}
                      className="shrink-0 min-h-[32px] px-2.5 rounded-lg bg-amber-400 text-[#050607] text-[11px] font-semibold hover:bg-amber-300 transition-colors"
                    >
                      Fix
                    </button>
                  </div>
                )}

                {isReady && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#00D68F] bg-[#00D68F]/10 border border-[#00D68F]/25 rounded-lg px-2.5 py-1.5">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      {isSessionActive && blockedPackages.length > 0
                        ? `Actively blocking ${blockedPackages.length} app${blockedPackages.length === 1 ? '' : 's'}`
                        : 'Ready · Accessibility active & battery unrestricted'}
                    </span>
                  </div>
                )}

                {/* Blocked Attempts Stat */}
                {status.attemptCount > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#121719] border border-white/[0.06] px-2.5 py-1.5">
                    <p className="text-[11px] text-[#929B9B] truncate">
                      Blocked <span className="text-[#F5F7F7] font-semibold">{status.attemptCount}</span> distraction{status.attemptCount === 1 ? '' : 's'}
                      {status.lastBlockedApp ? ` · last: ${status.lastBlockedApp}` : ''}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleResetStats()}
                      className="shrink-0 inline-flex items-center gap-1 text-[10px] font-medium text-[#929B9B] hover:text-[#F5F7F7] transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  </div>
                )}

                {/* Selected Apps Preview */}
                {previewChips.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {previewChips.map((chip) => (
                      <span
                        key={chip.pkg}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#F5F7F7] bg-[#14191C] border border-white/[0.08] rounded-md px-2 py-1"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#00D68F]" />
                        {chip.label}
                      </span>
                    ))}
                    {extraCount > 0 && (
                      <span className="inline-flex items-center text-[11px] font-medium text-[#929B9B] bg-[#14191C] border border-white/[0.06] rounded-md px-2 py-1">
                        +{extraCount} more
                      </span>
                    )}
                  </div>
                )}

                {/* Choose Apps Action */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openPicker}
                    className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#14191C] border border-white/[0.1] hover:border-[#00D68F]/60 text-xs font-semibold text-[#F5F7F7] transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-[#00D68F]" />
                    {blockedPackages.length > 0
                      ? `Choose Apps (${blockedPackages.length})`
                      : 'Choose Apps to Block'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void refreshStatus()}
                    title="Refresh status"
                    aria-label="Refresh blocker status"
                    className="min-h-[38px] w-[38px] rounded-lg bg-[#14191C] border border-white/[0.08] hover:border-white/[0.2] text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center justify-center transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            ) : statusLoaded ? (
              <div className="flex items-start gap-2.5 rounded-lg border border-white/[0.08] bg-[#121719] px-3 py-2.5">
                <Smartphone className="w-4 h-4 text-[#00D68F] shrink-0 mt-0.5" />
                <div className="text-[11px] text-[#929B9B] leading-snug">
                  <p className="text-[#F5F7F7] font-medium">Available in the Android App</p>
                  <p className="mt-0.5">
                    Install LEARVEXA on your Android phone to pick installed apps and enable optional Accessibility app blocking. Your preference is saved.
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Installed Apps Picker Modal (Android Native) */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Select apps to block"
        >
          <div className="w-full sm:max-w-lg max-h-[90vh] sm:max-h-[82vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#0D1012] border border-white/[0.1] overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 border-b border-white/[0.08]">
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7]">
                  Select Apps to Block
                </h3>
                <p className="text-[11px] text-[#929B9B] mt-0.5">
                  Blocked automatically only while a Flexible Focus timer is active.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Close app picker"
                className="w-8 h-8 rounded-lg bg-[#14191C] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search + Filters */}
            <div className="px-4 py-3 space-y-2.5 border-b border-white/[0.06]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#929B9B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search installed apps..."
                  className="w-full min-h-[40px] pl-9 pr-9 rounded-lg bg-[#14191C] border border-white/[0.1] text-xs sm:text-sm text-[#F5F7F7] placeholder:text-[#6B7474] focus:outline-none focus:border-[#00D68F]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#929B9B] hover:text-[#F5F7F7]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${apps.length})` },
                      { id: 'recommended', label: `Social & Video (${recommendedCount})` },
                      { id: 'selected', label: `Selected (${effectiveSelectedCount})` },
                    ] as Array<{ id: PickerFilter; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                        filter === tab.id
                          ? 'bg-[#00D68F]/15 border-[#00D68F]/50 text-[#00D68F]'
                          : 'bg-[#14191C] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {recommendedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleSelectRecommended}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#00D68F] hover:text-[#33E0A5]"
                    >
                      <Sparkles className="w-3 h-3" />
                      Select Popular
                    </button>
                  )}
                  {draftPackages.size > 0 && (
                    <button
                      type="button"
                      onClick={handleClearDraft}
                      className="text-[11px] font-medium text-[#929B9B] hover:text-rose-400"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* App List */}
            <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
              {loadingApps ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#929B9B]">
                  <RefreshCw className="w-5 h-5 animate-spin text-[#00D68F]" />
                  <p className="text-xs">Scanning installed apps...</p>
                </div>
              ) : filteredApps.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-xs text-[#929B9B]">
                    {apps.length === 0
                      ? 'No launchable apps detected yet.'
                      : 'No apps match your current filter.'}
                  </p>
                  {apps.length === 0 && (
                    <button
                      type="button"
                      onClick={() => void loadInstalledApps()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14191C] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-[#00D68F]/50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Rescan Apps
                    </button>
                  )}
                </div>
              ) : (
                filteredApps.map((app) => {
                  const selected = draftPackages.has(app.packageName);
                  const showIcon = Boolean(app.icon) && !failedIcons.has(app.packageName);
                  const initial = (app.appName || app.packageName).charAt(0).toUpperCase();
                  return (
                    <button
                      key={app.packageName}
                      type="button"
                      onClick={() => toggleDraftPackage(app.packageName)}
                      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'bg-[#00D68F]/10 border-[#00D68F]/45'
                          : 'bg-transparent border-transparent hover:bg-white/[0.04]'
                      }`}
                    >
                      {showIcon ? (
                        <img
                          src={app.icon}
                          alt=""
                          className="w-9 h-9 rounded-lg object-cover shrink-0 bg-[#14191C]"
                          onError={() =>
                            setFailedIcons((prev) => {
                              const next = new Set(prev);
                              next.add(app.packageName);
                              return next;
                            })
                          }
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-[#181E21] border border-white/[0.08] flex items-center justify-center text-xs font-bold text-[#F5F7F7] shrink-0">
                          {initial}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-medium text-[#F5F7F7] truncate">
                            {app.appName}
                          </span>
                          {app.recommended && (
                            <span className="shrink-0 text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                              Distraction
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-[#6B7474] truncate">{app.packageName}</p>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                            : 'border-white/[0.2] bg-[#14191C]'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Sticky Footer */}
            <div className="border-t border-white/[0.08] bg-[#0B0E10] px-4 py-3 space-y-2">
              {staleDraftCount > 0 && (
                <p className="text-[10px] text-amber-300/90">
                  {staleDraftCount} uninstalled app{staleDraftCount === 1 ? '' : 's'} will be removed on save.
                </p>
              )}
              <div className="flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-white/[0.1] bg-[#14191C] text-xs font-semibold text-[#F5F7F7] hover:border-white/[0.2]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs sm:text-sm font-semibold hover:bg-[#00C07F] transition-colors"
                >
                  {`Save Selection (${effectiveSelectedCount})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <FocusPermissionGuideSheet
        variant={guideVariant}
        onDismiss={() => setGuideVariant(null)}
        onConfirm={(v) => {
          setGuideVariant(null);
          if (v === 'blocker_accessibility') {
            void openNativeAccessibilitySettings();
          } else if (v === 'blocker_battery') {
            void requestNativeBlockerBatteryExemption();
          }
        }}
      />
    </>
  );
};
