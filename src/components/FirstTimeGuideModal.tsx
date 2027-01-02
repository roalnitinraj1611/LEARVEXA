import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Lock,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { LEARVEXA_BRAND, LearvexaMark } from './LearvexaBrand';
import { MAIN_MODULE_PRESETS } from '../core/moduleControls';
import { NavSection, UserProfile } from '../core/types';

export const FIRST_TIME_GUIDE_KEY = 'vyroniq_first_time_guide_seen_v1';

export interface OnboardingSetupPayload {
  fullName?: string;
  examGoal?: string;
  dailyStudyTargetMinutes?: number;
  preferredWakeTime?: string;
  enabledNavSections?: NavSection[];
}

interface FirstTimeGuideModalProps {
  profile: UserProfile;
  currentPresetModules?: NavSection[];
  onApplySetup: (patch: OnboardingSetupPayload) => void;
  onClose: () => void;
}

type Lang = 'en' | 'hi';

const EXAM_GOALS = ['SSC', 'UPSC', 'JEE / NEET', 'Banking', 'Railways', 'Board / College'] as const;
const STUDY_HOUR_OPTIONS = [4, 6, 8, 10, 12] as const;

export const FirstTimeGuideModal: React.FC<FirstTimeGuideModalProps> = ({
  profile,
  currentPresetModules,
  onApplySetup,
  onClose,
}) => {
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState<Lang>('en');

  const initialName =
    profile.fullName && profile.fullName.trim() !== 'Student' ? profile.fullName : '';
  const [name, setName] = useState(initialName);
  const [examGoal, setExamGoal] = useState(profile.examGoal || '');

  const initialPresetId = useMemo(() => {
    if (!currentPresetModules || currentPresetModules.length === 0) return 'pure_study';
    const currentSet = new Set(currentPresetModules);
    const match = MAIN_MODULE_PRESETS.find(
      (p) =>
        p.modules.length === currentPresetModules.length &&
        p.modules.every((m) => currentSet.has(m))
    );
    return match ? match.id : 'pure_study';
  }, [currentPresetModules]);

  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPresetId);
  const [dailyHours, setDailyHours] = useState<number>(() => {
    const hrs = Math.round((profile.dailyStudyTargetMinutes || 360) / 60);
    return STUDY_HOUR_OPTIONS.includes(hrs as (typeof STUDY_HOUR_OPTIONS)[number])
      ? hrs
      : Math.max(2, Math.min(14, hrs));
  });
  const [wakeTime, setWakeTime] = useState<string>(
    /^\d{2}:\d{2}$/.test(profile.preferredWakeTime || '')
      ? profile.preferredWakeTime
      : '06:00'
  );

  const totalSteps = 4;
  const isLast = step === totalSteps - 1;

  const markSeen = () => {
    try {
      localStorage.setItem(FIRST_TIME_GUIDE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleSkip = () => {
    markSeen();
    onClose();
  };

  const handleFinish = () => {
    const chosenPreset =
      MAIN_MODULE_PRESETS.find((p) => p.id === selectedPresetId) ||
      MAIN_MODULE_PRESETS.find((p) => p.id === 'pure_study');

    const patch: OnboardingSetupPayload = {
      dailyStudyTargetMinutes: Math.max(60, Math.min(14 * 60, dailyHours * 60)),
      preferredWakeTime: /^\d{2}:\d{2}$/.test(wakeTime) ? wakeTime : '06:00',
    };
    const trimmedName = name.trim();
    if (trimmedName) patch.fullName = trimmedName;
    const trimmedGoal = examGoal.trim();
    if (trimmedGoal) patch.examGoal = trimmedGoal;
    if (chosenPreset) patch.enabledNavSections = [...chosenPreset.modules];

    onApplySetup(patch);
    markSeen();
    onClose();
  };

  const copy = {
    skip: lang === 'hi' ? 'छोड़ें' : 'Skip',
    back: lang === 'hi' ? 'पीछे' : 'Back',
    next: lang === 'hi' ? 'आगे बढ़ें' : 'Continue',
    start: lang === 'hi' ? 'पढ़ाई शुरू करें' : 'Start Studying',
    stepLabel:
      lang === 'hi' ? `स्टेप ${step + 1} / ${totalSteps}` : `Step ${step + 1} of ${totalSteps}`,
  };

  const selectedPreset =
    MAIN_MODULE_PRESETS.find((p) => p.id === selectedPresetId) ||
    MAIN_MODULE_PRESETS[1];

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-900/55 dark:bg-[#050607]/92 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to LEARVEXA"
    >
      <div className="w-full sm:max-w-lg max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1012] border border-slate-200 dark:border-white/[0.1] shadow-2xl overflow-hidden mobile-sheet-enter">
        {/* Top Progress & Controls */}
        <div className="px-5 pt-4 pb-3 space-y-3 border-b border-slate-100 dark:border-white/[0.06] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-[#929B9B] font-mono tabular-nums">
              {copy.stepLabel}
            </span>

            <div className="flex items-center gap-2">
              <div
                className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#121719] border border-slate-200 dark:border-white/[0.08]"
                role="group"
                aria-label="Language"
              >
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold transition-colors ${
                    lang === 'en'
                      ? 'bg-[#00D68F] text-[#050607]'
                      : 'text-slate-600 dark:text-[#929B9B]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('hi')}
                  className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold transition-colors ${
                    lang === 'hi'
                      ? 'bg-[#00D68F] text-[#050607]'
                      : 'text-slate-600 dark:text-[#929B9B]'
                  }`}
                >
                  हिन्दी
                </button>
              </div>

              <button
                type="button"
                onClick={handleSkip}
                aria-label={copy.skip}
                className="min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-slate-500 dark:text-[#929B9B] hover:text-slate-900 dark:hover:text-[#F5F7F7] inline-flex items-center gap-1"
              >
                <span>{copy.skip}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Crisp segmented progress bar */}
          <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
            {Array.from({ length: totalSteps }).map((_, idx) => (
              <div
                key={idx}
                className={`h-1 rounded-full transition-colors duration-200 ${
                  idx <= step
                    ? 'bg-[#00D68F]'
                    : 'bg-slate-200 dark:bg-white/[0.1]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Scrollable Step Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* STEP 1: Welcome + Optional Profile */}
          {step === 0 && (
            <div className="space-y-5">
              <div className="text-center space-y-3">
                <div className="mx-auto w-fit rounded-2xl shadow-[0_12px_36px_-10px_rgba(0,214,143,0.45)]">
                  <LearvexaMark size={64} />
                </div>
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-[#F5F7F7]">
                    <span>Welcome to </span>
                    <span className="text-emerald-600 dark:text-[#00D68F]">LEARVEXA</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-[#929B9B]">
                    {lang === 'hi'
                      ? LEARVEXA_BRAND.hindiTagline
                      : LEARVEXA_BRAND.tagline}
                  </p>
                </div>

                {/* Trust Highlights */}
                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  {[
                    lang === 'hi' ? '100% ऑफ़लाइन' : '100% Offline',
                    lang === 'hi' ? 'कोई विज्ञापन नहीं' : 'Zero Ads',
                    lang === 'hi' ? 'अकाउंट की ज़रूरत नहीं' : 'No Account Needed',
                  ].map((label) => (
                    <span
                      key={label}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-[#00D68F] border border-emerald-500/25"
                    >
                      <Check className="w-3 h-3 shrink-0" />
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-[#121719] border border-slate-200 dark:border-white/[0.08] p-4 space-y-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="onboarding-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-[#F5F7F7]"
                  >
                    {lang === 'hi' ? 'आपका नाम (वैकल्पिक)' : 'Your Name (Optional)'}
                  </label>
                  <input
                    id="onboarding-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lang === 'hi' ? 'जैसे: Rahul, Priya...' : 'e.g., Rahul, Priya...'}
                    className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#0D1012] border border-slate-200 dark:border-white/[0.1] px-3.5 text-base sm:text-sm text-slate-900 dark:text-[#F5F7F7] placeholder:text-slate-400 dark:placeholder:text-[#6B7474] focus:outline-none focus:border-[#00D68F]"
                  />
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="onboarding-exam"
                    className="block text-xs font-semibold text-slate-700 dark:text-[#F5F7F7]"
                  >
                    {lang === 'hi' ? 'आप किस चीज़ की तैयारी कर रहे हैं?' : 'Preparing for?'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {EXAM_GOALS.map((g) => {
                      const active = examGoal === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setExamGoal(active ? '' : g)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-[#00D68F]/15 border-[#00D68F] text-emerald-700 dark:text-[#00D68F]'
                              : 'bg-white dark:bg-[#0D1012] border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-[#929B9B] hover:border-slate-300 dark:hover:border-white/[0.2]'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    id="onboarding-exam"
                    type="text"
                    value={examGoal}
                    onChange={(e) => setExamGoal(e.target.value)}
                    placeholder={
                      lang === 'hi' ? 'या अपनी परीक्षा का नाम लिखें...' : 'Or type your exam goal...'
                    }
                    className="w-full min-h-[42px] rounded-xl bg-white dark:bg-[#0D1012] border border-slate-200 dark:border-white/[0.1] px-3.5 text-base sm:text-sm text-slate-900 dark:text-[#F5F7F7] placeholder:text-slate-400 dark:placeholder:text-[#6B7474] focus:outline-none focus:border-[#00D68F]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Choose Clean Setup Preset */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-600 dark:text-[#00D68F] flex items-center justify-center mb-2.5">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F5F7F7]">
                  {lang === 'hi' ? 'अपना इंटरफ़ेस चुनें' : 'Choose Your Workspace'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-[#929B9B]">
                  {lang === 'hi'
                    ? 'साफ़ और डिस्ट्रैक्शन-फ़्री शुरुआत के लिए Pure Study सुझाया गया है। बाद में Settings से सब बदल सकते हैं।'
                    : 'Pure Study keeps things calm and distraction-free. You can switch anytime in Settings.'}
                </p>
              </div>

              <div className="space-y-2.5">
                {MAIN_MODULE_PRESETS.map((preset) => {
                  const active = selectedPresetId === preset.id;
                  const isRecommended = preset.id === 'pure_study';
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedPresetId(preset.id)}
                      className={`w-full text-left rounded-2xl border p-4 transition-colors flex items-start justify-between gap-3 ${
                        active
                          ? 'bg-emerald-500/10 border-[#00D68F]'
                          : 'bg-slate-50 dark:bg-[#121719] border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.2]'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900 dark:text-[#F5F7F7]">
                            {preset.label}
                          </span>
                          {isRecommended && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#00D68F] text-[#050607]">
                              {lang === 'hi' ? 'सुझाव' : 'Recommended'}
                            </span>
                          )}
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#929B9B]">
                            {preset.modules.length} {lang === 'hi' ? 'मॉड्यूल' : 'modules'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-[#929B9B] leading-relaxed">
                          {preset.subtitle}
                        </p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                          active
                            ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                            : 'border-slate-300 dark:border-white/[0.25]'
                        }`}
                      >
                        {active && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: Daily Study Goal & Wake Time */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <div className="w-10 h-10 rounded-xl bg-blue-500/12 border border-blue-500/30 text-blue-600 dark:text-[#438BFF] flex items-center justify-center mb-2.5">
                  <Target className="w-5 h-5" />
                </div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F5F7F7]">
                  {lang === 'hi' ? 'दैनिक लक्ष्य तय करें' : 'Set Your Daily Rhythm'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-[#929B9B]">
                  {lang === 'hi'
                    ? 'आपका Home डैशबोर्ड इसी लक्ष्य के आधार पर रोज़ की प्रगति दिखाएगा।'
                    : 'Your Home dashboard uses this target to track your daily consistency.'}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-[#121719] border border-slate-200 dark:border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-[#F5F7F7]">
                    {lang === 'hi' ? 'रोज़ पढ़ने का लक्ष्य' : 'Daily Study Goal'}
                  </span>
                  <span className="text-sm font-bold font-mono tabular-nums text-emerald-600 dark:text-[#00D68F]">
                    {dailyHours}h / day
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {STUDY_HOUR_OPTIONS.map((hrs) => {
                    const active = dailyHours === hrs;
                    return (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => setDailyHours(hrs)}
                        className={`min-h-[46px] rounded-xl border text-xs sm:text-sm font-bold font-mono tabular-nums transition-colors ${
                          active
                            ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                            : 'bg-white dark:bg-[#0D1012] border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-[#F5F7F7] hover:border-[#00D68F]/50'
                        }`}
                      >
                        {hrs}h
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-[#121719] border border-slate-200 dark:border-white/[0.08] p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#0D1012] border border-slate-200 dark:border-white/[0.08] text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F5F7F7]">
                      {lang === 'hi' ? 'सुबह उठने का समय' : 'Preferred Wake Time'}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-[#929B9B]">
                      {lang === 'hi' ? 'Smart Alarm के लिए' : 'Used for Smart Alarm routines'}
                    </p>
                  </div>
                </div>
                <input
                  type="time"
                  value={wakeTime}
                  onChange={(e) => setWakeTime(e.target.value)}
                  className="min-h-[44px] rounded-xl bg-white dark:bg-[#0D1012] border border-slate-200 dark:border-white/[0.1] px-3 text-base sm:text-sm font-mono font-semibold text-slate-900 dark:text-[#F5F7F7] shrink-0"
                />
              </div>
            </div>
          )}

          {/* STEP 4: Ready Summary */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="text-center space-y-2 pb-1">
                <div className="w-14 h-14 rounded-2xl mx-auto bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-[#00D68F] flex items-center justify-center">
                  <Sparkles className="w-7 h-7" />
                </div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F5F7F7]">
                  {name.trim()
                    ? lang === 'hi'
                      ? `तैयार हैं, ${name.trim()}!`
                      : `You’re all set, ${name.trim()}!`
                    : lang === 'hi'
                    ? 'आप तैयार हैं!'
                    : 'You’re all set!'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-[#929B9B]">
                  {lang === 'hi'
                    ? `${selectedPreset.label} · ${dailyHours}h/दिन${examGoal.trim() ? ` · ${examGoal.trim()}` : ''}`
                    : `${selectedPreset.label} · ${dailyHours}h/day${examGoal.trim() ? ` · ${examGoal.trim()}` : ''}`}
                </p>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    icon: Shield,
                    color: 'text-emerald-600 dark:text-[#00D68F]',
                    title: lang === 'hi' ? 'Focus Lock' : 'Focus Lock',
                    desc:
                      lang === 'hi'
                        ? 'Flexible, Strict व Kiosk लॉक, App Blocker और Hard Mode PIN / Exit Challenge।'
                        : 'Flexible, Strict & Kiosk lock, App Blocker, plus Hard Mode PIN & Exit Challenge.',
                  },
                  {
                    icon: AlarmClock,
                    color: 'text-blue-600 dark:text-[#438BFF]',
                    title: lang === 'hi' ? 'Smart Alarm & Sleep' : 'Smart Alarm & Sleep',
                    desc:
                      lang === 'hi'
                        ? 'Math, Memory, Typing, Shake व QR मिशन, Wake-Up Check और Sleep Sounds।'
                        : 'Math, Memory, Typing, Shake & QR missions, Wake-Up Check & Sleep Sounds.',
                  },
                  {
                    icon: Lock,
                    color: 'text-amber-600 dark:text-amber-300',
                    title: lang === 'hi' ? 'आपकी प्राइवेसी सुरक्षित' : 'Private & Local First',
                    desc:
                      lang === 'hi'
                        ? 'आपका सारा डेटा सिर्फ़ आपके फ़ोन पर सेव रहता है। Settings में गाइड व बैकअप कभी भी देखें।'
                        : 'All data stays strictly on your device. Open Settings anytime for guides, modules & backups.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-2xl bg-slate-50 dark:bg-[#121719] border border-slate-200 dark:border-white/[0.08] p-3.5 flex items-start gap-3"
                    >
                      <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#0D1012] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center shrink-0">
                        <Icon className={`w-4 h-4 ${item.color}`} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F5F7F7]">
                          {item.title}
                        </div>
                        <p className="text-[11px] sm:text-xs text-slate-600 dark:text-[#929B9B] leading-relaxed mt-0.5">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Sticky Actions */}
        <div className="px-5 py-4 border-t border-slate-100 dark:border-white/[0.06] bg-white dark:bg-[#0B0E10] flex items-center gap-2.5 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="min-h-[46px] px-4 rounded-xl bg-slate-100 dark:bg-[#121719] border border-slate-200 dark:border-white/[0.1] text-xs font-semibold text-slate-800 dark:text-[#F5F7F7] inline-flex items-center gap-1.5 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              {copy.back}
            </button>
          )}

          {isLast ? (
            <button
              type="button"
              onClick={handleFinish}
              className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#00D68F] hover:bg-[#00C07F] text-sm font-bold text-[#050607] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>{copy.start}</span>
              <Check className="w-4 h-4 stroke-[2.5]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
              className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#00D68F] hover:bg-[#00C07F] text-sm font-bold text-[#050607] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>{copy.next}</span>
              <ArrowRight className="w-4 h-4 stroke-[2.5]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
