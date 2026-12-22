import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  Mic,
  MicOff,
  Moon,
  Send,
  Volume2,
} from 'lucide-react';
import {
  AppDatabaseState,
  NavSection,
  VitalNotificationCategory,
  VitalNotificationSettings,
} from '../../core/types';
import { isWithinQuietHours } from '../../core/vitalEngine';

interface NotificationsAndVoiceViewProps {
  db: AppDatabaseState;
  onUpdateNotifications: (settings: VitalNotificationSettings) => void;
  onNavigate: (section: NavSection) => void;
}

const NOTIFICATION_CATEGORIES: Array<{
  id: VitalNotificationCategory;
  label: string;
  description: string;
}> = [
  {
    id: 'movement',
    label: 'Movement & Daily Activity',
    description: 'Encourage light walking or stretching when inactive for long periods.',
  },
  {
    id: 'study_break',
    label: 'Study Break & 20-20-20 Eye Rest',
    description: 'Post-Focus Lock and sitting interval posture/eye recovery alerts.',
  },
  {
    id: 'bedtime',
    label: 'Bedtime Wind-Down',
    description: 'Evening wind-down cue aligned with your sleep target.',
  },
  {
    id: 'wakeup',
    label: 'Wake-Up & Morning Routine',
    description: 'Pair Smart Alarm wake-ups with your morning wellness checklist.',
  },
  {
    id: 'yoga',
    label: 'Yoga & Mindful Breathing',
    description: 'Gentle prompt for morning mobility or evening Shavasana.',
  },
  {
    id: 'hydration',
    label: 'Hydration Prompts',
    description: 'Periodic water-intake reminders between study blocks.',
  },
  {
    id: 'weekly_report',
    label: 'Weekly Wellness Summary',
    description: 'Highlight weekly consistency and completed milestones.',
  },
];

interface VoiceCommandRoute {
  label: string;
  hindiLabel: string;
  keywords: string[];
  target: NavSection;
}

const VOICE_COMMANDS: VoiceCommandRoute[] = [
  {
    label: 'Start running tracker',
    hindiLabel: 'रनिंग शुरू करें',
    keywords: ['run', 'running', 'walk', 'gps', 'रनिंग', 'दौड़', 'चलना'],
    target: 'vital-run',
  },
  {
    label: 'Open Yoga Studio',
    hindiLabel: 'योग स्टूडियो खोलें',
    keywords: ['yoga', 'pose', 'stretch', 'studio', 'योग', 'आसन'],
    target: 'vital-studio',
  },
  {
    label: 'Start breathing exercise',
    hindiLabel: 'सांस का अभ्यास शुरू करें',
    keywords: ['breath', 'breathing', 'relax', 'calm', 'सांस', 'प्राणायाम', 'ध्यान'],
    target: 'vital-studio',
  },
  {
    label: "Show today's activity",
    hindiLabel: 'आज की गतिविधि दिखाएं',
    keywords: ['today', 'activity', 'command', 'dashboard', 'आज', 'गतिविधि'],
    target: 'vital-command',
  },
  {
    label: 'Open sleep tracker',
    hindiLabel: 'नींद ट्रैकर खोलें',
    keywords: ['sleep', 'hydration', 'water', 'recovery', 'नींद', 'पानी', 'हाइड्रेशन'],
    target: 'vital-health',
  },
  {
    label: 'Show weekly wellness report',
    hindiLabel: 'साप्ताहिक रिपोर्ट दिखाएं',
    keywords: ['report', 'analytics', 'calendar', 'weekly', 'रिपोर्ट', 'कैलेंडर'],
    target: 'vital-analytics',
  },
  {
    label: 'Open posture & nutrition',
    hindiLabel: 'पोस्चर और पोषण खोलें',
    keywords: ['posture', 'eye', 'nutrition', 'meal', 'food', 'पोस्चर', 'आंख', 'भोजन'],
    target: 'vital-study-care',
  },
];

export const NotificationsAndVoiceView: React.FC<NotificationsAndVoiceViewProps> = ({
  db,
  onUpdateNotifications,
  onNavigate,
}) => {
  const notif = db.vitalPro.settings.notifications;
  const inQuietHours = isWithinQuietHours(
    notif.quietHoursEnabled,
    notif.quietStartHHMM,
    notif.quietEndHHMM
  );

  const [browserPerm, setBrowserPerm] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [notifFeedback, setNotifFeedback] = useState('');

  // Voice control state
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [micPermission, setMicPermission] = useState<string>('unknown');
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('');
  const [manualCommandText, setManualCommandText] = useState('');

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? (window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
            onerror: ((ev: { error: string }) => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
            onerror: ((ev: { error: string }) => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
        }).SpeechRecognition ||
        (window as unknown as {
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
            onerror: ((ev: { error: string }) => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
        }).webkitSpeechRecognition
      : undefined;

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((res) => setMicPermission(res.state))
        .catch(() => setMicPermission('prompt'));
    }
  }, []);

  const handleRequestNotificationPerm = async () => {
    if (typeof Notification === 'undefined') {
      setBrowserPerm('unsupported');
      return;
    }
    const res = await Notification.requestPermission();
    setBrowserPerm(res);
  };

  const handleSendTestAlert = () => {
    if (!notif.enabled) {
      setNotifFeedback('Notifications are currently paused globally.');
      return;
    }
    if (inQuietHours) {
      setNotifFeedback(
        `Suppressed: Active Quiet Hours (${notif.quietStartHHMM} – ${notif.quietEndHHMM}).`
      );
      return;
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('LEARVEXA Health', {
        body: 'Posture & Hydration Check: Stand up, rest eyes for 20s, and take a sip of water.',
      });
      setNotifFeedback('Test notification dispatched via browser Notification API.');
    } else {
      setNotifFeedback(
        'In-app preview: Browser Notification permission is not granted; enable it above for OS notifications.'
      );
    }
  };

  const routeCommandPhrase = (phrase: string) => {
    const clean = phrase.trim().toLowerCase();
    if (!clean) return;
    const match = VOICE_COMMANDS.find((cmd) =>
      cmd.keywords.some((kw) => clean.includes(kw.toLowerCase()))
    );
    if (match) {
      setVoiceStatus(`Matched "${match.label}" — opening module...`);
      setTimeout(() => onNavigate(match.target), 350);
    } else {
      setVoiceStatus(
        `No matching route for "${phrase}". Try saying "Start running tracker", "Open Yoga Studio", or "नींद ट्रैकर खोलें".`
      );
    }
  };

  const handleStartVoiceRecognition = async () => {
    if (!SpeechRecognitionCtor) {
      setVoiceStatus(
        'Web Speech Recognition is not supported by this browser. Use the quick touch commands or text tester below.'
      );
      return;
    }

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        setMicPermission('granted');
      }
    } catch {
      setMicPermission('denied');
      setVoiceStatus('Microphone permission denied. Use quick touch controls below.');
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = voiceLang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setIsListening(true);
    setVoiceStatus(
      voiceLang === 'hi-IN'
        ? 'Listening (Hindi / Hinglish)... Speak a command.'
        : 'Listening (English)... Speak a command.'
    );

    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      setTranscript(spoken);
      routeCommandPhrase(spoken);
    };

    recognition.onerror = (event) => {
      setVoiceStatus(`Speech recognition error: ${event.error}. Use touch commands below.`);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceStatus('Unable to start microphone recognition in this context.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="border-b border-slate-200 dark:border-slate-800/80 pb-5">
        <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
          Smart Notifications &amp; Bilingual Voice Control
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Customize quiet-hours-aware study &amp; wellness alerts and navigate hands-free in English or Hindi.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* ADVANCED NOTIFICATION CENTER */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {notif.enabled ? (
                <Bell className="w-5 h-5 text-cyan-500" />
              ) : (
                <BellOff className="w-5 h-5 text-slate-400" />
              )}
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Wellness Notification Center
              </h2>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>{notif.enabled ? 'Enabled' : 'Paused'}</span>
              <input
                type="checkbox"
                checked={notif.enabled}
                onChange={(e) =>
                  onUpdateNotifications({ ...notif, enabled: e.target.checked })
                }
                className="accent-cyan-500"
              />
            </label>
          </div>

          {/* Quiet Hours & Frequency */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                <Moon className="w-4 h-4 text-blue-500" />
                Quiet Hours (Exam / Night Silence)
              </div>
              <input
                type="checkbox"
                checked={notif.quietHoursEnabled}
                onChange={(e) =>
                  onUpdateNotifications({
                    ...notif,
                    quietHoursEnabled: e.target.checked,
                  })
                }
                className="accent-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Start Quiet Hours
                </label>
                <input
                  type="time"
                  value={notif.quietStartHHMM}
                  onChange={(e) =>
                    onUpdateNotifications({ ...notif, quietStartHHMM: e.target.value })
                  }
                  className="w-full min-h-[36px] rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 px-2.5 font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  End Quiet Hours
                </label>
                <input
                  type="time"
                  value={notif.quietEndHHMM}
                  onChange={(e) =>
                    onUpdateNotifications({ ...notif, quietEndHHMM: e.target.value })
                  }
                  className="w-full min-h-[36px] rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 px-2.5 font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                Reminder Frequency: Every{' '}
                <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-400">
                  {notif.reminderFrequencyMinutes} mins
                </span>
              </label>
              <input
                type="range"
                min={20}
                max={180}
                step={10}
                value={notif.reminderFrequencyMinutes}
                onChange={(e) =>
                  onUpdateNotifications({
                    ...notif,
                    reminderFrequencyMinutes: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-500"
              />
            </div>

            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Current Status:{' '}
              {inQuietHours ? 'Quiet Hours Active (alerts muted)' : 'Active Window'} · Browser
              Permission: {browserPerm}
            </p>
          </div>

          {/* 7 Category Toggles */}
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
            {NOTIFICATION_CATEGORIES.map((cat) => (
              <label
                key={cat.id}
                className="py-2.5 flex items-start justify-between gap-3 cursor-pointer"
              >
                <div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {cat.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {cat.description}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={notif.categories[cat.id]}
                  onChange={(e) =>
                    onUpdateNotifications({
                      ...notif,
                      categories: {
                        ...notif.categories,
                        [cat.id]: e.target.checked,
                      },
                    })
                  }
                  className="mt-1 accent-cyan-500"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {browserPerm !== 'granted' && browserPerm !== 'unsupported' && (
              <button
                type="button"
                onClick={handleRequestNotificationPerm}
                className="min-h-[38px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Enable Browser Alerts
              </button>
            )}
            <button
              type="button"
              onClick={handleSendTestAlert}
              className="min-h-[38px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5" /> Test Wellness Alert
            </button>
          </div>
          {notifFeedback && (
            <p className="text-xs text-cyan-600 dark:text-cyan-400">{notifFeedback}</p>
          )}
        </div>

        {/* HINDI & ENGLISH VOICE CONTROL */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {SpeechRecognitionCtor ? (
                  <Mic className="w-5 h-5 text-cyan-500" />
                ) : (
                  <MicOff className="w-5 h-5 text-amber-400" />
                )}
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Voice Control (English &amp; Hindi)
                </h2>
              </div>

              <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setVoiceLang('en-IN')}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    voiceLang === 'en-IN'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceLang('hi-IN')}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    voiceLang === 'hi-IN'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  हिन्दी (Hindi)
                </button>
              </div>
            </div>

            {!SpeechRecognitionCtor && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  Web Speech API is unavailable in this browser/webview runtime. Use the typed command runner or touch shortcuts below for full control.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleStartVoiceRecognition}
                disabled={isListening}
                className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                <Mic className="w-4 h-4" />
                {isListening ? 'Listening...' : 'Speak Voice Command'}
              </button>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Mic status: {micPermission}
              </span>
            </div>

            {transcript && (
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-3 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Heard: </span>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  “{transcript}”
                </span>
              </div>
            )}

            {voiceStatus && (
              <div className="flex items-center gap-2 text-xs text-cyan-600 dark:text-cyan-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{voiceStatus}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                routeCommandPhrase(manualCommandText);
              }}
              className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/80"
            >
              <input
                type="text"
                value={manualCommandText}
                onChange={(e) => setManualCommandText(e.target.value)}
                placeholder='Type command e.g. "Open Yoga Studio" or "योग"'
                className="flex-1 min-h-[38px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" /> Run
              </button>
            </form>
          </div>

          {/* Clickable Touch Fallback Commands */}
          <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Supported Commands &amp; Touch Fallback
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {VOICE_COMMANDS.map((cmd) => (
                <button
                  key={cmd.label}
                  type="button"
                  onClick={() => onNavigate(cmd.target)}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-left hover:border-cyan-500/60 transition-colors"
                >
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    “{cmd.label}”
                  </div>
                  <div className="text-[11px] text-cyan-600 dark:text-cyan-400 mt-0.5">
                    “{cmd.hindiLabel}”
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
