export type FocusExitChallengeMode = 'phrase' | 'math' | 'qr';

/**
 * Play Store–safe Android system tamper packages temporarily blocked while an active
 * Focus session runs with Anti-Bypass Guard enabled. Lifted automatically on session end.
 */
export const ANTI_BYPASS_PACKAGES: readonly string[] = [
  'com.android.settings',
  'com.android.vending',
  'com.android.packageinstaller',
  'com.google.android.packageinstaller',
];

const HARD_EXIT_PHRASES: readonly string[] = [
  'I CHOOSE TO QUIT MY FOCUS SESSION',
  'DISCIPLINE MATTERS MORE THAN DISTRACTION',
  'I AM BREAKING MY STUDY PROMISE NOW',
  'MY EXAM GOAL REQUIRES FULL FOCUS',
];

export interface FocusExitMathProblem {
  prompt: string;
  answer: number;
}

/** Deterministic offline salted hash (two mixed 32-bit FNV-1a lanes) so the PIN is never saved in plaintext. */
export function hashFocusPin(pin: string): string {
  const clean = pin.trim();
  const salted = `LEARVEXA-HARD-PIN-V1::${clean}::${clean.length}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `pinv1_${part1}${part2}`;
}

export function verifyFocusPin(inputPin: string, storedHash?: string): boolean {
  if (!storedHash) return true;
  const candidate = hashFocusPin(inputPin);
  if (candidate.length !== storedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function isValidFocusPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

export function pickHardExitPhrase(): string {
  const idx = Math.floor(Math.random() * HARD_EXIT_PHRASES.length);
  return HARD_EXIT_PHRASES[idx] || HARD_EXIT_PHRASES[0];
}

export function generateFocusExitMathProblems(count = 3): FocusExitMathProblem[] {
  const items: FocusExitMathProblem[] = [];
  for (let i = 0; i < count; i++) {
    const roll = Math.floor(Math.random() * 3);
    if (roll === 0) {
      const a = 24 + Math.floor(Math.random() * 68);
      const b = 17 + Math.floor(Math.random() * 59);
      items.push({ prompt: `${a} + ${b}`, answer: a + b });
    } else if (roll === 1) {
      const a = 65 + Math.floor(Math.random() * 90);
      const b = 19 + Math.floor(Math.random() * 44);
      items.push({ prompt: `${a} - ${b}`, answer: a - b });
    } else {
      const a = 7 + Math.floor(Math.random() * 9);
      const b = 6 + Math.floor(Math.random() * 8);
      items.push({ prompt: `${a} × ${b}`, answer: a * b });
    }
  }
  return items;
}

export function getHardSecuritySummary(prefs: {
  focusHardPinEnabled?: boolean;
  focusHardPinHash?: string;
  focusExitChallengeMode?: FocusExitChallengeMode;
  focusExitQrPayload?: string;
  focusAntiBypassGuard?: boolean;
}): string {
  const parts: string[] = [];
  if (prefs.focusHardPinEnabled && prefs.focusHardPinHash) {
    parts.push('PIN ON');
  }
  const mode = prefs.focusExitChallengeMode ?? 'phrase';
  if (mode === 'math') {
    parts.push('Math Exit');
  } else if (mode === 'qr' && prefs.focusExitQrPayload) {
    parts.push('QR Exit');
  } else {
    parts.push('No-Paste Phrase');
  }
  if (prefs.focusAntiBypassGuard) {
    parts.push('Anti-Bypass ON');
  }
  return parts.join(' · ');
}
