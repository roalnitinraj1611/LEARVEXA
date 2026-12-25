import sageRainGlassImg from '../assets/images/focus_sage_rain_glass_1798187140541.jpg';
import jadeRainMistImg from '../assets/images/focus_jade_rain_mist_1798187140662.jpg';
import sageMeadowImg from '../assets/images/focus_sage_meadow_1798186629668.jpg';
import bambooZenImg from '../assets/images/focus_bamboo_zen_1798186633532.jpg';
import sageLeavesImg from '../assets/images/focus_sage_leaves_1798186633471.jpg';
import rainWindowImg from '../assets/images/focus_rain_window_1798186086311.jpg';
import mistyForestImg from '../assets/images/focus_misty_forest_1798186088091.jpg';
import nightSkyImg from '../assets/images/focus_night_sky_1798186084405.jpg';
import { FocusBackgroundPresetId } from './types';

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
  '/assets/aistudio/Misty_Mossy_Forest_After_Rain_378b5393.png';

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
    subtitle: 'Sunlit mist · calm rain',
    tone: 'dark',
    rainy: true,
    imageUrl: MOSSY_FOREST_RAIN_URL,
  },
  {
    id: 'sage_rain_glass',
    name: 'Sage Rain Window',
    subtitle: 'Soft green · light rain',
    tone: 'light',
    rainy: true,
    imageUrl: sageRainGlassImg,
  },
  {
    id: 'jade_rain_mist',
    name: 'Jade Rain Garden',
    subtitle: 'Misty pond · gentle ripples',
    tone: 'light',
    rainy: true,
    imageUrl: jadeRainMistImg,
  },
  {
    id: 'sage_meadow',
    name: 'Soft Sage Meadow',
    subtitle: 'Ultra-calm morning mist',
    tone: 'light',
    imageUrl: sageMeadowImg,
  },
  {
    id: 'bamboo_zen',
    name: 'Pale Bamboo Mist',
    subtitle: 'Quiet jade drizzle',
    tone: 'light',
    rainy: true,
    imageUrl: bambooZenImg,
  },
  {
    id: 'sage_leaves',
    name: 'Eucalyptus Breeze',
    subtitle: 'Soft natural daylight',
    tone: 'light',
    imageUrl: sageLeavesImg,
  },
  {
    id: 'rain_window',
    name: 'Twilight Rain',
    subtitle: 'Evening rain window',
    tone: 'dark',
    rainy: true,
    imageUrl: rainWindowImg,
  },
  {
    id: 'misty_forest',
    name: 'Misty Pine Valley',
    subtitle: 'Foggy pine forest',
    tone: 'dark',
    imageUrl: mistyForestImg,
  },
  {
    id: 'night_sky',
    name: 'Calm Night Lake',
    subtitle: 'Starlit still water',
    tone: 'dark',
    imageUrl: nightSkyImg,
  },
  {
    id: 'minimal_dark',
    name: 'Quiet Matte Dark',
    subtitle: 'Pure distraction-free',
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
