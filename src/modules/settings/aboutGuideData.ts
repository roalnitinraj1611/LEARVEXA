import React from 'react';
import {
  AlarmClock,
  BarChart3,
  BookOpen,
  Briefcase,
  Calculator,
  Calendar,
  CheckSquare,
  HeartPulse,
  LayoutDashboard,
  ListChecks,
  ScanLine,
  Settings,
  Shield,
  UserCheck,
  Zap,
} from 'lucide-react';

export type GuideLang = 'hi' | 'en';
export type GuideGroupId = 'all' | 'overview' | 'daily' | 'practice' | 'library' | 'wellbeing';

export interface GuideLocalizedText {
  hi: string;
  en: string;
}

export interface ModuleGuideEntry {
  id: string;
  number: string;
  group: Exclude<GuideGroupId, 'all'>;
  icon: React.FC<{ className?: string }>;
  title: GuideLocalizedText;
  subtitle: GuideLocalizedText;
  highlights: { hi: string[]; en: string[] };
  whatItDoes: GuideLocalizedText;
  howToOpen: GuideLocalizedText;
  steps: { hi: string[]; en: string[] };
  buttons: Array<{ name: GuideLocalizedText; action: GuideLocalizedText }>;
  dataManagement: GuideLocalizedText;
  permissions: GuideLocalizedText;
  troubleshooting: GuideLocalizedText;
}

export const GUIDE_GROUPS: Array<{
  id: GuideGroupId;
  label: GuideLocalizedText;
}> = [
  { id: 'all', label: { hi: 'सभी मॉड्यूल', en: 'All Modules' } },
  { id: 'daily', label: { hi: 'डेली स्टडी', en: 'Daily Study' } },
  { id: 'practice', label: { hi: 'प्रैक्टिस व मैथ', en: 'Practice & Math' } },
  { id: 'library', label: { hi: 'लाइब्रेरी व टूल्स', en: 'Library & Tools' } },
  { id: 'wellbeing', label: { hi: 'हेल्थ व ऐप', en: 'Wellness & App' } },
];

export const GROUP_NAMES: Record<Exclude<GuideGroupId, 'all'>, GuideLocalizedText> = {
  overview: { hi: 'ओवरव्यू', en: 'Overview' },
  daily: { hi: 'डेली स्टडी', en: 'Daily Study' },
  practice: { hi: 'प्रैक्टिस व मैथ', en: 'Practice & Math' },
  library: { hi: 'लाइब्रेरी व टूल्स', en: 'Library & Tools' },
  wellbeing: { hi: 'हेल्थ व ऐप', en: 'Wellness & App' },
};

export const MODULE_GUIDES: ModuleGuideEntry[] = [
  {
    id: 'home',
    number: '01',
    group: 'overview',
    icon: LayoutDashboard,
    title: { hi: 'Home Dashboard', en: 'Home Dashboard' },
    subtitle: {
      hi: 'दैनिक कंट्रोल सेंटर',
      en: 'Daily control center',
    },
    highlights: {
      hi: [
        'लाइव घड़ी, तारीख और आज की पढ़ाई प्रगति',
        '1-टैप Quick Tools (15 संतुलित शॉर्टकट)',
        'Calc Speed Master व Exam Countdown कार्ड',
        'Arrange Cards से अपनी पसंद का क्रम सेट करें',
      ],
      en: [
        'Live clock, date, and daily study goal progress',
        '1-tap Quick Tools grid (3 clean rows of 5)',
        'Calc Speed Master & Exam Countdown summary cards',
        'Arrange Cards to reorder your dashboard layout',
      ],
    },
    whatItDoes: {
      hi: 'यह LEARVEXA का मुख्य डैशबोर्ड है जहाँ आपका Study Goal, Library Attendance, Study Plan प्रगति, Timetable, Smart Alarm, Exam Countdown, Calculation Speed Master स्ट्रीक, Health सार और Quick Tools एक ही स्क्रीन पर मिलते हैं।',
      en: 'The central hub of LEARVEXA bringing together your daily Study Goal, Library Attendance, Study Plan progress, Timetable, Smart Alarm, Exam Countdown, Calculation Speed Master streak, Health overview, and Quick Tools.',
    },
    howToOpen: {
      hi: 'ऐप खोलने पर सीधे यही स्क्रीन खुलती है, या नेविगेशन में "Home" पर क्लिक करें।',
      en: 'Opens automatically on launch, or tap "Home" in the sidebar (desktop) or bottom bar (mobile).',
    },
    steps: {
      hi: [
        'ऊपर अपना नाम, लाइव समय और आज की दैनिक प्रगति देखें।',
        'Library Attendance कार्ड से सीधे Check-In या Check-Out करें।',
        'Quick Tools से किसी भी मॉड्यूल (Speed Math, Scanner, Shortcuts आदि) को 1 टैप में खोलें।',
        'Arrange Cards से कार्ड का क्रम ऊपर-नीचे कर अपनी दिनचर्या के हिसाब से सजाएँ।',
      ],
      en: [
        'Check your greeting, live time, and daily study progress at the top.',
        'Check in or check out directly from the Library Attendance card.',
        'Jump into any module in one tap using the Quick Tools grid.',
        'Use Arrange Cards to reorder sections to match your routine.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Quick Start Focus', en: 'Quick Start Focus' },
        action: {
          hi: 'तुरंत Focus Lock सेशन शुरू करने के लिए सीधे Focus स्क्रीन खोलता है।',
          en: 'Opens Focus Lock directly to start a study session immediately.',
        },
      },
      {
        name: { hi: 'Arrange Cards', en: 'Arrange Cards' },
        action: {
          hi: 'डैशबोर्ड कार्ड्स का क्रम बदलने और सेव करने देता है।',
          en: 'Reorders dashboard cards and saves your preferred layout.',
        },
      },
    ],
    dataManagement: {
      hi: 'डैशबोर्ड में कोई अलग डेटाबेस नहीं है—यह सीधे अन्य मॉड्यूल का वास्तविक डेटा दिखाता है और कार्ड क्रम आपके डिवाइस पर सेव रहता है।',
      en: 'Displays live records from each module with no synthetic stats. Your card order saves locally on your device.',
    },
    permissions: {
      hi: 'किसी विशेष परमिशन की आवश्यकता नहीं। पूरी तरह ऑफ़लाइन काम करता है।',
      en: 'Requires no special permissions. Works completely offline.',
    },
    troubleshooting: {
      hi: 'यदि कोई कार्ड होम पर न दिखे, तो Settings → Overview → App & Health Modules में चेक करें कि वह मॉड्यूल ऑन है।',
      en: 'If a card or shortcut is hidden, check Settings → Overview → App & Health Modules to ensure it is enabled.',
    },
  },
  {
    id: 'focus',
    number: '02',
    group: 'daily',
    icon: Shield,
    title: { hi: 'Focus Lock', en: 'Focus Lock' },
    subtitle: {
      hi: 'ध्यान भटकने से बचाव और स्टडी लॉक',
      en: 'Distraction-free locked study timer',
    },
    highlights: {
      hi: [
        '3 मोड: Flexible, Strict Lock [PRO] (पूरा DND) व Kiosk Lock [PRO] (कॉल्स अलाउ) + Screen Pinning गाइड',
        'Hard Focus Security [PRO]: 4–6 अंकों का PIN, Exit Challenge (No-Paste Phrase / 3 Math / QR) व Android Anti-Bypass Guard',
        'सिंगल गोल Orientation बटन (Portrait / Landscape / Auto), HH:MM:SS लंबा टाइमर (60m+) व Quick Presets',
        '9 Ambient Sounds, 4 Completion Alerts, ऑफ़लाइन/कस्टम वॉलपेपर, Rain Effect ON/OFF व App Blocker [PRO]',
      ],
      en: [
        '3 modes: Flexible, Strict Lock [PRO] (full DND) & Kiosk Lock [PRO] (calls allowed) + Screen Pinning guide',
        'Hard Focus Security [PRO]: 4–6 digit PIN, Exit Challenge (No-Paste Phrase / 3 Math / QR) & Android Anti-Bypass Guard',
        'Single circular orientation button (Portrait / Landscape / Auto), HH:MM:SS timer (60m+) & Quick Presets',
        '9 Ambient Sounds, 4 Completion Alerts, offline/custom wallpapers, Rain Effect ON/OFF & App Blocker [PRO]',
      ],
    },
    whatItDoes: {
      hi: 'पढ़ाई के दौरान ध्यान भटकने से बचाने के लिए वॉल-क्लॉक आधारित स्टडी लॉक स्क्रीन देता है। Settings → Study & Focus → Hard Focus Security से आप PIN, Exit Challenge और Android Anti-Bypass Guard भी चालू कर सकते हैं। Android पर Screen Pinning, DND या App Blocker से पहले सरल भाषा में कारण बताया जाता है।',
      en: 'Locks your workspace into a calm, wall-clock accurate study timer. Under Settings → Study & Focus → Hard Focus Security, you can enable a custom PIN, Exit Challenge, and Android Anti-Bypass Guard. On Android, a plain-language guide explains Screen Pinning, DND, or App Blocker before any system prompt.',
    },
    howToOpen: {
      hi: 'साइडबार या मोबाइल बॉटम बार में "Focus Lock" चुनें। Hard Focus Security के लिए Settings → Study & Focus → Hard Focus Security खोलें।',
      en: 'Select "Focus Lock" from the sidebar or mobile bottom bar. Configure extra lock rules under Settings → Study & Focus → Hard Focus Security.',
    },
    steps: {
      hi: [
        'Focus टैब में विषय, टारगेट और मोड (Flexible / Strict Lock / Kiosk Lock) चुनें।',
        'Quick Preset, अवधि चिप्स (+30m–3h) या Custom Start–End टाइम सेट करें (60m+ सेशन में HH:MM:SS फ़ॉर्मेट दिखता है)।',
        'लॉक स्क्रीन पर एक गोल Orientation बटन से Portrait / Landscape / Auto तुरंत बदलें (वॉलपेपर ऑप्टिमाइज़ेशन के साथ)।',
        'लॉक के दौरान PDFs, Notes, Calculator या Timed Emergency Break उपयोग करें — वॉलपेपर और Rain Effect बैकग्राउंड में बने रहते हैं।',
        'Strict/Kiosk से समय से पहले निकलने के लिए cooldown के बाद सेट किया गया Hard Mode PIN और Exit Challenge (No-Paste Phrase / 3 Math / QR Scan) पूरा करें।',
        'सेशन खत्म होने पर अनपिन करने के लिए Back + Recents एक साथ दबाएँ (या gesture में नीचे से स्वाइप कर होल्ड करें)।',
      ],
      en: [
        'In the Focus tab, choose your subject, target, and mode (Flexible / Strict Lock / Kiosk Lock).',
        'Set duration via Quick Presets, chips (+30m–3h), or a Custom Start–End window (sessions 60m+ display HH:MM:SS).',
        'Use the single circular orientation button on the lock screen to switch Portrait / Landscape / Auto instantly with optimized wallpapers.',
        'While locked, open PDFs, Notes, Calculator, or Timed Emergency Break — your wallpaper and Rain Effect stay smoothly mounted.',
        'To abort Strict/Kiosk early, complete the cooldown plus your configured Hard Mode PIN and Exit Challenge (No-Paste Phrase / 3 Math / QR Scan).',
        'To unpin after finishing or exiting, hold Back + Recents together (or swipe up and hold on gesture navigation).',
      ],
    },
    buttons: [
      {
        name: { hi: 'Start Focus', en: 'Start Focus' },
        action: {
          hi: 'टाइमर शुरू कर फुलस्क्रीन स्टडी लॉक खोलता है और ज़रूरी होने पर पहले आसान गाइड दिखाता है।',
          en: 'Starts the wall-clock session and shows a clear guide before any Android system prompt.',
        },
      },
      {
        name: { hi: 'Hard Focus Security', en: 'Hard Focus Security' },
        action: {
          hi: 'कस्टम 4–6 अंकों का PIN (डिवाइस पर hashed सेव), Exit Challenge (Phrase / Math / QR) और Anti-Bypass Guard सेट करता है।',
          en: 'Configures your hashed 4–6 digit PIN, Exit Challenge (Phrase / Math / QR), and Android Anti-Bypass Guard.',
        },
      },
      {
        name: { hi: 'Orientation Toggle (गोल बटन)', en: 'Orientation Toggle (Circle)' },
        action: {
          hi: 'एक ही छोटे गोल बटन से Portrait, Landscape और Auto के बीच तुरंत स्क्रीन घुमाता है।',
          en: 'Switches Portrait, Landscape, and Auto orientation cleanly from one compact circular button.',
        },
      },
      {
        name: { hi: 'PDFs / Notes / Calculator', en: 'PDFs / Notes / Calculator' },
        action: {
          hi: 'लॉक तोड़े बिना अंदर ही नोट्स, PDF और कैलकुलेटर खोलने देता है।',
          en: 'Access PDFs, quick notes, and Calculator inside the lock without interrupting focus.',
        },
      },
    ],
    dataManagement: {
      hi: 'सभी सेशन, वॉल्यूम पसंद (बंद करने पर भी सेव) और Hard Mode PIN (hashed रूप में) लोकली सेव होते हैं। App Blocker अनइंस्टॉल हुए ऐप्स को अपने-आप सूची से साफ कर देता है।',
      en: 'Sessions, volume settings (saved cleanly on exit), and your hashed Hard Mode PIN stay stored locally. App Blocker automatically prunes uninstalled packages.',
    },
    permissions: {
      hi: 'Strict व Kiosk में Android Screen Pinning और DND (Kiosk में कॉल्स व मैसेज अलाउ) उपयोग होता है; सेशन खत्म होते ही DND लौट आता है। Anti-Bypass Guard (Accessibility) वैकल्पिक है — सक्रिय फोकस सेशन में Settings, Play Store व Package Installer को अस्थायी रोकता है और pause/end पर तुरंत हटा देता है।',
      en: 'Strict and Kiosk use Screen Pinning and DND (calls & messages allowed in Kiosk); DND restores automatically on finish. Optional Anti-Bypass Guard (Accessibility) temporarily blocks Settings, Play Store, and Package Installer during active sessions and lifts immediately on pause/end.',
    },
    troubleshooting: {
      hi: 'Dark Mode में Paused रिंग साफ़ दिखती है। Screen Pinning पर Don’t Allow चुनने पर भी टाइमर चलता रहेगा; अनपिन करने के लिए Back + Recents (या swipe up & hold) इस्तेमाल करें।',
      en: 'The Paused progress ring renders crisply in dark mode. Tapping Don’t Allow on Screen Pinning still keeps your timer running; unpin anytime with Back + Recents (or swipe up & hold).',
    },
  },
  {
    id: 'study-plan',
    number: '03',
    group: 'daily',
    icon: ListChecks,
    title: { hi: 'Study Plan Master', en: 'Study Plan Master' },
    subtitle: {
      hi: 'डे-वाइज़ परीक्षा प्लानर और PDF एक्सपोर्ट',
      en: 'Day-by-day syllabus planner & PDF export',
    },
    highlights: {
      hi: [
        'एग्ज़ाम गोल के अनुसार मल्टी-डे प्लान जनरेशन',
        'दैनिक टास्क, रिवीज़न स्लॉट व प्रोग्रेस ट्रैकिंग',
        'साफ़ A4 Study Plan PDF डाउनलोड',
        'पूर्ण ऑफ़लाइन एडिटिंग और सेविंग',
      ],
      en: [
        'Multi-day study roadmap builder by exam goal',
        'Daily tasks, revision slots & completion percentage',
        'Exportable branded A4 LEARVEXA PDF schedule',
        '100% offline editing and persistence',
      ],
    },
    whatItDoes: {
      hi: 'अपनी परीक्षा और उपलब्ध दिनों के अनुसार संरचित डे-वाइज़ पढ़ाई प्लान बनाने, दैनिक टास्क ट्रैक करने और उसे प्रिंटेबल PDF के रूप में डाउनलोड करने की सुविधा देता है।',
      en: 'Helps structure your entire syllabus into achievable daily tasks, track completion rate across subjects, and export a clean printable PDF plan.',
    },
    howToOpen: {
      hi: 'मेनू में "Study Plan Master" या मोबाइल बॉटम बार में "Plan" चुनें।',
      en: 'Choose "Study Plan Master" in the menu or "Plan" on the mobile bottom bar.',
    },
    steps: {
      hi: [
        'परीक्षा का नाम, कुल दिन, दैनिक घंटे और विषय दर्ज करें।',
        'Generate Plan से डे-वाइज़ शेड्यूल तैयार करें।',
        'हर दिन के पूरे हुए टास्क को चेक कर रियल-टाइम प्रगति देखें।',
        'Export PDF दबाकर ऑफ़लाइन प्रिंट के लिए A4 प्लान सेव करें।',
      ],
      en: [
        'Enter your exam goal, number of days, daily study hours, and subjects.',
        'Generate your structured day-by-day roadmap.',
        'Check off tasks daily to track live progress and remaining targets.',
        'Tap Export PDF to download a clean printable A4 copy.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Generate Plan', en: 'Generate Plan' },
        action: {
          hi: 'विषय और समय के अनुसार दैनिक टास्क बनाता है।',
          en: 'Builds daily tasks balanced across your subjects and days.',
        },
      },
      {
        name: { hi: 'Export PDF', en: 'Export PDF' },
        action: {
          hi: 'LEARVEXA हेडर के साथ A4 PDF डाउनलोड करता है।',
          en: 'Downloads a formatted A4 PDF schedule locally.',
        },
      },
    ],
    dataManagement: {
      hi: 'आपका प्लान और सभी टिक किए गए टास्क आपके डिवाइस पर ऑटो-सेव रहते हैं।',
      en: 'All plans and task completions auto-save locally on your device.',
    },
    permissions: {
      hi: 'कोई विशेष परमिशन आवश्यक नहीं। PDF डिवाइस में ही बनता है।',
      en: 'No permissions required. PDF generation runs entirely on-device.',
    },
    troubleshooting: {
      hi: 'यदि PDF डाउनलोड न हो, तो ब्राउज़र के डाउनलोड ब्लॉकर या पॉपअप सेटिंग को चेक करें।',
      en: 'If PDF download does not start, allow downloads in your browser settings.',
    },
  },
  {
    id: 'attendance',
    number: '04',
    group: 'daily',
    icon: UserCheck,
    title: { hi: 'Library Attendance', en: 'Library Attendance' },
    subtitle: {
      hi: 'चेक-इन, चेक-आउट और मासिक घंटे',
      en: 'Check-in timer, duration tiers & CSV export',
    },
    highlights: {
      hi: [
        '1-टैप लाइव चेक-इन और चेक-आउट टाइमर',
        'कस्टमाइज़ेबल घंटे की श्रेणियाँ (Half/Full Day आदि)',
        'मासिक कुल दिन व घंटे का सटीक हिसाब',
        'CSV रिपोर्ट डाउनलोड और छूटे हुए एग्ज़िट की सुधार सुविधा',
      ],
      en: [
        '1-tap live check-in & check-out session timer',
        'Customizable duration tier thresholds & labels',
        'Accurate monthly present days and study hours',
        'CSV export & honest unclosed-exit recovery',
      ],
    },
    whatItDoes: {
      hi: 'लाइब्रेरी या स्टडी रूम में बिताए गए वास्तविक समय को सेकंड-दर-सेकंड ट्रैक करता है। कभी भी नकली एग्ज़िट समय नहीं बनाता—यदि एग्ज़िट छूट जाए तो आपको खुद सुधारने को कहता है।',
      en: 'Tracks real library check-in and check-out times accurately. Never invents exit timestamps—if you forget to check out, it prompts you to enter the confirmed time.',
    },
    howToOpen: {
      hi: 'नेविगेशन में "Library Attendance" या मोबाइल बॉटम बार में "Attend" चुनें।',
      en: 'Open "Library Attendance" from the menu or tap "Attend" on the mobile bottom bar.',
    },
    steps: {
      hi: [
        'लाइब्रेरी पहुँचते ही Check-In दबाएँ; लाइव समय शुरू हो जाएगा।',
        'निकलते समय Check-Out दबाएँ ताकि सटीक अवधि सेव हो।',
        'मासिक कैलेंडर और रिकॉर्ड सूची में अपनी उपस्थिति देखें।',
        'ज़रूरत हो तो Export CSV से रिकॉर्ड फाइल डाउनलोड करें।',
      ],
      en: [
        'Tap Check-In upon arriving to start the live timer.',
        'Tap Check-Out when leaving to record exact duration.',
        'Review monthly days present, total hours, and tiers.',
        'Export your attendance log anytime as a CSV file.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Check-In / Check-Out', en: 'Check-In / Check-Out' },
        action: {
          hi: 'दैनिक उपस्थिति समय शुरू या समाप्त करता है।',
          en: 'Starts or finishes today’s live attendance session.',
        },
      },
      {
        name: { hi: 'Export CSV', en: 'Export CSV' },
        action: {
          hi: 'स्प्रेडशीट के लिए अटेंडेंस रिपोर्ट डाउनलोड करता है।',
          en: 'Downloads your attendance history as a CSV spreadsheet.',
        },
      },
    ],
    dataManagement: {
      hi: 'सभी रिकॉर्ड लोकल स्टोरेज में रहते हैं। आप Settings → Attendance Tiers में घंटे की सीमा बदल सकते हैं।',
      en: 'All logs save locally. Customize hour thresholds anytime inside Settings.',
    },
    permissions: {
      hi: 'कोई GPS या बैकग्राउंड परमिशन आवश्यक नहीं।',
      en: 'No GPS or background permissions required.',
    },
    troubleshooting: {
      hi: 'पिछले दिन का चेक-आउट छूटने पर ऊपर पीला अलर्ट दिखेगा—अपना सही समय डालकर सेव करें।',
      en: 'If yesterday’s exit was missed, enter your confirmed exit time in the recovery banner.',
    },
  },
  {
    id: 'timetable',
    number: '05',
    group: 'daily',
    icon: Calendar,
    title: { hi: 'Timetable', en: 'Timetable' },
    subtitle: {
      hi: 'साप्ताहिक पढ़ाई और ऑटो-लॉक स्लॉट',
      en: 'Weekly routine & auto-lock blocks',
    },
    highlights: {
      hi: [
        'दिन के अनुसार साफ़ टाइम स्लॉट्स',
        'Focus Lock के साथ Auto-Lock इंटीग्रेशन',
        'ब्रेक टाइम के अनुसार Health टिप्स',
        'आसान Add, Edit और Status अपडेट',
      ],
      en: [
        'Clean day-wise study blocks & subjects',
        'Direct Auto-Lock integration with Focus Lock',
        'Helpful break & posture tips synced with Health',
        'Quick add, edit, mark done, or remove entries',
      ],
    },
    whatItDoes: {
      hi: 'हफ्ते के हर दिन के लिए कक्षा, सेल्फ-स्टडी और रिवीज़न ब्लॉक प्लान करने की सुविधा देता है। किसी भी स्लॉट पर "Auto-Lock Focus" चालू किया जा सकता है।',
      en: 'Organizes your weekly classes, self-study blocks, and revision slots with optional automatic Focus Lock triggering.',
    },
    howToOpen: {
      hi: 'मेनू के Daily Study सेक्शन में "Timetable" पर क्लिक करें।',
      en: 'Open "Timetable" under Daily Study in the navigation menu.',
    },
    steps: {
      hi: [
        'दिन चुनें (Mon–Sun) और Add Slot दबाएँ।',
        'विषय, समय सीमा, स्टडी टारगेट और ब्रेक मिनट भरें।',
        'स्वचालित ध्यान लॉक के लिए "Auto-Lock Focus" टिक करें।',
        'पूरा होने पर स्लॉट को Completed मार्क करें।',
      ],
      en: [
        'Pick a weekday (Mon–Sun) and tap Add Slot.',
        'Set subject, start/end time, study target, and break minutes.',
        'Optionally check "Auto-Lock Focus" for hands-free start.',
        'Mark entries complete as you finish each session.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Add Slot', en: 'Add Slot' },
        action: {
          hi: 'नया टाइमटेबल ब्लॉक जोड़ने का फॉर्म खोलता है।',
          en: 'Opens the form to schedule a new study block.',
        },
      },
      {
        name: { hi: 'Auto-Lock Focus', en: 'Auto-Lock Focus' },
        action: {
          hi: 'समय होने पर Focus Lock स्वतः शुरू करने का विकल्प।',
          en: 'Automatically launches Focus Lock when that slot begins.',
        },
      },
    ],
    dataManagement: {
      hi: 'सभी टाइमटेबल स्लॉट डिवाइस पर ऑफ़लाइन सेव रहते हैं।',
      en: 'All timetable entries persist locally offline.',
    },
    permissions: {
      hi: 'रिमाइंडर अलर्ट के लिए ब्राउज़र Notification परमिशन वैकल्पिक है।',
      en: 'Browser notification permission is optional for upcoming class reminders.',
    },
    troubleshooting: {
      hi: 'Auto-Lock काम करने के लिए ऐप टैब खुला रखें (ब्राउज़र बैकग्राउंड में चलने पर टैब रोक सकता है)।',
      en: 'Keep the app tab open for web Auto-Lock reminders to trigger on time.',
    },
  },
  {
    id: 'alarm',
    number: '06',
    group: 'daily',
    icon: AlarmClock,
    title: { hi: 'Smart Alarm & Sleep', en: 'Smart Alarm & Sleep' },
    subtitle: {
      hi: 'मिशन्स, Power Nap, Sleep Cycles और Auto-Focus',
      en: 'Wake missions, Power Nap, Sleep Cycles & Auto-Focus',
    },
    highlights: {
      hi: [
        'Math, Memory [PRO] (सही mismatch error मैसेज सहित), Typing, Shake व QR [PRO] वेक-अप मिशन (मिशन बंद होने पर सीधा डिसमिस)',
        'Play/Preview केवल टोन सुनने के लिए — आपका सेलेक्ट किया हुआ रिंगटोन नहीं बदलता; सभी 17 built-in व Custom टोन लॉक-स्क्रीन पर वही बजते हैं',
        'Power Nap, Sleep Cycles (डिफ़ॉल्ट रिंगटोन के साथ) व टैब बदलने पर भी जारी रहने वाला Sleep Sounds [PRO] auto-stop टाइमर',
        'Wake-Up Check [PRO] अब Android exact alarm से स्क्रीन बंद होने पर भी समय पर बजता है + Morning Brief व Auto-Focus',
      ],
      en: [
        'Math, Memory [PRO] (with visible mismatch error), Typing, Shake & QR [PRO] wake missions (respects Challenges OFF)',
        'Play/Preview only auditions the sound without changing your selection; all 17 built-in & custom tones match on lock-screen',
        'Power Nap, Sleep Cycles (respects your default ringtone) & persistent Sleep Sounds [PRO] auto-stop timer across tabs',
        'Wake-Up Check [PRO] scheduled with native Android exact alarms (rings screen-off/background) + Morning Brief & Auto-Focus',
      ],
    },
    whatItDoes: {
      hi: 'ओवरस्लीपिंग रोकने के लिए सख्त स्मार्ट अलार्म, पावर नैप, स्लीप साइकल कैलकुलेटर, ऑफ़लाइन स्लीप साउंड्स और उठते ही सीधे फोकस स्टडी शुरू करने वाला सिस्टम।',
      en: 'Complete wake-up and sleep toolkit combining anti-oversleep missions, snooze limits, wake-up checks, power naps, 90-minute sleep cycles, offline ambient sounds, and instant post-alarm focus launch.',
    },
    howToOpen: {
      hi: 'Daily Study सेक्शन में "Smart Alarm" चुनें।',
      en: 'Select "Smart Alarm" under Daily Study in the navigation menu.',
    },
    steps: {
      hi: [
        'Add Alarm दबाकर समय, लेबल, दिन और रिंगटोन चुनें (Play/Preview सिर्फ़ सुनने के लिए है — टोन बदलने के लिए उस पर टैप/सेलेक्ट करें)।',
        'Generate QR दबाकर अपना यूनिक LEARVEXA-QR डाउनलोड व प्रिंट करें और स्टडी डेस्क पर लगाएँ।',
        'एक ही टोन सभी अलार्म पर लगाने के लिए "Apply to All Alarms" दबाएँ — custom ऑडियो फ़ाइल अपने-आप चेक/सिंक हो जाती है।',
        'Sleep Sounds का auto-stop टाइमर सेट करने के बाद दूसरा टैब खोलने पर भी टाइमर समय से साउंड बंद करता है।',
        'अलार्म बंद होने पर अगर Wake-Up Check ऑन है, तो स्क्रीन बंद होने पर भी exact alarm से समय पर चेक अलार्म बजेगा।',
      ],
      en: [
        'Tap Add Alarm to set time, label, repeat days, and ringtone (Play/Preview only auditions — tap to select a tone).',
        'Generate and print a unique LEARVEXA-QR to place at your study desk.',
        'Use "Apply to All Alarms" to share one tone across alarms — custom audio is checked and synced automatically.',
        'Sleep Sound auto-stop timers keep running smoothly even when you switch to another tab.',
        'If Wake-Up Check is enabled, it triggers reliably via native Android exact alarms even with the screen off.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Generate QR', en: 'Generate QR' },
        action: {
          hi: 'नया सुरक्षित LEARVEXA-QR टोकन बनाकर PNG डाउनलोड कराता है।',
          en: 'Creates a unique LEARVEXA-QR token ready to print.',
        },
      },
      {
        name: { hi: 'Upload Ringtone', en: 'Upload Ringtone' },
        action: {
          hi: 'अपनी पसंद की ऑडियो फाइल को डिवाइस पर सुरक्षित सेव कर लॉक-स्क्रीन अलार्म के लिए सिंक करता है।',
          en: 'Saves your custom alarm audio locally and syncs it for lock-screen playback.',
        },
      },
    ],
    dataManagement: {
      hi: 'अलार्म नियम, QR कोड, इतिहास और कस्टम रिंगटोन पूरी तरह आपके डिवाइस में सेव होते हैं। डिफ़ॉल्ट टोन सिर्फ़ तभी बजती है जब चुनी हुई custom फ़ाइल सच में न मिले या प्ले न हो सके।',
      en: 'Alarm rules, history, and custom ringtones stay saved privately on your device. Fallback tone only plays if a chosen custom file is truly missing or unreadable.',
    },
    permissions: {
      hi: 'QR स्कैन हेतु Camera व लॉक-स्क्रीन अलर्ट हेतु Notifications, Exact Alarms और Full-Screen Alarm की अनुमति। Android ऐप में स्क्रीन बंद होने पर भी अलार्म स्क्रीन अपने-आप खुलती है और लंबे रिंग के दौरान wake lock सुरक्षित renew होता है।',
      en: 'Uses Camera (for QR), Notifications, Exact Alarms, and Full-Screen Alarm permission. On Android, alarms wake reliably with the screen off and keep ringing cleanly even on long rings or low-memory restarts.',
    },
    troubleshooting: {
      hi: 'Android ऐप में Notifications, Exact Alarms, Full-Screen Alarm और Battery = Unrestricted चालू रखें; Xiaomi/Oppo/Vivo/Realme पर Display Over Other Apps भी Allow करें ताकि स्क्रीन बंद होने पर अलार्म समय पर खुले।',
      en: 'Enable Notifications, Exact Alarms, Full-Screen Alarm, and Unrestricted battery (plus Display Over Other Apps on MIUI/Oppo/Vivo/Realme) so alarms wake reliably with the screen off.',
    },
  },
  {
    id: 'calc-speed',
    number: '07',
    group: 'practice',
    icon: Zap,
    title: { hi: 'Calc Speed Master', en: 'Calc Speed Master' },
    subtitle: {
      hi: 'फ़ास्ट मैथ, टेबल्स 2–30 और स्पीड ड्रिल्स',
      en: 'Mental math lab, charts & auto-check drills',
    },
    highlights: {
      hi: [
        'Auto-Check व Auto-Next (गलत उत्तर पर सही करने या Skip तक रुकता है)',
        'Tables 2–30, Squares 1–100, Cubes 1–40 व ट्रिक्स चार्ट्स',
        'Fast Calculation Lab: 60s Blitz, ×11/15/25/99/125, ÷5/25/125, Base Squares',
        'Wrong Answer Notebook, Bookmarks, Streak और रियल एनालिटिक्स',
      ],
      en: [
        'Auto-Check & Auto-Next on fill (stays on wrong until solved or skipped)',
        'Tables 2–30, Squares 1–100, Cubes 1–40 & Fraction↔% charts',
        'Fast Calc Lab: 60s Blitz Sprint, ×11/15/25/99/125, ÷5/25/125, Unit Digit & Chain Math',
        'Wrong Answer Notebook, Bookmarks, Daily Streaks & Level Unlocks',
      ],
    },
    whatItDoes: {
      hi: 'SSC, Banking, Railways और अन्य प्रतियोगी परीक्षाओं के लिए ऑफ़लाइन स्पीड मैथ ट्रेनिंग हब—जिसमें 4 कठिनाई स्तर, 16+ टॉपिक, चार्ट्स, शॉर्टकट ट्रिक्स और रीयल-टाइम एक्यूरेसी ट्रैकिंग शामिल है।',
      en: 'Offline competitive-exam mental math training studio with 4 levels, 16+ topics, customizable practice modes, quick-reference charts, shortcut tricks, and real performance analytics.',
    },
    howToOpen: {
      hi: 'Home कार्ड से या मेनू के Practice & Math सेक्शन में "Calc Speed Master" खोलें।',
      en: 'Tap the Home card or select "Calc Speed Master" under Practice & Math.',
    },
    steps: {
      hi: [
        'Practice, Fast Calc Lab, Charts, Tricks, Notebook या Analytics टैब चुनें।',
        'प्रैक्टिस में प्रश्न संख्या (10/20/30/50), लेवल और टाइमर चुनें।',
        'सही उत्तर टाइप करते ही प्रश्न स्वतः चेक होकर अगले पर बढ़ जाता है; गलत होने पर दोबारा कोशिश करें या Skip दबाएँ।',
        'Charts टैब में Tables/Squares/Cubes के Hide Answer मोड से सेल्फ-टेस्ट करें।',
      ],
      en: [
        'Switch between Practice, Fast Calc Lab, Charts, Tricks, Notebook, and Analytics.',
        'Pick question count (10/20/30/50), difficulty level, topic, and timer.',
        'Typing the exact right answer auto-checks and advances immediately; wrong entries stay until corrected or skipped.',
        'Use Hide Answer mode in Charts for rapid self-testing.',
      ],
    },
    buttons: [
      {
        name: { hi: '60s Blitz Sprint', en: '60s Blitz Sprint' },
        action: {
          hi: '60 सेकंड में अधिकतम सवाल हल कर अपना बेस्ट स्कोर तोड़ें।',
          en: 'Solve as many questions as possible in 60 seconds and track your best score.',
        },
      },
      {
        name: { hi: 'Wrong Notebook', en: 'Wrong Notebook' },
        action: {
          hi: 'गलत हुए सवालों को दोबारा प्रैक्टिस करने के लिए सेव रखता है।',
          en: 'Automatically collects missed questions for targeted revision.',
        },
      },
    ],
    dataManagement: {
      hi: 'सभी प्रैक्टिस इतिहास, पर्सनल बेस्ट, बुकमार्क और Wrong Notebook पूरी तरह ऑफ़लाइन आपके डिवाइस पर सेव रहते हैं।',
      en: 'Practice history, personal bests, bookmarks, and notebook entries save privately on your device—offline with zero fake stats.',
    },
    permissions: {
      hi: 'कोई परमिशन नहीं चाहिए। 100% लोकल प्रश्न जनरेशन व पूरी तरह ऑफ़लाइन।',
      en: 'No permissions required. 100% local question generation and offline-ready.',
    },
    troubleshooting: {
      hi: 'सही उत्तर अपने-आप चेक नहीं हो रहा? केवल संख्या/दशमलव मान लिखें, अतिरिक्त स्पेस नहीं।',
      en: 'Enter clean numeric or decimal digits only—auto-check triggers instantly when the value matches.',
    },
  },
  {
    id: 'omr',
    number: '08',
    group: 'practice',
    icon: CheckSquare,
    title: { hi: 'OMR Sheet', en: 'OMR Sheet' },
    subtitle: {
      hi: 'डिजिटल बबल शीट और मॉक स्कोरिंग',
      en: 'Digital bubble sheet & instant scoring',
    },
    highlights: {
      hi: [
        'ऑफ़लाइन पेपर या PDF मॉक टेस्ट के लिए डिजिटल OMR',
        'ऑटोमेटिक स्कोर, सही/गलत और नेगेटिव मार्किंग गणना',
        'साफ़ मोबाइल-फ्रेंडली बबल टैपिंग',
        'पिछले मॉक अटेम्प्ट का इतिहास',
      ],
      en: [
        'Digital bubble sheet for offline PDF/paper mock tests',
        'Automatic marks, right/wrong & negative marking math',
        'Touch-friendly mobile bubble controls',
        'Saved history of previous practice sheets',
      ],
    },
    whatItDoes: {
      hi: 'किताब या PDF से मॉक टेस्ट देते समय कागज़ी OMR की जगह मोबाइल या डेस्कटॉप पर बबल भरने और उत्तर-कुंजी से तुरंत सटीक स्कोर निकालने में मदद करता है।',
      en: 'Replaces paper OMR sheets during offline/PDF mock tests and computes accurate net scores, accuracy, and negative marking instantly.',
    },
    howToOpen: {
      hi: 'Practice & Math सेक्शन में "OMR Sheet" चुनें।',
      en: 'Open "OMR Sheet" under Practice & Math in the menu.',
    },
    steps: {
      hi: [
        'कुल प्रश्नों की संख्या और मार्किंग स्कीम सेट करें।',
        'टेस्ट हल करते हुए विकल्प (A/B/C/D) टैप करें।',
        'उत्तर-कुंजी डालकर तुरंत सटीक परिणाम व विश्लेषण देखें।',
      ],
      en: [
        'Configure question count and marking scheme (+ / − marks).',
        'Tap bubbles (A/B/C/D) cleanly as you solve your mock test.',
        'Apply the answer key to calculate instant score and breakdown.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Submit / Check', en: 'Submit / Check' },
        action: {
          hi: 'उत्तर-कुंजी से तुलना कर तुरंत परिणाम निकालता है।',
          en: 'Compares selections against the answer key for instant scoring.',
        },
      },
      {
        name: { hi: 'Reset Sheet', en: 'Reset Sheet' },
        action: {
          hi: 'नए मॉक टेस्ट के लिए बबल साफ़ करता है।',
          en: 'Clears bubbles to begin a fresh mock sheet.',
        },
      },
    ],
    dataManagement: {
      hi: 'आपके OMR सेशन और स्कोर लोकली डिवाइस में सुरक्षित रहते हैं।',
      en: 'Completed OMR attempts and scores persist locally.',
    },
    permissions: {
      hi: 'कोई परमिशन आवश्यक नहीं। पूर्ण ऑफ़लाइन।',
      en: 'No permissions required. Fully offline.',
    },
    troubleshooting: {
      hi: 'नेगेटिव मार्किंग का सटीक मान (जैसे 0.25 या 0.33) सबमिट से पहले जांच लें।',
      en: 'Verify your negative marking penalty before evaluating the sheet.',
    },
  },
  {
    id: 'analytics',
    number: '09',
    group: 'practice',
    icon: BarChart3,
    title: { hi: 'Study Analytics & Exams', en: 'Study Analytics & Exams' },
    subtitle: {
      hi: 'डिसिप्लिन स्कोर, Exam Tracker व मॉक टेस्ट',
      en: 'Discipline score, exams & mock trends',
    },
    highlights: {
      hi: [
        'आगामी परीक्षाओं का लाइव उल्टी गिनती (Countdown)',
        'संपन्न परीक्षा व मॉक टेस्ट स्कोर इतिहास',
        'वास्तविक पढ़ाई मिनट, Focus और Alarm एनालिटिक्स',
        'शून्य नकली डेटा—केवल आपकी असली गतिविधि',
      ],
      en: [
        'Live countdowns for upcoming competitive exams',
        'Completed exam & mock test score history',
        'Real study minutes, Focus Lock & Alarm metrics',
        'Zero fake charts—strictly derived from real activity',
      ],
    },
    whatItDoes: {
      hi: 'आपकी वास्तविक पढ़ाई अवधि, पूरे हुए Focus सेशन, अटेंडेंस और परीक्षा/मॉक स्कोर का साफ़ विश्लेषण दिखाता है ताकि आप अपनी कमज़ोर कड़ियाँ पहचान सकें।',
      en: 'Combines discipline analytics, upcoming exam countdowns, and mock test history so you can measure real preparation momentum.',
    },
    howToOpen: {
      hi: 'Practice & Math सेक्शन में "Study Analytics" चुनें।',
      en: 'Select "Study Analytics" under Practice & Math.',
    },
    steps: {
      hi: [
        'Discipline, Exam Tracker और Mock Test टैब्स के बीच स्विच करें।',
        'Upcoming Exam में अपनी अगली परीक्षा की तारीख जोड़ें।',
        'हर मॉक टेस्ट के बाद वास्तविक स्कोर जोड़कर ट्रेंड देखें।',
      ],
      en: [
        'Switch between Discipline, Exam Tracker, and Mock Test views.',
        'Add your target exam dates to enable live Home countdowns.',
        'Log mock test scores to review genuine accuracy trends.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Add Exam', en: 'Add Exam' },
        action: {
          hi: 'आगामी या पूर्ण परीक्षा का विवरण सेव करता है।',
          en: 'Adds an upcoming or completed exam entry.',
        },
      },
    ],
    dataManagement: {
      hi: 'सारे परीक्षा रिकॉर्ड और एनालिटिक्स केवल आपके ब्राउज़र/डिवाइस में सेव होते हैं।',
      en: 'All exam records and analytics live strictly in local storage.',
    },
    permissions: {
      hi: 'कोई परमिशन आवश्यक नहीं।',
      en: 'No permissions required.',
    },
    troubleshooting: {
      hi: 'नए चार्ट्स खाली दिख रहे हैं? एक Focus सेशन या मॉक टेस्ट पूरा करते ही असली डेटा अपने-आप भर जाएगा।',
      en: 'Empty charts fill automatically as soon as you complete real Focus sessions or log mock tests.',
    },
  },
  {
    id: 'calculator',
    number: '10',
    group: 'practice',
    icon: Calculator,
    title: { hi: 'Calculator', en: 'Calculator' },
    subtitle: {
      hi: 'साइंटिफिक गणना और इतिहास',
      en: 'Standard, scientific & saved history',
    },
    highlights: {
      hi: [
        'Basic और Scientific गणना मोड',
        'पिछली 50 गणनाओं का लोकल इतिहास',
        'Focus Lock के अंदर भी सीधे उपलब्ध',
        'बड़े मोबाइल-फ्रेंडली बटन',
      ],
      en: [
        'Clean standard & scientific calculation support',
        'Automatic local history of last 50 calculations',
        'Accessible directly inside Focus Lock sessions',
        'Large touch-friendly numeric keypad',
      ],
    },
    whatItDoes: {
      hi: 'पढ़ाई के दौरान बिना दूसरा ऐप खोले त्वरित गणितीय और वैज्ञानिक गणनाएँ करने के लिए तेज़ ऑफ़लाइन कैलकुलेटर।',
      en: 'Fast offline calculator built for students so you never need to leave your study session to solve equations.',
    },
    howToOpen: {
      hi: 'Practice & Math में "Calculator" चुनें या Focus Lock स्क्रीन से खोलें।',
      en: 'Select "Calculator" under Practice & Math, or launch it directly inside Focus Lock.',
    },
    steps: {
      hi: [
        'नंबर और ऑपरेटर दबाएँ या कीबोर्ड से टाइप करें।',
        'परिणाम देखने के लिए "=" दबाएँ; गणना स्वतः इतिहास में जुड़ जाती है।',
        'Clear History से पुरानी सूची साफ करें।',
      ],
      en: [
        'Tap buttons or type expressions using your keyboard.',
        'Press "=" to evaluate and save to history automatically.',
        'Clear calculation history anytime with one tap.',
      ],
    },
    buttons: [
      {
        name: { hi: '= (Evaluate)', en: '= (Evaluate)' },
        action: {
          hi: 'उत्तर दिखाकर उसे History में सुरक्षित जोड़ता है।',
          en: 'Computes the expression and logs it into local history.',
        },
      },
      {
        name: { hi: 'Clear History', en: 'Clear History' },
        action: {
          hi: 'पुरानी सभी सेव की गई गणनाएँ हटाता है।',
          en: 'Erases saved calculation history items.',
        },
      },
    ],
    dataManagement: {
      hi: 'आखिरी 50 गणनाएँ लोकली सेव रहती हैं।',
      en: 'Stores up to your latest 50 calculations locally.',
    },
    permissions: {
      hi: 'कोई परमिशन नहीं चाहिए।',
      en: 'No permissions required.',
    },
    troubleshooting: {
      hi: 'अमान्य एक्सप्रेशन होने पर सिंटैक्स एरर दिखता है—कोष्ठक () और चिह्न जांच कर दोबारा प्रयास करें।',
      en: 'Check balanced parentheses and operators if an expression reports an error.',
    },
  },
  {
    id: 'pdf',
    number: '11',
    group: 'library',
    icon: BookOpen,
    title: { hi: 'PDF Library', en: 'PDF Library' },
    subtitle: {
      hi: 'ऑफ़लाइन बुक्स, नोट्स और फ्लैशकार्ड्स',
      en: 'Offline PDF reader, notes & flashcards',
    },
    highlights: {
      hi: [
        'बड़ी PDF फाइलें पूरी तरह ऑफ़लाइन आपके डिवाइस में सेव',
        'आखिरी पढ़े गए पेज की ऑटो-सेविंग',
        'इन-रीडर Study Notes और Flashcards निर्माण',
        'Document Scanner से सीधे PDF आयात',
      ],
      en: [
        'Full offline PDF storage right on your device',
        'Automatic last-read page bookmarking',
        'Linked Study Notes & revision Flashcards',
        'Direct import from Document Scanner',
      ],
    },
    whatItDoes: {
      hi: 'अपनी NCERT, नोट्स और प्रतियोगी परीक्षा की PDF किताबों को बिना इंटरनेट के पढ़ने, पेज प्रगति ट्रैक करने और सीधे फ्लैशकार्ड बनाने की जगह।',
      en: 'Your private offline bookshelf for textbooks and notes—read PDFs, remember exact pages, write study notes, and build revision flashcards.',
    },
    howToOpen: {
      hi: 'Library & Tools सेक्शन में "PDF Library" खोलें।',
      en: 'Select "PDF Library" under Library & Tools.',
    },
    steps: {
      hi: [
        'Add PDF दबाकर डिवाइस से कोई भी किताब या नोट्स जोड़ें।',
        'PDF खोलें और पढ़ते समय पेज नंबर स्वतः सेव होता है।',
        'महत्वपूर्ण बिंदुओं के लिए Quick Note या Flashcard जोड़ें।',
      ],
      en: [
        'Tap Add PDF to import textbooks or notes from your device.',
        'Open any PDF—your reading progress auto-saves by page.',
        'Create study notes or flashcards alongside your reading.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Add PDF', en: 'Add PDF' },
        action: {
          hi: 'डिवाइस से PDF को आपकी प्राइवेट ऑफ़लाइन लाइब्रेरी में जोड़ता है।',
          en: 'Imports a PDF file into your private offline library.',
        },
      },
      {
        name: { hi: 'Flashcards', en: 'Flashcards' },
        action: {
          hi: 'त्वरित रिवीज़न के लिए प्रश्न-उत्तर कार्ड्स बनाता है।',
          en: 'Builds quick flip-cards for spaced revision.',
        },
      },
    ],
    dataManagement: {
      hi: 'PDF फाइलें आपके डिवाइस में ही सुरक्षित रहती हैं—कहीं अपलोड नहीं होतीं।',
      en: 'PDF files stay saved strictly on your device—never uploaded to any server.',
    },
    permissions: {
      hi: 'फ़ाइल चुनने के लिए केवल सामान्य डिवाइस फ़ाइल पिकर उपयोग होता है।',
      en: 'Uses only the standard system file picker when importing PDFs.',
    },
    troubleshooting: {
      hi: 'बहुत बड़ी PDF फाइल लोड होने में कुछ सेकंड ले सकती है। ब्राउज़र डेटा साफ़ करने से पहले बैकअप/कॉपी सुरक्षित रखें।',
      en: 'Large PDFs may take a moment to render. Keep original files backed up before clearing browser site data.',
    },
  },
  {
    id: 'scanner',
    number: '12',
    group: 'library',
    icon: ScanLine,
    title: { hi: 'Document Scanner', en: 'Document Scanner' },
    subtitle: {
      hi: 'कैमरा स्कैन, OCR और PDF निर्माण',
      en: 'Auto crop, filters, OCR & PDF export',
    },
    highlights: {
      hi: [
        'कैमरा व गैलरी से मल्टी-पेज स्कैन',
        'Perspective Crop और B&W / Grayscale / Enhanced फ़िल्टर',
        'ऑन-डिवाइस English व Hindi OCR टेक्स्ट एक्सट्रैक्शन',
        'PDF मर्ज/कम्प्रेशन और 1-टैप LEARVEXA PDF Library सेव',
      ],
      en: [
        'Camera & gallery multi-page document capture',
        'Perspective crop plus B&W, Grayscale & Enhanced filters',
        'On-device English & Hindi OCR text recognition',
        'PDF compression & 1-tap save to PDF Library',
      ],
    },
    whatItDoes: {
      hi: 'किताब के पेज, हाथ से लिखे नोट्स या ID दस्तावेज़ों को साफ़, क्रॉप की हुई और हल्के आकार की PDF में बदलने वाला ऑफ़लाइन स्कैनर।',
      en: 'Turns physical notes, textbook pages, and exam forms into crisp, perspective-corrected PDFs with optional on-device Hindi/English OCR.',
    },
    howToOpen: {
      hi: 'Library & Tools सेक्शन में "Document Scanner" चुनें।',
      en: 'Open "Document Scanner" under Library & Tools.',
    },
    steps: {
      hi: [
        'Camera या Gallery से पेज जोड़ें और क्रॉप कॉर्नर समायोजित करें।',
        'स्पष्टता के लिए B&W या Enhanced फ़िल्टर लागू करें।',
        'आवश्यकतानुसार OCR चलाएँ ताकि टेक्स्ट कॉपी हो सके।',
        'Export PDF या Save to PDF Library दबाएँ।',
      ],
      en: [
        'Capture via camera or import images from gallery, then refine crop corners.',
        'Apply B&W, Grayscale, or Enhanced readability filters.',
        'Run OCR to extract editable English or Hindi text on-device.',
        'Export a compressed PDF or send directly to PDF Library.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Extract Text (OCR)', en: 'Extract Text (OCR)' },
        action: {
          hi: 'स्कैन की गई इमेज से टेक्स्ट निकालता है (पहली बार मॉडल कैश होता है)।',
          en: 'Extracts text locally using on-device OCR (first run caches language data).',
        },
      },
      {
        name: { hi: 'Add to PDF Library', en: 'Add to PDF Library' },
        action: {
          hi: 'तैयार PDF को सीधे आपके ऑफ़लाइन लाइब्रेरी में सेव करता है।',
          en: 'Sends the generated PDF straight into your PDF Library.',
        },
      },
    ],
    dataManagement: {
      hi: 'सभी स्कैन किए गए पेज सुरक्षित रूप से आपके डिवाइस में सेव रहते हैं।',
      en: 'Scanned pages and drafts stay saved privately on your device.',
    },
    permissions: {
      hi: 'लाइव स्कैनिंग के लिए Camera परमिशन। पहली बार OCR भाषा मॉडल डाउनलोड करने हेतु इंटरनेट चाहिए।',
      en: 'Camera permission for live capture. Internet is only needed once to cache OCR language models.',
    },
    troubleshooting: {
      hi: 'बेहतर OCR परिणाम के लिए अच्छी रोशनी में सीधी फोटो लें और B&W/Enhanced फ़िल्टर लगाएँ।',
      en: 'For sharpest OCR results, capture in even lighting and apply Enhanced or B&W mode.',
    },
  },
  {
    id: 'job-utility',
    number: '13',
    group: 'library',
    icon: Briefcase,
    title: { hi: 'Job Utility Center', en: 'Job Utility Center' },
    subtitle: {
      hi: '7 साफ़ कार्ड्स: Photo Studio, PDF Tools व रिज्यूमे सुइट',
      en: '7 clean cards: Photo Studio, PDF Tools & Resume Suite',
    },
    highlights: {
      hi: [
        '12 कार्ड्स को मर्ज कर 7 साफ़ कार्ड बनाए गए हैं (डुप्लीकेट PDF Reader हटाया गया; कोई फ़ीचर नहीं हटा)',
        'Photo Studio [PRO] के अंदर टैब्स: All-in-One, KB Compress और Enhance',
        'Image to PDF & A4 [PRO] के अंदर टैब्स: Multi-Page PDF और Single A4 Sheet',
        'Resume Builder [PRO], Signature Resize [PRO], DOC to PDF [PRO], PDF Tools [PRO] व Docs & Checklist टैब्स',
      ],
      en: [
        'Consolidated from 12 cards into 7 clean cards (duplicate PDF Reader removed; zero features deleted)',
        'Photo Studio [PRO] tabs: All-in-One, KB Compress & Enhance',
        'Image to PDF & A4 [PRO] tabs: Multi-Page PDF & Single A4 Sheet',
        'Resume Builder [PRO], Signature Resize [PRO], DOC to PDF [PRO], PDF Tools [PRO] & Docs/Checklist tabs',
      ],
    },
    whatItDoes: {
      hi: 'सरकारी परीक्षा फॉर्म के लिए फोटो/सिग्नेचर तैयार करने, PDF एडिट/मर्ज करने, डॉक्स रखने और रिज्यूमे बनाने वाला 100% ऑफ़लाइन टूलकिट — अब साफ़ 7 कार्ड्स में बिना किसी दोहराव के (सभी PRO टूल्स अभी खुले हैं)।',
      en: '100% offline toolkit for exam photos, signatures, PDF editing/merging, saved docs, checklists, and resumes — neatly grouped into 7 non-redundant cards (all PRO-labeled tools remain unlocked).',
    },
    howToOpen: {
      hi: 'Library & Tools सेक्शन में "Job Utility Center" चुनें। (नए यूज़र्स के लिए Pure Study डिफ़ॉल्ट होने पर इसे Settings → Modules से चालू करें।)',
      en: 'Open "Job Utility Center" under Library & Tools. (For new users on Pure Study default, enable it anytime under Settings → Modules.)',
    },
    steps: {
      hi: [
        '7 साफ़ कार्ड्स में से अपना टूल चुनें: Resume Builder, Photo Studio, Signature Resize, Image to PDF & A4, DOC to PDF, PDF Tools या Docs & Checklist।',
        'मर्ज किए गए कार्ड्स के अंदर ऊपर के टैब्स से तुरंत मोड बदलें (जैसे All-in-One / KB Compress / Enhance या Saved Docs / Checklist)।',
        'परीक्षा प्रीसेट (जैसे SSC/UPSC) चुनकर टारगेट KB सेट करें और प्रोसेस हुई फ़ाइल ऑफ़लाइन सेव करें।',
      ],
      en: [
        'Pick from the 7 clean cards: Resume Builder, Photo Studio, Signature Resize, Image to PDF & A4, DOC to PDF, PDF Tools, or Docs & Checklist.',
        'Use the top tabs inside merged tools to switch modes instantly (e.g., All-in-One / KB Compress / Enhance or Saved Docs / Checklist).',
        'Apply an exam preset or custom pixel/KB limits and save the finished file locally.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Compress / Resize', en: 'Compress / Resize' },
        action: {
          hi: 'ब्राउज़र में ही ऑफ़लाइन फोटो/सिग्नेचर को लक्ष्य KB में लाता है।',
          en: 'Resizes and compresses images privately in-browser.',
        },
      },
      {
        name: { hi: 'Download Resume PDF', en: 'Download Resume PDF' },
        action: {
          hi: 'साफ़ A4 रिज्यूमे PDF सीधे डिवाइस में सेव करता है।',
          en: 'Exports a clean A4 resume PDF straight to your device.',
        },
      },
    ],
    dataManagement: {
      hi: 'आपकी कोई भी व्यक्तिगत फोटो या दस्तावेज़ किसी बाहरी सर्वर पर नहीं भेजे जाते। सब कुछ ऑफ़लाइन आपके डिवाइस पर प्रोसेस होता है।',
      en: 'No photos, IDs, or resumes ever leave your device. Everything runs locally and never auto-submits to external portals.',
    },
    permissions: {
      hi: 'केवल आपकी चुनी हुई फ़ाइलों का अस्थायी लोकल एक्सेस।',
      en: 'Uses only local file selection when you import a document or photo.',
    },
    troubleshooting: {
      hi: 'यदि फोटो निर्धारित KB से बड़ी रह जाए, तो हल्का कम रिज़ॉल्यूशन प्रीसेट चुनकर फिर कम्प्रैस करें।',
      en: 'If file size stays slightly above the target KB, try a lower quality slider or smaller pixel dimension.',
    },
  },
  {
    id: 'health',
    number: '14',
    group: 'wellbeing',
    icon: HeartPulse,
    title: { hi: 'Rest & Exercise', en: 'Rest & Exercise' },
    subtitle: {
      hi: 'थकान, आँखों का आराम, योग व GPS Run/Walk',
      en: 'Fatigue recovery, eye care, yoga & GPS run/walk',
    },
    highlights: {
      hi: [
        'असली डिवाइस GPS के साथ Run & Walk ट्रैकर (Enable GPS + auto-fallback)',
        'Exercise & Yoga स्ट्रेच और 1–10 min Breathing रीसेट',
        '20-20-20 Eye & Posture ब्रेक और Rest & Fatigue लॉग',
        'सिंपल Sleep व Water ट्रैकर — बिना किसी एक्स्ट्रा शोर के',
      ],
      en: [
        'Run & Walk tracker with live device GPS (Enable GPS + balanced fallback)',
        'Exercise & Yoga stretches plus 1–10 min Breathing resets',
        '20-20-20 Eye & Posture breaks and Rest & Fatigue check-in',
        'Clean Sleep & Water tracking — distraction-free for students',
      ],
    },
    whatItDoes: {
      hi: 'स्टूडेंट्स के लिए ज़रूरी 8 सिंपल टूल्स: Overview, Run & Walk GPS, Exercise & Yoga, Breathing, Eye & Posture, Rest & Fatigue, Sleep और Water।',
      en: 'Streamlined to the 8 student essentials: Overview, Run & Walk GPS, Exercise & Yoga, Breathing, Eye & Posture, Rest & Fatigue, Sleep, and Water.',
    },
    howToOpen: {
      hi: 'नेविगेशन मेन्यू में "Rest & Exercise" खोलें।',
      en: 'Open "Rest & Exercise" from the navigation menu.',
    },
    steps: {
      hi: [
        'अपनी ज़रूरत के अनुसार टैब चुनें (Dashboard, Run/Walk, Hydration, Sleep, Yoga आदि)।',
        'रोज़ाना के पानी, नींद या अभ्यास को तुरंत लॉग करें।',
        'Settings से अपनी पसंद के हेल्थ मॉड्यूल चालू या बंद रखें।',
      ],
      en: [
        'Choose your view: Dashboard, Run/Walk, Hydration, Sleep, Yoga, or Breathing.',
        'Log daily water intake, rest hours, or movement in seconds.',
        'Enable or hide individual health widgets from Settings.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Start GPS Run', en: 'Start GPS Run' },
        action: {
          hi: 'केवल असली डिवाइस GPS निर्देशांकों से दूरी व पेस मापता है।',
          en: 'Tracks live distance & pace using genuine device GPS coordinates.',
        },
      },
      {
        name: { hi: 'Export Health CSV', en: 'Export Health CSV' },
        action: {
          hi: 'स्वास्थ्य रिकॉर्ड को अलग CSV फाइल में डाउनलोड करता है।',
          en: 'Downloads your health logs separately as CSV or backup file.',
        },
      },
    ],
    dataManagement: {
      hi: 'सभी हेल्थ लॉग लोकल स्टोरेज में रहते हैं। आप बिना पढ़ाई डेटा हटाए केवल Health डेटा साफ़ कर सकते हैं।',
      en: 'All wellness logs save locally and can be exported or cleared independently of study records.',
    },
    permissions: {
      hi: 'GPS ट्रैकिंग हेतु Location परमिशन केवल तभी मांगी जाती है जब आप रनिंग शुरू करें।',
      en: 'Location permission is requested strictly when you start an outdoor GPS run.',
    },
    troubleshooting: {
      hi: 'यदि GPS लोकेशन न मिले, तो खुले मैदान में फोन लोकेशन (High Accuracy) ऑन करके पुनः प्रयास करें।',
      en: 'Move outdoors and enable High Accuracy location if GPS signal is weak.',
    },
  },
  {
    id: 'settings',
    number: '15',
    group: 'wellbeing',
    icon: Settings,
    title: { hi: 'Settings & Controls', en: 'Settings & Controls' },
    subtitle: {
      hi: 'थीम, मॉड्यूल कंट्रोल, बैकअप और ऐप इंस्टॉल',
      en: 'Theme, modules, backup, permissions & install',
    },
    highlights: {
      hi: [
        'साफ़ 4-ग्रुप Overview: Study & Focus, App & Appearance, Library & Routine व System & Data',
        'Unified Profile कार्ड + अलग Focus, Hard Focus Security [PRO], Wallpaper, Alerts व Theme (System Auto) कार्ड्स लाइव सारांश के साथ',
        'नए यूज़र्स के लिए डिफ़ॉल्ट Pure Study प्रीसेट (7 कोर मॉड्यूल) — पुराने यूज़र्स की सेटिंग सुरक्षित, और सभी PRO टैग वाले फ़ीचर अनलॉक्ड',
        'तेज़ व सटीक सर्च बार + सुरक्षित Backup Restore (ऑटो-migration) और स्टोरेज वॉर्निंग',
      ],
      en: [
        'Clean 4-group Overview: Study & Focus, App & Appearance, Library & Routine & System & Data',
        'Unified Profile card + separate Focus, Hard Focus Security [PRO], Wallpaper, Alerts & Theme (System Auto) cards with live summaries',
        'New users start with the clean Pure Study preset (7 core modules); existing users keep their saved setup & all PRO-badged tools stay unlocked',
        'Sharper search bar + safe Backup Restore (auto-migration) and storage-full alert',
      ],
    },
    whatItDoes: {
      hi: 'पूरे LEARVEXA ऐप को अपनी ज़रूरत के अनुसार व्यवस्थित करने का केंद्र — अब हर सेटिंग 4 साफ़ ग्रुपों (Study & Focus, App & Appearance, Library & Routine, System & Data) में बंटी है ताकि कुछ भी खोजना आसान हो।',
      en: 'Central configuration hub organized into 4 clear groups (Study & Focus, App & Appearance, Library & Routine, System & Data) so every customization option is easy to find.',
    },
    howToOpen: {
      hi: 'साइडबार या मोबाइल "More" मेनू से "Settings" खोलें।',
      en: 'Open "Settings" from the sidebar or mobile "More" menu.',
    },
    steps: {
      hi: [
        'Overview में सर्च बार से कोई भी सेटिंग तुरंत खोजें या 4 ग्रुपों में से अपना कार्ड खोलें (हर कार्ड पर लाइव सारांश दिखता है)।',
        'Study & Focus → Hard Focus Security [PRO] में 4–6 अंकों का PIN, Exit Challenge (Phrase / Math / QR) और Android Anti-Bypass Guard सेट करें।',
        'App & Health Modules में Pure Study, Exam + OMR, या All Modules प्रीसेट से बाकी टूल्स कभी भी चालू/बंद करें।',
        'App & Appearance से Theme (System Auto सहित), Wallpaper, Rain Effect ON/OFF और Alerts बदलें; System & Data में Backup व About & User Guide देखें।',
      ],
      en: [
        'In Overview, search directly or expand cards inside the 4 clean groups — each card shows a live summary.',
        'Open Study & Focus → Hard Focus Security [PRO] to configure your 4–6 digit PIN, Exit Challenge (Phrase / Math / QR), and Android Anti-Bypass Guard.',
        'Use App & Health Modules anytime to switch between Pure Study, Exam + OMR, or All Modules presets.',
        'Adjust Theme (including System Auto), Wallpaper, Rain Effect ON/OFF, and Alerts in App & Appearance; check Backup & About updates in System & Data.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Export Full Backup', en: 'Export Full Backup' },
        action: {
          hi: 'आपका संपूर्ण LEARVEXA डेटा सुरक्षित बैकअप फ़ाइल में डाउनलोड करता है।',
          en: 'Downloads your complete LEARVEXA records as a safe backup file.',
        },
      },
      {
        name: { hi: 'Reset Settings Only', en: 'Reset Settings Only' },
        action: {
          hi: 'आपके पढ़ाई के रिकॉर्ड सुरक्षित रखते हुए केवल सेटिंग्स डिफ़ॉल्ट पर लाता है।',
          en: 'Restores default preferences while keeping your saved study records untouched.',
        },
      },
    ],
    dataManagement: {
      hi: 'बैकअप रिस्टोर, केवल Health डेटा हटाने, केवल सेटिंग्स रीसेट करने और पूर्ण रीसेट के अलग-अलग सुरक्षित विकल्प हैं। अगर कभी डिवाइस स्टोरेज भर जाए तो ऐप तुरंत वॉर्निंग दिखाता है ताकि डेटा चुपचाप मिस न हो।',
      en: 'Provides separate safe options for backup restore, clearing Health data, resetting preferences only, or full reset. If device storage fills up, an alert warns you immediately so changes are never lost silently.',
    },
    permissions: {
      hi: 'LEARVEXA किसी भी परमिशन को मांगने से पहले उसका कारण स्पष्ट बताता है।',
      en: 'Explains why each permission is needed before ever prompting.',
    },
    troubleshooting: {
      hi: 'डिवाइस बदलने या ऐप हटाने से पहले हमेशा Backup & Data से बैकअप सेव कर लें।',
      en: 'Always save a backup in Backup & Data before switching devices or uninstalling.',
    },
  },
];
