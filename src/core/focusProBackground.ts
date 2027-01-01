import crystalWaveImg from '../assets/images/focus_opt/focus_crystal_wave.webp';
import cobaltGoldImg from '../assets/images/focus_opt/focus_cobalt_gold.webp';
import sakuraZenImg from '../assets/images/focus_opt/focus_sakura_zen.webp';
import emeraldCalmImg from '../assets/images/focus_opt/focus_emerald_calm.webp';
import sunlitForestImg from '../assets/images/focus_opt/focus_sunlit_forest.webp';
import lakeSunriseImg from '../assets/images/focus_opt/focus_lake_sunrise.webp';
import rainLeavesImg from '../assets/images/focus_opt/focus_rain_leaves.webp';
import { FocusBackgroundPresetId } from './types';
import { getFocusBackgroundBlob } from './storage';

/**
 * Clean future-ready Pro entitlement flag.
 * Currently unlocked for all users with zero payment wall or blocking.
 * Connect this flag to Play Billing / Pro purchase state later.
 */
export const FOCUS_PRO_ACCESS = {
  isProUnlocked: true,
  tier: 'Pro' as const,
};

const MOSSY_FOREST_RAIN_URL =
  '/assets/aistudio/Misty_Mossy_Forest_After_Rain_378b5393.webp';

export const DEFAULT_FOCUS_BG_PRESET: Exclude<FocusBackgroundPresetId, 'custom'> =
  'mossy_forest_rain';

export interface FocusBgPresetOption {
  id: Exclude<FocusBackgroundPresetId, 'custom'>;
  name: string;
  subtitle: string;
  tone: 'light' | 'dark';
  rainy?: boolean;
  imageUrl?: string;
}

export const FOCUS_BG_PRESETS: FocusBgPresetOption[] = [
  {
    id: 'mossy_forest_rain',
    name: 'Mossy Forest Rain',
    subtitle: 'Default · calm rain mist',
    tone: 'dark',
    rainy: true,
    imageUrl: MOSSY_FOREST_RAIN_URL,
  },
  {
    id: 'crystal_wave',
    name: 'Crystal Wave',
    subtitle: 'Silver glass · gold leaves',
    tone: 'dark',
    imageUrl: crystalWaveImg,
  },
  {
    id: 'cobalt_gold',
    name: 'Cobalt Gold',
    subtitle: 'Midnight blue · silk glow',
    tone: 'dark',
    imageUrl: cobaltGoldImg,
  },
  {
    id: 'sakura_zen',
    name: 'Sakura Zen',
    subtitle: 'Bonsai · misty sunrise',
    tone: 'dark',
    imageUrl: sakuraZenImg,
  },
  {
    id: 'emerald_calm',
    name: 'Emerald Calm',
    subtitle: 'Deep green · golden curve',
    tone: 'dark',
    imageUrl: emeraldCalmImg,
  },
  {
    id: 'sunlit_forest',
    name: 'Sunlit Forest',
    subtitle: 'Morning rays · dewy moss',
    tone: 'dark',
    imageUrl: sunlitForestImg,
  },
  {
    id: 'lake_sunrise',
    name: 'Lake Sunrise',
    subtitle: 'Golden reflection · calm water',
    tone: 'dark',
    imageUrl: lakeSunriseImg,
  },
  {
    id: 'rain_leaves',
    name: 'Rain Leaves',
    subtitle: 'Fresh raindrops · soft bokeh',
    tone: 'dark',
    rainy: true,
    imageUrl: rainLeavesImg,
  },
  {
    id: 'minimal_dark',
    name: 'No Image (Hide)',
    subtitle: 'Pure distraction-free dark',
    tone: 'dark',
  },
];

export function resolvePresetBgUrl(
  presetId: FocusBackgroundPresetId | undefined
): string | null {
  const effective = presetId ?? DEFAULT_FOCUS_BG_PRESET;
  if (effective === 'minimal_dark' || effective === 'custom') return null;
  const found = FOCUS_BG_PRESETS.find((p) => p.id === effective);
  return found?.imageUrl ?? MOSSY_FOREST_RAIN_URL;
}

export function isLightNaturePreset(
  presetId: FocusBackgroundPresetId | undefined
): boolean {
  const effective = presetId ?? DEFAULT_FOCUS_BG_PRESET;
  if (effective === 'custom' || effective === 'minimal_dark') return false;
  return FOCUS_BG_PRESETS.find((p) => p.id === effective)?.tone === 'light';
}

export function isRainyPreset(
  presetId: FocusBackgroundPresetId | undefined
): boolean {
  const effective = presetId ?? DEFAULT_FOCUS_BG_PRESET;
  if (effective === 'custom' || effective === 'minimal_dark') return false;
  return Boolean(FOCUS_BG_PRESETS.find((p) => p.id === effective)?.rainy);
}

/* -------------------------------------------------------------------------- */
/*  Persistent Wallpaper Decode Cache & Preloader (Zero Re-Decode on Rotate)  */
/* -------------------------------------------------------------------------- */

const MAX_DECODED_WALLPAPERS = 2;
const decodedImageCache = new Map<string, HTMLImageElement>();
const inflightPreloads = new Map<string, Promise<boolean>>();

function touchDecodedWallpaper(url: string, img: HTMLImageElement): void {
  decodedImageCache.delete(url);
  decodedImageCache.set(url, img);
  while (decodedImageCache.size > MAX_DECODED_WALLPAPERS) {
    const oldestKey = decodedImageCache.keys().next().value;
    if (!oldestKey) break;
    decodedImageCache.delete(oldestKey);
  }
}

export function isWallpaperDecoded(url: string | null | undefined): boolean {
  if (!url) return false;
  const img = decodedImageCache.get(url);
  if (img && img.complete && img.naturalWidth > 0) {
    touchDecodedWallpaper(url, img);
    return true;
  }
  return false;
}

/**
 * Loads and decodes the active wallpaper URL once and keeps only the 2 most
 * recent bitmaps warm (LRU) so Android WebView avoids RAM pressure and GC lag
 * while still preventing flashes on rotation or quick A/B wallpaper toggles.
 */
export function preloadFocusWallpaper(url: string | null | undefined): Promise<boolean> {
  if (!url || typeof Image === 'undefined') return Promise.resolve(false);
  if (isWallpaperDecoded(url)) return Promise.resolve(true);

  const existing = inflightPreloads.get(url);
  if (existing) return existing;

  const task = new Promise<boolean>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.src = url;

    const finalize = (ok: boolean) => {
      inflightPreloads.delete(url);
      if (ok && img.naturalWidth > 0) {
        touchDecodedWallpaper(url, img);
        resolve(true);
      } else {
        resolve(false);
      }
    };

    if (typeof img.decode === 'function') {
      img
        .decode()
        .then(() => finalize(true))
        .catch(() => {
          if (img.complete && img.naturalWidth > 0) {
            finalize(true);
          } else {
            img.onload = () => finalize(true);
            img.onerror = () => finalize(false);
          }
        });
    } else {
      img.onload = () => finalize(true);
      img.onerror = () => finalize(false);
    }
  });

  inflightPreloads.set(url, task);
  return task;
}

/**
 * Warms only the active priority wallpaper to keep Android WebView memory lean
 * (never eagerly decodes unused high-res presets in the background).
 */
export function preloadAllFocusWallpapers(priorityUrl?: string | null): void {
  if (typeof window === 'undefined' || !priorityUrl) return;
  void preloadFocusWallpaper(priorityUrl);
}

/* -------------------------------------------------------------------------- */
/*  Singleton Custom Wallpaper ObjectURL Cache (Zero IndexedDB Re-Read Lag)   */
/* -------------------------------------------------------------------------- */

export interface CachedCustomBg {
  cacheKey: string;
  url: string;
  mimeType: string;
}

let cachedCustomBg: CachedCustomBg | null = null;
let inflightCustomLoad: Promise<CachedCustomBg | null> | null = null;

export function getCachedCustomBgSync(expectedName?: string): CachedCustomBg | null {
  if (!cachedCustomBg) return null;
  if (expectedName && !cachedCustomBg.cacheKey.startsWith(`${expectedName}|`)) {
    return null;
  }
  return cachedCustomBg;
}

export async function loadCachedCustomBackground(
  expectedName?: string
): Promise<CachedCustomBg | null> {
  const syncHit = getCachedCustomBgSync(expectedName);
  if (syncHit) return syncHit;
  if (inflightCustomLoad) return inflightCustomLoad;

  inflightCustomLoad = getFocusBackgroundBlob()
    .then((stored) => {
      if (!stored || !stored.data) {
        clearCachedCustomBackground();
        return null;
      }
      const key = `${stored.name || 'custom'}|${stored.updatedAt || ''}|${stored.data.byteLength}`;
      if (cachedCustomBg && cachedCustomBg.cacheKey === key) {
        return cachedCustomBg;
      }
      if (cachedCustomBg) {
        decodedImageCache.delete(cachedCustomBg.url);
        URL.revokeObjectURL(cachedCustomBg.url);
      }
      const mimeType = stored.mimeType || 'image/jpeg';
      const blob = new Blob([stored.data], { type: mimeType });
      const url = URL.createObjectURL(blob);
      cachedCustomBg = { cacheKey: key, url, mimeType };
      if (!mimeType.startsWith('video/')) {
        void preloadFocusWallpaper(url);
      }
      return cachedCustomBg;
    })
    .catch(() => null)
    .finally(() => {
      inflightCustomLoad = null;
    });

  return inflightCustomLoad;
}

export function setCachedCustomBackground(
  data: ArrayBuffer,
  name: string,
  mimeType: string,
  updatedAt: string
): CachedCustomBg {
  if (cachedCustomBg) {
    decodedImageCache.delete(cachedCustomBg.url);
    URL.revokeObjectURL(cachedCustomBg.url);
  }
  const safeMime = mimeType || 'image/jpeg';
  const blob = new Blob([data], { type: safeMime });
  const url = URL.createObjectURL(blob);
  const key = `${name || 'custom'}|${updatedAt}|${data.byteLength}`;
  cachedCustomBg = { cacheKey: key, url, mimeType: safeMime };
  if (!safeMime.startsWith('video/')) {
    void preloadFocusWallpaper(url);
  }
  return cachedCustomBg;
}

export function clearCachedCustomBackground(): void {
  if (cachedCustomBg) {
    decodedImageCache.delete(cachedCustomBg.url);
    URL.revokeObjectURL(cachedCustomBg.url);
    cachedCustomBg = null;
  }
}

/**
 * Downscales large custom camera photos to max 1280px and converts to compact
 * WebP (JPEG fallback) once on upload so opening and rotating Focus Lock stays
 * smooth even on low-RAM Android devices. Videos & GIFs are preserved verbatim.
 */
export async function optimizeCustomWallpaperFile(
  file: File
): Promise<{ data: ArrayBuffer; mimeType: string }> {
  const originalMime = file.type || 'image/jpeg';
  if (
    !originalMime.startsWith('image/') ||
    originalMime === 'image/gif' ||
    originalMime === 'image/svg+xml'
  ) {
    return { data: await file.arrayBuffer(), mimeType: originalMime };
  }

  // Already compact WebP/JPEG -> keep untouched
  if (file.size <= 180 * 1024 && (originalMime === 'image/webp' || originalMime === 'image/jpeg')) {
    return { data: await file.arrayBuffer(), mimeType: originalMime };
  }

  const tempUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = tempUrl;
    });
    const maxEdge = 1280;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { data: await file.arrayBuffer(), mimeType: originalMime };
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const encode = (mime: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

    let blob = await encode('image/webp', 0.8);
    let outMime = 'image/webp';
    if (!blob || blob.type !== 'image/webp') {
      blob = await encode('image/jpeg', 0.82);
      outMime = 'image/jpeg';
    }
    if (!blob) {
      return { data: await file.arrayBuffer(), mimeType: originalMime };
    }
    // Only use optimized output if it actually reduced size or resized resolution
    if (blob.size >= file.size && scale >= 1) {
      return { data: await file.arrayBuffer(), mimeType: originalMime };
    }
    return { data: await blob.arrayBuffer(), mimeType: outMime };
  } catch {
    return { data: await file.arrayBuffer(), mimeType: originalMime };
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}
