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
      hi: 'यदि कोई कार्ड होम पर न दिखे, तो Settings → Module Controls में चेक करें कि वह मॉड्यूल ऑन है।',
      en: 'If a card or shortcut is hidden, check Settings → Module Controls to ensure that module is enabled.',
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
        'Normal, Strict व Dedicated Kiosk मोड (Android Screen Pinning)',
        'Timetable के साथ Auto-Lock शेड्यूल व App-Switch Auto-Pause',
        'ऑफ़लाइन Ambient Focus Audio व Awake Screen',
        'इन-लॉक PDF, Notes और Calculator',
      ],
      en: [
        'Normal, Strict & Dedicated Kiosk modes (Android Screen Pinning)',
        'Scheduled Auto-Lock windows & App-Switch Auto-Pause',
        'Built-in offline ambient focus audio & Keep Screen On',
        'Whitelisted in-lock PDFs, Notes & Calculator',
      ],
    },
    whatItDoes: {
      hi: 'पढ़ाई के दौरान फ़ोन के ध्यान भटकाने वाले उपयोग को रोकने के लिए टाइमर-आधारित स्टडी लॉक स्क्रीन देता है, जो पेज रिफ्रेश या ऐप दोबारा खोलने पर भी चलती रहती है।',
      en: 'Locks your workspace into a calm, wall-clock accurate study timer with optional auto-lock schedules, emergency timed breaks, and whitelisted study tools.',
    },
    howToOpen: {
      hi: 'साइडबार या मोबाइल बॉटम बार में "Focus Lock" चुनें।',
      en: 'Select "Focus Lock" from the sidebar or mobile bottom navigation bar.',
    },
    steps: {
      hi: [
        'विषय, मोड (Normal / Strict), अवधि और स्टडी टारगेट चुनें।',
        'Start Focus दबाकर सेशन शुरू करें; चाहें तो ऑफ़लाइन Ambient Audio ऑन करें।',
        'ज़रूरत पड़ने पर Timed Emergency Break लें—ब्रेक समाप्त होते ही टाइमर अपने-आप फिर से लॉक हो जाता है।',
        'Auto-Lock शेड्यूल जोड़ें ताकि तय समय पर पढ़ाई स्वतः शुरू हो सके।',
      ],
      en: [
        'Select your subject, mode (Normal / Strict), duration, and study target.',
        'Start the session and optionally toggle offline ambient audio.',
        'Use Timed Emergency Break if needed—the timer resumes automatically when the break ends.',
        'Add daily Auto-Lock windows to trigger sessions at fixed study times.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Start Focus', en: 'Start Focus' },
        action: {
          hi: 'टाइमर शुरू कर फुलस्क्रीन स्टडी लॉक खोलता है।',
          en: 'Starts the wall-clock session and enters focus screen.',
        },
      },
      {
        name: { hi: 'Study PDFs / Quick Notes', en: 'Study PDFs / Quick Notes' },
        action: {
          hi: 'लॉक तोड़े बिना नोट्स और PDF पढ़ने देता है।',
          en: 'Access notes and PDFs inside the lock without interrupting focus.',
        },
      },
    ],
    dataManagement: {
      hi: 'सभी पूरे और रुके हुए सेशन तथा ऑटो-लॉक नियम लोकली सेव होते हैं और Study Analytics में जुड़ते हैं।',
      en: 'Completed/interrupted sessions and schedules save locally and feed directly into Study Analytics.',
    },
    permissions: {
      hi: 'ब्राउज़र में फुलस्क्रीन API उपयोग होता है। Android APK में Strict/Kiosk मोड चालू करने पर नेटिव Screen Pinning (Lock Task Mode) अपने-आप Home, Recents व Back बटन ब्लॉक करता है; Emergency Exit हमेशा सुरक्षित उपलब्ध है।',
      en: 'Uses browser Fullscreen API on web. In the native Android APK, Strict/Kiosk mode engages Android Screen Pinning (Lock Task Mode) to block Home, Recents, and Back until finished or safely exited.',
    },
    troubleshooting: {
      hi: 'यदि फुलस्क्रीन बंद हो जाए, तो ऊपर दिए "Re-enter Fullscreen" बटन को दबाएँ—आपका टाइमर सुरक्षित रूप से चलता रहता है।',
      en: 'If fullscreen exits in a browser, tap "Re-enter Fullscreen"—your study timer keeps running accurately.',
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
    title: { hi: 'Smart Alarm', en: 'Smart Alarm' },
    subtitle: {
      hi: 'QR व चैलेंज आधारित मॉर्निंग अलार्म',
      en: 'QR & wake-up challenge smart alarms',
    },
    highlights: {
      hi: [
        'Screen OFF / Lock-Screen पर अपने-आप Wake-Up व फुल कंट्रोल UI',
        'AlarmManager setAlarmClock() व रीबूट के बाद ऑटो री-शेड्यूल',
        'QR कोड / Math / Memory चैलेंज व कस्टम रिंगटोन अपलोड',
        'Snooze, Missed व Alarm History का पूरा रिकॉर्ड',
      ],
      en: [
        'Auto wake-up & full-screen alarm controls even when screen is OFF',
        'Exact AlarmManager setAlarmClock() with boot-safe rescheduling',
        'QR / Math / Memory wake challenges & custom ringtone uploads',
        'Complete Snooze, completed, and missed wake-up history',
      ],
    },
    whatItDoes: {
      hi: 'सामान्य स्नूज़ आदत तोड़ने के लिए स्मार्ट अलार्म सिस्टम, जिसमें आप अलार्म बंद करने के लिए अपने स्टडी डेस्क के प्रिंटेड QR कोड को स्कैन करना अनिवार्य कर सकते हैं।',
      en: 'Wake-up alarm system designed to prevent oversleeping by pairing ringtones with a scannable physical study-desk QR code challenge.',
    },
    howToOpen: {
      hi: 'Daily Study सेक्शन में "Smart Alarm" चुनें।',
      en: 'Select "Smart Alarm" under Daily Study in the navigation menu.',
    },
    steps: {
      hi: [
        'Add Alarm दबाकर समय, लेबल, दोहराए जाने वाले दिन और रिंगटोन चुनें।',
        'Generate QR दबाकर अपना यूनिक LEARVEXA-QR डाउनलोड व प्रिंट करें और स्टडी डेस्क पर लगाएँ।',
        'अलार्म बजने पर स्नूज़ करें या QR स्कैन कर पूरा करें।',
        'बंद न हो पाने वाले अलार्म Missed History में सुरक्षित दर्ज होते हैं।',
      ],
      en: [
        'Tap Add Alarm to configure time, label, repeat days, and ringtone.',
        'Generate and print a unique LEARVEXA-QR to place at your study desk.',
        'When ringing, scan the QR or snooze as configured.',
        'Track completed and missed wake-ups inside Alarm History.',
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
          hi: 'अपनी पसंद की ऑडियो फाइल को लोकल IndexedDB में सेव करता है।',
          en: 'Stores custom alarm audio locally in IndexedDB.',
        },
      },
    ],
    dataManagement: {
      hi: 'अलार्म नियम, QR टोकन और इतिहास LocalStorage में तथा कस्टम ऑडियो फ़ाइलें IndexedDB में सेव होती हैं। पुराने सेव किए गए QR कोड भी पूरी तरह काम करते हैं।',
      en: 'Alarm rules and history save locally; custom ringtones persist in IndexedDB. Previously printed QR tokens remain compatible.',
    },
    permissions: {
      hi: 'QR स्कैन हेतु Camera व लॉक-स्क्रीन अलर्ट हेतु Notifications + Full-Screen Intent (Android 14+) + Exact Alarms। Android APK में स्क्रीन बंद होने पर भी अलार्म स्क्रीन अपने-आप ऑन हो जाती है। वेब पर टैब खुला रहना आवश्यक है।',
      en: 'Uses Camera (for QR), Notifications, Exact Alarms, and Full-Screen Intent (Android 14+). The Android APK wakes a locked/off screen with full alarm controls; web requires an open tab.',
    },
    troubleshooting: {
      hi: 'Android APK में Notifications, Exact Alarms, Full-Screen Intent और Battery = Unrestricted चालू रखें; Xiaomi/Oppo/Vivo/Realme पर Display Over Other Apps भी Allow करें। Test Lock-Screen Alarm से तुरंत जांचें।',
      en: 'On Android APK enable Notifications, Exact Alarms, Full-Screen Intent, and Unrestricted battery (plus Display Over Other Apps on MIUI/Oppo/Vivo/Realme). Use Test Lock-Screen Alarm to verify.',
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
      hi: 'सभी प्रैक्टिस इतिहास, पर्सनल बेस्ट, बुकमार्क और Wrong Notebook बिना किसी API के आपके डिवाइस पर सेव रहते हैं।',
      en: 'Practice history, personal bests, bookmarks, and notebook entries save locally—zero APIs or fake stats.',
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
      {
        name: { hi: 'Clear Sample Baseline', en: 'Clear Sample Baseline' },
        action: {
          hi: 'Settings से शुरुआती सैंपल डेटा हटाकर केवल रियल डेटा रखता है।',
          en: 'Removes starter sample points inside Settings anytime.',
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
        'IndexedDB में बड़ी PDF फाइलें पूरी तरह ऑफ़लाइन सेव',
        'आखिरी पढ़े गए पेज की ऑटो-सेविंग',
        'इन-रीडर Study Notes और Flashcards निर्माण',
        'Document Scanner से सीधे PDF आयात',
      ],
      en: [
        'Full offline PDF storage powered by IndexedDB',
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
          hi: 'लोकल डिवाइस से PDF को IndexedDB में सुरक्षित जोड़ता है।',
          en: 'Imports a PDF file into private offline IndexedDB storage.',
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
      hi: 'PDF फाइलें आपके ब्राउज़र के IndexedDB में सुरक्षित रहती हैं—कहीं अपलोड नहीं होतीं।',
      en: 'PDF blobs are stored strictly inside your device’s IndexedDB—never uploaded to any server.',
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
      hi: 'सभी स्कैन किए गए पेज IndexedDB में स्थानीय रूप से सेव रहते हैं।',
      en: 'Scanned pages and drafts stay privately in IndexedDB.',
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
      hi: 'सरकारी फॉर्म फोटो, सिग्नेचर व रिज्यूमे टूल्स',
      en: 'Govt exam photo, resume & document suite',
    },
    highlights: {
      hi: [
        'SSC/UPSC/Railway साइज़ प्रीसेट में फोटो व सिग्नेचर KB कम्प्रेशन',
        'A4 PDF Resume Builder (मल्टी-टेम्पलेट)',
        'DOCX से PDF व 2-on-1 A4 शीट टूल',
        'प्री-सबमिशन फॉर्म वेरिफिकेशन चेकलिस्ट',
      ],
      en: [
        'Photo & signature KB compressor with govt exam presets',
        'Multi-template A4 PDF Resume Builder',
        'DOCX-to-PDF conversion & 2-on-1 A4 sheet layout',
        'Manual pre-submission application checklist',
      ],
    },
    whatItDoes: {
      hi: 'सरकारी नौकरी और प्रतियोगी परीक्षाओं के फॉर्म भरने से पहले फोटो/सिग्नेचर का सटीक आकार (KB/Dimension), रिज्यूमे और डॉक्यूमेंट्स 100% ऑफ़लाइन तैयार करने वाला टूलकिट।',
      en: 'Offline toolkit for preparing exam application photos, signatures, resumes, PDFs, and pre-submission checklists without uploading personal documents anywhere.',
    },
    howToOpen: {
      hi: 'Library & Tools सेक्शन में "Job Utility Center" चुनें।',
      en: 'Open "Job Utility Center" under Library & Tools.',
    },
    steps: {
      hi: [
        'आवश्यक टूल चुनें: Photo/Signature Compressor, Resume Builder, PDF Utils या Checklist।',
        'परीक्षा प्रीसेट (जैसे SSC/UPSC) चुनकर टारगेट KB सेट करें।',
        'प्रोसेस की गई फ़ाइल तुरंत डाउनलोड करें और चेकलिस्ट से मिलाएँ।',
      ],
      en: [
        'Pick the tool you need: Photo/Signature, Resume Builder, PDF Utils, or Checklist.',
        'Select an exam preset or enter custom pixel/KB limits.',
        'Download the finished file locally and verify via your checklist.',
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
    title: { hi: 'Health & Wellness', en: 'Health & Wellness' },
    subtitle: {
      hi: 'फिटनेस, नींद, पानी, योग और आँखों की देखभाल',
      en: 'Activity, GPS run, hydration, sleep & yoga',
    },
    highlights: {
      hi: [
        'असली डिवाइस GPS पर आधारित Running & Walking ट्रैकर',
        'Hydration, Sleep, Yoga, Breathing & Nutrition लॉग्स',
        'लंबे स्टडी सेशन के लिए Posture & Eye-Rest रिमाइंडर',
        'Health डेटा को अलग से JSON/CSV में एक्सपोर्ट करने की सुविधा',
      ],
      en: [
        'Real device GPS Running & Walking tracker (no fake routes)',
        'Hydration, Sleep, Yoga, Breathing & Nutrition logs',
        'Posture & 20-20-20 eye-rest support during long study hours',
        'Independent JSON & CSV health data export',
      ],
    },
    whatItDoes: {
      hi: 'पढ़ाई के साथ-साथ शारीरिक और मानसिक सेहत को संतुलित रखने के लिए एक ही जगह पानी, नींद, योग, श्वास अभ्यास, पोस्टर रिमाइंडर और वास्तविक GPS रनिंग ट्रैकिंग।',
      en: 'Integrated student wellness suite tracking hydration, sleep, yoga, breathing, nutrition, posture care, and real outdoor GPS runs.',
    },
    howToOpen: {
      hi: 'Wellness & App सेक्शन में "Health" चुनें।',
      en: 'Open "Health" under Wellness & App in the navigation menu.',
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
          en: 'Downloads your health logs separately as CSV or JSON.',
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
      hi: 'थीम, मॉड्यूल कंट्रोल, बैकअप और PWA इंस्टॉल',
      en: 'Theme, modules, backup, permissions & install',
    },
    highlights: {
      hi: [
        'Dark / Light थीम और Header Tagline टॉगल',
        'किसी भी मुख्य या Health मॉड्यूल को Show/Hide करें',
        'पूरा JSON बैकअप एक्सपोर्ट व रिस्टोर',
        'PWA App Install और Permissions डैशबोर्ड',
      ],
      en: [
        'Global Dark / Light theme & tagline controls',
        'Show/Hide any Main or Health module with presets',
        'One-click full JSON backup & restore',
        'PWA install guide & transparent permissions dashboard',
      ],
    },
    whatItDoes: {
      hi: 'पूरे LEARVEXA ऐप को अपनी ज़रूरत के अनुसार अनुकूलित करने, डेटा का सुरक्षित बैकअप लेने, परमिशन देखने और ऐप को मोबाइल होम स्क्रीन पर इंस्टॉल करने का केंद्र।',
      en: 'Central configuration panel to tailor LEARVEXA modules, themes, attendance rules, permissions, local backups, and offline app installation.',
    },
    howToOpen: {
      hi: 'साइडबार या मोबाइल "More" मेनू से "Settings" खोलें।',
      en: 'Open "Settings" from the sidebar or mobile "More" menu.',
    },
    steps: {
      hi: [
        'General में प्रोफ़ाइल, दैनिक लक्ष्य, थीम और दिखाई देने वाले मॉड्यूल चुनें।',
        'Backup में नियमित रूप से Export Full Backup (JSON) डाउनलोड करें।',
        'Permissions में ब्राउज़र व Android क्षमता की वास्तविक स्थिति देखें।',
        'About & User Guide में किसी भी समय इस द्विभाषी गाइड को दोबारा पढ़ें।',
      ],
      en: [
        'Set profile, daily goal, theme, and visible modules in General.',
        'Regularly download a JSON backup in the Backup tab.',
        'Inspect real browser vs. native Android permissions in Permissions.',
        'Reopen this bilingual guide anytime under About & User Guide.',
      ],
    },
    buttons: [
      {
        name: { hi: 'Export Full Backup', en: 'Export Full Backup' },
        action: {
          hi: 'आपका संपूर्ण LEARVEXA डेटा सुरक्षित JSON फ़ाइल में डाउनलोड करता है।',
          en: 'Downloads your complete local database as a JSON backup.',
        },
      },
      {
        name: { hi: 'Install LEARVEXA App', en: 'Install LEARVEXA App' },
        action: {
          hi: 'होम स्क्रीन पर स्टैंडअलोन ऑफ़लाइन ऐप इंस्टॉल करता है।',
          en: 'Installs LEARVEXA as an offline standalone PWA on your device.',
        },
      },
    ],
    dataManagement: {
      hi: 'बैकअप रिस्टोर, केवल सैंपल डेटा हटाने, केवल Health डेटा हटाने और पूर्ण रीसेट के अलग-अलग सुरक्षित विकल्प उपलब्ध हैं।',
      en: 'Includes separate safe controls for backup restore, clearing sample data, clearing Health only, or full reset.',
    },
    permissions: {
      hi: 'LEARVEXA किसी भी परमिशन को मांगने से पहले उसका कारण स्पष्ट बताता है।',
      en: 'Explains why each permission is needed before ever prompting.',
    },
    troubleshooting: {
      hi: 'डिवाइस बदलने या ब्राउज़र कैश साफ करने से पहले हमेशा JSON बैकअप सेव कर लें।',
      en: 'Always export a JSON backup before switching devices or clearing browser storage.',
    },
  },
];
