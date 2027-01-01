import { isNativeCapacitor } from './nativeNotifications';

interface StatusBarPlugin {
  setOverlaysWebView: (options: { overlay: boolean }) => Promise<void>;
  setBackgroundColor: (options: { color: string }) => Promise<void>;
  setStyle: (options: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }) => Promise<void>;
}

interface SplashScreenPlugin {
  hide: (options?: { fadeOutDuration?: number }) => Promise<void>;
}

interface AppPlugin {
  minimizeApp?: () => Promise<void>;
  exitApp?: () => Promise<void>;
  addListener: (
    eventName: 'backButton' | 'appUrlOpen' | 'appStateChange',
    listener: (event: {
      canGoBack?: boolean;
      url?: string;
      isActive?: boolean;
    }) => void
  ) => Promise<{ remove: () => Promise<void> }>;
}

interface HapticsPlugin {
  impact?: (options?: { style?: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
  vibrate?: (options?: { duration?: number }) => Promise<void>;
}

interface KeepAwakePlugin {
  keepAwake?: () => Promise<void>;
  allowSleep?: () => Promise<void>;
}

interface FilesystemPlugin {
  writeFile: (options: {
    path: string;
    data: string;
    directory: 'DOCUMENTS' | 'CACHE' | 'DATA' | 'EXTERNAL_STORAGE';
    recursive?: boolean;
  }) => Promise<{ uri: string }>;
  stat?: (options: {
    path: string;
    directory: 'DOCUMENTS' | 'CACHE' | 'DATA' | 'EXTERNAL_STORAGE';
  }) => Promise<{ size?: number; uri?: string }>;
  deleteFile?: (options: {
    path: string;
    directory: 'DOCUMENTS' | 'CACHE' | 'DATA' | 'EXTERNAL_STORAGE';
  }) => Promise<void>;
}

interface SharePlugin {
  share: (options: {
    title?: string;
    text?: string;
    url?: string;
    files?: string[];
    dialogTitle?: string;
  }) => Promise<unknown>;
}

interface NativeBiometricPlugin {
  isAvailable: () => Promise<{ isAvailable: boolean; biometryType?: number }>;
  verifyIdentity: (options: {
    reason?: string;
    title?: string;
    subtitle?: string;
    description?: string;
    useFallback?: boolean;
    maxAttempts?: number;
  }) => Promise<void>;
}

interface LearvexaLockPlugin {
  startLockTask: () => Promise<{ locked: boolean; error?: string }>;
  stopLockTask: () => Promise<{ locked: boolean }>;
  isScreenInteractive?: () => Promise<{ interactive: boolean }>;
  cancelFocusNotifications?: () => Promise<{ cancelled: boolean }>;
  setOrientation?: (options: { mode: 'portrait' | 'landscape' | 'auto' }) => Promise<{ mode: string; applied?: boolean }>;
  getDndStatus?: () => Promise<{ supported: boolean; granted: boolean }>;
  openDndSettings?: () => Promise<{ opened: boolean }>;
  applyFocusDnd?: (options: { mode: 'strict' | 'kiosk' }) => Promise<{ applied: boolean; granted?: boolean; mode?: string; error?: string }>;
  restoreFocusDnd?: () => Promise<{ restored: boolean }>;
}

interface LearvexaAppBlockerPlugin {
  getInstalledApps: () => Promise<{
    apps: Array<{
      packageName: string;
      appName: string;
      recommended?: boolean;
      icon?: string;
    }>;
  }>;
  getStatus: () => Promise<{
    supported: boolean;
    accessibilityEnabled: boolean;
    batteryUnrestricted: boolean;
    active: boolean;
    blockedCount: number;
    attemptCount: number;
    lastBlockedApp: string;
  }>;
  openAccessibilitySettings: () => Promise<{ opened: boolean }>;
  requestBatteryOptimizationExemption: () => Promise<{ requested: boolean; alreadyIgnored?: boolean }>;
  syncState: (options: {
    enabled: boolean;
    active: boolean;
    endsAtMs: number;
    blockedPackages: string[];
  }) => Promise<{ synced: boolean; blockedCount: number; active: boolean }>;
  stopBlocking: () => Promise<{ stopped: boolean }>;
  resetStats: () => Promise<{ reset: boolean }>;
}

interface CapacitorAndroidGlobal {
  Plugins?: {
    StatusBar?: StatusBarPlugin;
    SplashScreen?: SplashScreenPlugin;
    App?: AppPlugin;
    Haptics?: HapticsPlugin;
    KeepAwake?: KeepAwakePlugin;
    Filesystem?: FilesystemPlugin;
    Share?: SharePlugin;
    NativeBiometric?: NativeBiometricPlugin;
    LearvexaLock?: LearvexaLockPlugin;
    LearvexaAppBlocker?: LearvexaAppBlockerPlugin;
  };
}

function getPlugins() {
  try {
    if (!isNativeCapacitor()) return null;
    return (window as { Capacitor?: CapacitorAndroidGlobal }).Capacitor?.Plugins ?? null;
  } catch {
    return null;
  }
}

/** Sync Android native status bar icon contrast with LEARVEXA Dark/Light theme (Android 15 safe) */
export async function syncNativeStatusBar(isDark: boolean): Promise<void> {
  const statusBar = getPlugins()?.StatusBar;
  if (!statusBar) return;
  try {
    // Style.DARK renders light/white icons on dark bg; Style.LIGHT renders dark icons on light bg
    await statusBar.setStyle({ style: isDark ? 'DARK' : 'LIGHT' });
    await statusBar.setBackgroundColor({ color: isDark ? '#06080B' : '#F6F8FB' });
  } catch {
    // Ignore on unsupported Android OS versions (e.g. enforced edge-to-edge on Android 15+)
  }
}

/** Immediately hide the native Android launch splash wrapper so only the branded LEARVEXA splash displays */
export async function hideNativeSplashScreen(): Promise<void> {
  const splash = getPlugins()?.SplashScreen;
  if (!splash) return;
  try {
    await splash.hide({ fadeOutDuration: 0 });
  } catch {
    // Ignore
  }
}

interface PluginListenerHandle {
  remove?: () => void | Promise<void>;
}

/**
 * Safely attaches a Capacitor plugin listener whether the runtime returns a Promise
 * (JS proxy) or a synchronous PluginListenerHandle (raw window.Capacitor.Plugins bridge).
 */
function attachAppListener(
  appPlugin: AppPlugin,
  eventName: 'backButton' | 'appUrlOpen' | 'appStateChange',
  callback: (event: { canGoBack?: boolean; url?: string; isActive?: boolean }) => void
): () => void {
  let active = true;
  let removeFn: (() => void | Promise<void>) | null = null;

  const invokeSafeRemove = (fn: () => void | Promise<void>) => {
    try {
      void Promise.resolve(fn()).catch(() => {});
    } catch {
      // Ignore listener removal errors
    }
  };

  try {
    const maybeHandle = appPlugin.addListener(eventName, (event) => {
      if (!active) return;
      try {
        callback(event);
      } catch {
        // Never crash native listener callback
      }
    }) as unknown as Promise<PluginListenerHandle> | PluginListenerHandle | undefined;

    if (maybeHandle) {
      void Promise.resolve(maybeHandle)
        .then((handle) => {
          if (handle && typeof handle.remove === 'function') {
            if (!active) {
              invokeSafeRemove(handle.remove.bind(handle));
            } else {
              removeFn = handle.remove.bind(handle);
            }
          }
        })
        .catch(() => {});
    }
  } catch {
    // Ignore unsupported listener registration
  }

  return () => {
    active = false;
    if (removeFn) {
      invokeSafeRemove(removeFn);
      removeFn = null;
    }
  };
}

/**
 * Intercepts Android hardware back button / back gesture.
 * If handler returns true, navigation is handled inside the app.
 * If handler returns false, minimizes the app to background (preserving active timers/alarms).
 */
export function registerNativeBackButton(onBack: () => boolean): () => void {
  const appPlugin = getPlugins()?.App;
  if (!appPlugin || typeof appPlugin.addListener !== 'function') return () => {};

  return attachAppListener(appPlugin, 'backButton', () => {
    const handled = onBack();
    if (!handled) {
      try {
        if (typeof appPlugin.minimizeApp === 'function') {
          void Promise.resolve(appPlugin.minimizeApp()).catch(() => {});
        } else if (typeof appPlugin.exitApp === 'function') {
          void Promise.resolve(appPlugin.exitApp()).catch(() => {});
        }
      } catch {
        // Ignore
      }
    }
  });
}

export interface NativeDeepLinkPayload {
  tab: 'focus' | 'alarm' | 'notes';
  alarmId?: string;
  action?: string;
  skipSplash?: boolean;
}

let launchUrlHandled = false;

/** Listen for Android launcher shortcuts & lock-screen alarm deep links (learvexa://open?tab=...) */
export function registerNativeShortcutListener(
  onOpen: (payload: NativeDeepLinkPayload) => void
): () => void {
  const appPlugin = getPlugins()?.App as
    | (AppPlugin & { getLaunchUrl?: () => Promise<{ url?: string } | undefined> })
    | undefined;
  if (!appPlugin) return () => {};

  const parseUrl = (rawUrl?: string) => {
    if (!rawUrl) return;
    try {
      const parsed = new URL(rawUrl);
      const tab = parsed.searchParams.get('tab');
      const alarmId = parsed.searchParams.get('alarmId') || undefined;
      const action = parsed.searchParams.get('action') || undefined;
      const skipSplash = parsed.searchParams.get('skipSplash') === '1';
      if (tab === 'focus' || tab === 'alarm' || tab === 'notes') {
        onOpen({ tab, alarmId, action, skipSplash });
      }
    } catch {
      const skipSplash = rawUrl.includes('skipSplash=1');
      if (rawUrl.includes('tab=focus')) onOpen({ tab: 'focus', skipSplash });
      else if (rawUrl.includes('tab=alarm')) {
        const match = rawUrl.match(/alarmId=([^&]+)/);
        const alarmId = match ? decodeURIComponent(match[1]) : undefined;
        const actionMatch = rawUrl.match(/action=([^&]+)/);
        const action = actionMatch ? decodeURIComponent(actionMatch[1]) : undefined;
        onOpen({ tab: 'alarm', alarmId, action, skipSplash });
      } else if (rawUrl.includes('tab=notes')) onOpen({ tab: 'notes', skipSplash });
    }
  };

  // Handle cold start once when LEARVEXA was killed and launched from Lock-Screen Alarm UI
  if (!launchUrlHandled && typeof appPlugin.getLaunchUrl === 'function') {
    launchUrlHandled = true;
    try {
      void Promise.resolve(appPlugin.getLaunchUrl())
        .then((res) => {
          if (res?.url) parseUrl(res.url);
        })
        .catch(() => {});
    } catch {
      // Ignore
    }
  }

  if (typeof appPlugin.addListener !== 'function') return () => {};
  return attachAppListener(appPlugin, 'appUrlOpen', (event) => {
    parseUrl(event?.url);
  });
}

/** Listen for native Android app foreground/background state changes */
export function registerNativeAppStateListener(
  onChange: (isActive: boolean) => void
): () => void {
  const appPlugin = getPlugins()?.App;
  if (!appPlugin || typeof appPlugin.addListener !== 'function') return () => {};

  return attachAppListener(appPlugin, 'appStateChange', (event) => {
    if (typeof event?.isActive === 'boolean') {
      onChange(event.isActive);
    }
  });
}

/** Subtle native haptic feedback on Android devices */
export async function triggerNativeHaptic(
  style: 'LIGHT' | 'MEDIUM' | 'HEAVY' = 'MEDIUM'
): Promise<void> {
  const haptics = getPlugins()?.Haptics;
  if (haptics?.impact) {
    try {
      await haptics.impact({ style });
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    navigator.vibrate?.(style === 'HEAVY' ? 40 : style === 'MEDIUM' ? 22 : 12);
  } catch {
    // Ignore
  }
}

let webWakeLockSentinel: {
  release: () => Promise<void>;
  released?: boolean;
  addEventListener?: (type: 'release', listener: () => void) => void;
} | null = null;

/** Keep the screen awake during Focus Lock sessions or PDF reading (native + web fallback) */
export async function setKeepScreenOn(keepOn: boolean): Promise<boolean> {
  const keepAwake = getPlugins()?.KeepAwake;
  if (keepAwake) {
    try {
      if (keepOn) {
        await keepAwake.keepAwake?.();
        return true;
      }
      await keepAwake.allowSleep?.();
      return false;
    } catch {
      // Fall back to Screen Wake Lock API
    }
  }

  if (typeof navigator === 'undefined') return false;
  const wl = (
    navigator as Navigator & {
      wakeLock?: {
        request: (type: 'screen') => Promise<{
          release: () => Promise<void>;
          released?: boolean;
          addEventListener?: (type: 'release', listener: () => void) => void;
        }>;
      };
    }
  ).wakeLock;
  if (!wl) return false;

  try {
    if (keepOn) {
      if (!webWakeLockSentinel || webWakeLockSentinel.released) {
        const sentinel = await wl.request('screen');
        sentinel.addEventListener?.('release', () => {
          if (webWakeLockSentinel === sentinel) {
            webWakeLockSentinel = null;
          }
        });
        webWakeLockSentinel = sentinel;
      }
      return true;
    }
    if (webWakeLockSentinel) {
      await webWakeLockSentinel.release();
      webWakeLockSentinel = null;
    }
    return false;
  } catch {
    return false;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('File read error'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Save a Blob natively on Android (Documents/LEARVEXA/) and open the Android Share Sheet.
 * Falls back cleanly to standard browser <a download> on desktop/web.
 */
export async function saveOrShareBlob(
  blob: Blob,
  fileName: string,
  options?: { title?: string; text?: string; share?: boolean }
): Promise<{ saved: boolean; shared: boolean; nativePath?: string }> {
  const safeFileName = fileName.replace(/[^a-zA-Z0-9._\u0900-\u097F-]+/g, '_');
  const plugins = getPlugins();

  if (plugins?.Filesystem) {
    try {
      const base64Data = await blobToBase64(blob);
      const saved = await plugins.Filesystem.writeFile({
        path: `LEARVEXA/${safeFileName}`,
        data: base64Data,
        directory: 'DOCUMENTS',
        recursive: true,
      });

      let shared = false;
      if (options?.share !== false && plugins.Share) {
        try {
          await plugins.Share.share({
            title: options?.title || safeFileName,
            text: options?.text || `Exported from LEARVEXA: ${safeFileName}`,
            files: [saved.uri],
            dialogTitle: options?.title || 'Save or Share File',
          });
          shared = true;
        } catch {
          // User canceled share sheet — file is still saved to Documents/LEARVEXA/
        }
      }
      return { saved: true, shared, nativePath: `Documents/LEARVEXA/${safeFileName}` };
    } catch {
      // Fall through to browser download fallback
    }
  }

  // Standard web/desktop download fallback
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeFileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { saved: true, shared: false };
}

function detectAudioExt(
  data: ArrayBuffer | null,
  mimeType: string,
  fallbackName = ''
): string {
  if (data && data.byteLength >= 12) {
    const h = new Uint8Array(data, 0, Math.min(16, data.byteLength));
    // RIFF....WAVE
    if (h[0] === 0x52 && h[1] === 0x49 && h[2] === 0x46 && h[3] === 0x46 && h[8] === 0x57 && h[9] === 0x41) {
      return 'wav';
    }
    // OggS
    if (h[0] === 0x4f && h[1] === 0x67 && h[2] === 0x67 && h[3] === 0x53) {
      return 'ogg';
    }
    // fLaC
    if (h[0] === 0x66 && h[1] === 0x4c && h[2] === 0x61 && h[3] === 0x43) {
      return 'flac';
    }
    // MP4 / M4A (....ftyp)
    if (h[4] === 0x66 && h[5] === 0x74 && h[6] === 0x79 && h[7] === 0x70) {
      return 'm4a';
    }
    // WebM / Matroska
    if (h[0] === 0x1a && h[1] === 0x45 && h[2] === 0xdf && h[3] === 0xa3) {
      return 'webm';
    }
    // ID3v2 or MPEG frame sync
    if (
      (h[0] === 0x49 && h[1] === 0x44 && h[2] === 0x33) ||
      (h[0] === 0xff && (h[1] & 0xe0) === 0xe0)
    ) {
      return 'mp3';
    }
  }
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('flac')) return 'flac';
  if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('aac')) return 'm4a';
  if (lower.includes('webm')) return 'webm';
  const match = fallbackName.toLowerCase().match(/\.(mp3|wav|ogg|m4a|aac|flac|webm)$/);
  return match ? match[1] : 'mp3';
}

/**
 * Copy a custom alarm audio buffer into Capacitor app-private DATA storage so the native
 * Android LearvexaAlarmService can play the exact custom ringtone when the screen is ON or OFF.
 * Returns the resolved file:// URI (or native path) on Android, or null on web.
 */
export async function persistCustomRingtoneToNative(
  ringtoneId: string,
  mimeType: string,
  data: ArrayBuffer,
  originalName?: string
): Promise<string | null> {
  const fs = getPlugins()?.Filesystem;
  if (!fs || !ringtoneId || !data || data.byteLength === 0) return null;
  try {
    const ext = detectAudioExt(data, mimeType, originalName);
    const relPath = `learvexa_ringtones/${ringtoneId}.${ext}`;
    const base64Data = await blobToBase64(new Blob([data], { type: mimeType || 'audio/mpeg' }));
    const res = await fs.writeFile({
      path: relPath,
      data: base64Data,
      directory: 'DATA',
      recursive: true,
    });
    return res?.uri || relPath;
  } catch {
    return null;
  }
}

/** Validate that a persisted native custom ringtone file still exists and is non-empty */
export async function validateNativeCustomRingtone(uriOrPath?: string): Promise<boolean> {
  if (!uriOrPath) return false;
  const fs = getPlugins()?.Filesystem;
  if (!fs?.stat) return false;
  try {
    const decoded = (() => {
      try {
        return decodeURIComponent(uriOrPath);
      } catch {
        return uriOrPath;
      }
    })();
    const relMatch = decoded.match(/learvexa_ringtones\/[^/?#]+/);
    if (!relMatch) return false;
    const info = await fs.stat({ path: relMatch[0], directory: 'DATA' });
    return Boolean(info && (info.size === undefined || info.size > 0));
  } catch {
    return false;
  }
}

/** Delete a persisted native custom ringtone file when removed from the library */
export async function removeCustomRingtoneFromNative(uriOrPath?: string): Promise<void> {
  if (!uriOrPath) return;
  const fs = getPlugins()?.Filesystem;
  if (!fs?.deleteFile) return;
  try {
    const decoded = (() => {
      try {
        return decodeURIComponent(uriOrPath);
      } catch {
        return uriOrPath;
      }
    })();
    const relMatch = decoded.match(/learvexa_ringtones\/[^/?#]+/);
    if (!relMatch) return;
    await fs.deleteFile({ path: relMatch[0], directory: 'DATA' });
  } catch {
    // Ignore missing file errors
  }
}

/** Check whether Android Fingerprint / Face Biometric unlock is available on this device */
export async function checkBiometricAvailable(): Promise<boolean> {
  const bio = getPlugins()?.NativeBiometric;
  if (!bio) return false;
  try {
    const res = await bio.isAvailable();
    return Boolean(res?.isAvailable);
  } catch {
    return false;
  }
}

/** Prompt native Android Fingerprint / Face biometric verification */
export async function verifyBiometricIdentity(
  reason = 'Unlock LEARVEXA to access your study workspace'
): Promise<boolean> {
  const bio = getPlugins()?.NativeBiometric;
  if (!bio) return false;
  try {
    await bio.verifyIdentity({
      title: 'Unlock LEARVEXA',
      subtitle: 'Biometric Security',
      description: reason,
      reason,
      useFallback: true,
      maxAttempts: 3,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Engage Android native Screen Pinning (Lock Task Mode) + immersive sticky fullscreen.
 * Blocks Home, Recents, Back, and notification shade until unpinned.
 */
export async function startStrictScreenLock(): Promise<boolean> {
  const lock = getPlugins()?.LearvexaLock;
  if (!lock) return false;
  try {
    const res = await lock.startLockTask();
    return Boolean(res?.locked);
  } catch {
    return false;
  }
}

/** Release Android native Screen Pinning & restore status/navigation bars */
export async function stopStrictScreenLock(): Promise<void> {
  const lock = getPlugins()?.LearvexaLock;
  if (!lock) return;
  try {
    await lock.stopLockTask();
  } catch {
    // Ignore if already unpinned
  }
}

/**
 * Returns true if the device screen is currently ON / interactive, false if the user turned
 * the screen off (so Focus Lock does NOT falsely auto-pause a 1–2h timer as an "app switch").
 * On web or older runtimes returns true safely.
 */
export async function isNativeScreenInteractive(): Promise<boolean> {
  const lock = getPlugins()?.LearvexaLock;
  if (!lock?.isScreenInteractive) return true;
  try {
    const res = await lock.isScreenInteractive();
    return res?.interactive !== false;
  } catch {
    return true;
  }
}

/** Immediately cancel any active/scheduled native Focus completion/break/ongoing notifications */
export async function cancelNativeFocusNotificationsBridge(): Promise<void> {
  const lock = getPlugins()?.LearvexaLock;
  if (!lock?.cancelFocusNotifications) return;
  try {
    await lock.cancelFocusNotifications();
  } catch {
    // Ignore
  }
}

export interface NativeDndStatus {
  supported: boolean;
  granted: boolean;
}

/** Check whether Android Notification Policy (Do Not Disturb) access is supported and granted */
export async function getNativeDndStatus(): Promise<NativeDndStatus> {
  const lock = getPlugins()?.LearvexaLock;
  if (!lock?.getDndStatus) return { supported: false, granted: false };
  try {
    const res = await lock.getDndStatus();
    return {
      supported: Boolean(res?.supported),
      granted: Boolean(res?.granted),
    };
  } catch {
    return { supported: false, granted: false };
  }
}

/** Open Android system settings to grant Do Not Disturb access for LEARVEXA */
export async function openNativeDndSettings(): Promise<boolean> {
  const lock = getPlugins()?.LearvexaLock;
  if (!lock?.openDndSettings) return false;
  try {
    const res = await lock.openDndSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

/**
 * Apply native Android DND policy for Focus Lock:
 * - 'strict': Full silence (INTERRUPTION_FILTER_ALARMS — blocks all calls, repeat callers, messages)
 * - 'kiosk': Calls & message notifications allowed (INTERRUPTION_FILTER_PRIORITY), noisy apps silenced
 */
export async function applyNativeFocusDnd(mode: 'strict' | 'kiosk'): Promise<boolean> {
  const lock = getPlugins()?.LearvexaLock;
  if (!lock?.applyFocusDnd) return false;
  try {
    const res = await lock.applyFocusDnd({ mode });
    return Boolean(res?.applied);
  } catch {
    return false;
  }
}

/** Restore the user's previous Android DND state saved before Focus Lock started */
export async function restoreNativeFocusDnd(): Promise<boolean> {
  const lock = getPlugins()?.LearvexaLock;
  if (!lock?.restoreFocusDnd) return false;
  try {
    const res = await lock.restoreFocusDnd();
    return Boolean(res?.restored);
  } catch {
    return false;
  }
}

export type NativeOrientationMode = 'portrait' | 'landscape' | 'auto';

/**
 * Lock or unlock screen orientation natively on Android (ActivityInfo.SCREEN_ORIENTATION_*),
 * with a graceful Screen Orientation API fallback on supporting mobile browsers.
 * Returns true when an OS-level lock/unlock call succeeded.
 */
export async function setNativeScreenOrientation(
  mode: NativeOrientationMode
): Promise<boolean> {
  const lock = getPlugins()?.LearvexaLock;
  if (lock?.setOrientation) {
    try {
      const res = await lock.setOrientation({ mode });
      if (res?.applied !== false) return true;
    } catch {
      // Fall through to web API fallback
    }
  }

  try {
    const orientation =
      typeof screen !== 'undefined'
        ? (screen.orientation as ScreenOrientation & {
            lock?: (o: string) => Promise<void>;
            unlock?: () => void;
          })
        : undefined;
    if (!orientation) return false;
    if (mode === 'auto') {
      orientation.unlock?.();
      return true;
    }
    if (typeof orientation.lock === 'function') {
      await orientation.lock(mode === 'landscape' ? 'landscape' : 'portrait');
      return true;
    }
  } catch {
    // Expected on desktop browsers / non-fullscreen web contexts / iOS Safari
  }
  return false;
}

/* -------------------------------------------------------------------------- */
/*  Native Android Flexible Mode App Blocker (AccessibilityService Bridge)    */
/* -------------------------------------------------------------------------- */

export interface NativeInstalledApp {
  packageName: string;
  appName: string;
  recommended: boolean;
  icon?: string;
}

export interface NativeAppBlockerStatus {
  supported: boolean;
  accessibilityEnabled: boolean;
  batteryUnrestricted: boolean;
  active: boolean;
  blockedCount: number;
  attemptCount: number;
  lastBlockedApp: string;
}

export async function getNativeAppBlockerStatus(): Promise<NativeAppBlockerStatus> {
  const plugin = getPlugins()?.LearvexaAppBlocker;
  if (!plugin?.getStatus) {
    return {
      supported: false,
      accessibilityEnabled: false,
      batteryUnrestricted: true,
      active: false,
      blockedCount: 0,
      attemptCount: 0,
      lastBlockedApp: '',
    };
  }
  try {
    const res = await plugin.getStatus();
    return {
      supported: Boolean(res?.supported),
      accessibilityEnabled: Boolean(res?.accessibilityEnabled),
      batteryUnrestricted: Boolean(res?.batteryUnrestricted),
      active: Boolean(res?.active),
      blockedCount: Number(res?.blockedCount || 0),
      attemptCount: Number(res?.attemptCount || 0),
      lastBlockedApp: typeof res?.lastBlockedApp === 'string' ? res.lastBlockedApp : '',
    };
  } catch {
    return {
      supported: false,
      accessibilityEnabled: false,
      batteryUnrestricted: false,
      active: false,
      blockedCount: 0,
      attemptCount: 0,
      lastBlockedApp: '',
    };
  }
}

export async function getNativeInstalledApps(): Promise<NativeInstalledApp[]> {
  const plugin = getPlugins()?.LearvexaAppBlocker;
  if (!plugin?.getInstalledApps) return [];
  try {
    const res = await plugin.getInstalledApps();
    if (!Array.isArray(res?.apps)) return [];
    return res.apps
      .filter((a) => a && typeof a.packageName === 'string' && a.packageName.trim().length > 0)
      .map((a) => ({
        packageName: a.packageName,
        appName: a.appName || a.packageName,
        recommended: Boolean(a.recommended),
        icon: typeof a.icon === 'string' && a.icon.length > 0 ? a.icon : undefined,
      }));
  } catch {
    return [];
  }
}

export async function openNativeAccessibilitySettings(): Promise<boolean> {
  const plugin = getPlugins()?.LearvexaAppBlocker;
  if (!plugin?.openAccessibilitySettings) return false;
  try {
    const res = await plugin.openAccessibilitySettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function requestNativeBlockerBatteryExemption(): Promise<boolean> {
  const plugin = getPlugins()?.LearvexaAppBlocker;
  if (!plugin?.requestBatteryOptimizationExemption) return false;
  try {
    const res = await plugin.requestBatteryOptimizationExemption();
    return Boolean(res?.requested || res?.alreadyIgnored);
  } catch {
    return false;
  }
}

export async function syncNativeAppBlockerState(options: {
  enabled: boolean;
  active: boolean;
  endsAtMs: number;
  blockedPackages: string[];
}): Promise<boolean> {
  const plugin = getPlugins()?.LearvexaAppBlocker;
  if (!plugin?.syncState) return false;
  try {
    const res = await plugin.syncState(options);
    return Boolean(res?.synced);
  } catch {
    return false;
  }
}

export async function stopNativeAppBlocker(): Promise<void> {
  const plugin = getPlugins()?.LearvexaAppBlocker;
  if (!plugin?.stopBlocking) return;
  try {
    await plugin.stopBlocking();
  } catch {
    // Ignore
  }
}

export async function resetNativeAppBlockerStats(): Promise<void> {
  const plugin = getPlugins()?.LearvexaAppBlocker;
  if (!plugin?.resetStats) return;
  try {
    await plugin.resetStats();
  } catch {
    // Ignore
  }
}

