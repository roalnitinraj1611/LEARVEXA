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
    eventName: 'backButton',
    listener: (event: { canGoBack?: boolean }) => void
  ) => Promise<{ remove: () => Promise<void> }>;
}

interface HapticsPlugin {
  impact?: (options?: { style?: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
  vibrate?: (options?: { duration?: number }) => Promise<void>;
}

interface CapacitorAndroidGlobal {
  Plugins?: {
    StatusBar?: StatusBarPlugin;
    SplashScreen?: SplashScreenPlugin;
    App?: AppPlugin;
    Haptics?: HapticsPlugin;
  };
}

function getPlugins() {
  if (!isNativeCapacitor()) return null;
  return (window as { Capacitor?: CapacitorAndroidGlobal }).Capacitor?.Plugins ?? null;
}

/** Sync Android native status bar background & icon contrast with LEARVEXA Dark/Light theme */
export async function syncNativeStatusBar(isDark: boolean): Promise<void> {
  const statusBar = getPlugins()?.StatusBar;
  if (!statusBar) return;
  try {
    await statusBar.setOverlaysWebView({ overlay: false });
    await statusBar.setBackgroundColor({ color: isDark ? '#050810' : '#F5F7FA' });
    // Style.DARK renders light/white icons on dark bg; Style.LIGHT renders dark icons on light bg
    await statusBar.setStyle({ style: isDark ? 'DARK' : 'LIGHT' });
  } catch {
    // Ignore on unsupported Android OS versions (e.g. enforced edge-to-edge on Android 15+)
  }
}

/** Fade out the native Android launch splash screen smoothly once React is ready */
export async function hideNativeSplashScreen(): Promise<void> {
  const splash = getPlugins()?.SplashScreen;
  if (!splash) return;
  try {
    await splash.hide({ fadeOutDuration: 220 });
  } catch {
    // Ignore
  }
}

/**
 * Intercepts Android hardware back button / back gesture.
 * If handler returns true, navigation is handled inside the app.
 * If handler returns false, minimizes the app to background (preserving active timers/alarms).
 */
export function registerNativeBackButton(
  onBack: () => boolean
): () => void {
  const appPlugin = getPlugins()?.App;
  if (!appPlugin) return () => {};

  let active = true;
  let removeFn: (() => Promise<void>) | null = null;

  void appPlugin
    .addListener('backButton', () => {
      if (!active) return;
      const handled = onBack();
      if (!handled) {
        if (typeof appPlugin.minimizeApp === 'function') {
          void appPlugin.minimizeApp().catch(() => {});
        } else if (typeof appPlugin.exitApp === 'function') {
          void appPlugin.exitApp().catch(() => {});
        }
      }
    })
    .then((handle) => {
      if (!active) {
        void handle.remove().catch(() => {});
      } else {
        removeFn = handle.remove;
      }
    })
    .catch(() => {});

  return () => {
    active = false;
    if (removeFn) {
      void removeFn().catch(() => {});
    }
  };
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
