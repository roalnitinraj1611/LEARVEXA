import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  Check,
  Database,
  Heart,
  HelpCircle,
  Lock,
  Layers,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { LEARVEXA_BRAND, LearvexaLogo } from '../../components/LearvexaBrand';
import {
  GROUP_NAMES,
  GUIDE_GROUPS,
  GuideGroupId,
  GuideLang,
  MODULE_GUIDES,
} from './aboutGuideData';

export const AboutUserGuideSection: React.FC = () => {
  const [lang, setLang] = useState<GuideLang>('hi');
  const [selectedGroup, setSelectedGroup] = useState<GuideGroupId>('all');
  const [selectedId, setSelectedId] = useState<string>('home');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredGuides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MODULE_GUIDES.filter((g) => {
      if (selectedGroup !== 'all' && g.group !== selectedGroup) {
        return false;
      }
      if (!q) return true;
      return (
        g.title.hi.toLowerCase().includes(q) ||
        g.title.en.toLowerCase().includes(q) ||
        g.subtitle.hi.toLowerCase().includes(q) ||
        g.subtitle.en.toLowerCase().includes(q) ||
        g.whatItDoes.hi.toLowerCase().includes(q) ||
        g.whatItDoes.en.toLowerCase().includes(q) ||
        g.highlights.hi.some((h) => h.toLowerCase().includes(q)) ||
        g.highlights.en.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedGroup]);

  const activeGuide =
    filteredGuides.find((g) => g.id === selectedId) ||
    filteredGuides[0] ||
    MODULE_GUIDES[0];

  const ActiveIcon = activeGuide.icon;

  const pillars = [
    {
      icon: Lock,
      title: lang === 'hi' ? '100% प्राइवेट व ऑफ़लाइन-प्रथम' : '100% Private & Offline-First',
      desc:
        lang === 'hi'
          ? 'सारा डेटा केवल आपके डिवाइस में रहता है। कोई पासवर्ड, लॉगिन कुकी या पर्सनल फ़ाइल सर्वर पर अपलोड नहीं होती।'
          : 'All study logs, PDFs, and records stay on your device. Passwords, cookies, and documents are never uploaded.',
    },
    {
      icon: Layers,
      title: lang === 'hi' ? '15 जुड़े हुए स्टूडेंट मॉड्यूल' : '15 Unified Student Modules',
      desc:
        lang === 'hi'
          ? 'Strict Focus Lock, Lock-Screen Alarm, Study Plan, Attendance, Calc Speed, Scanner, OMR व Health एक ही इकोसिस्टम में।'
          : 'Strict Focus Lock, Lock-Screen Alarm, Study Plan, Attendance, Calc Speed, Scanner, OMR, and Health working together.',
    },
    {
      icon: Sparkles,
      title: lang === 'hi' ? 'शून्य नकली आँकड़े' : 'Zero Fake Statistics',
      desc:
        lang === 'hi'
          ? 'कोई पेड API या बनावटी स्कोर नहीं — हर चार्ट, स्ट्रीक और रिपोर्ट केवल आपकी असली मेहनत से तैयार होती है।'
          : 'No subscriptions or synthetic metrics — every chart, streak, and personal best reflects your genuine activity.',
    },
  ];

  const releaseHighlights = [
    {
      icon: AlarmClock,
      title: lang === 'hi' ? 'Lock-Screen Alarm Engine' : 'Lock-Screen Alarm Engine',
      desc:
        lang === 'hi'
          ? 'फ़ोन की स्क्रीन बंद (OFF) या लॉक होने पर भी अलार्म स्क्रीन को अपने-आप जगाता है और Snooze / Challenge कंट्रोल दिखाता है — रीबूट के बाद भी सुरक्षित।'
          : 'Wakes the screen automatically even when OFF or locked with full Snooze and Challenge controls — backed by setAlarmClock() and boot-safe rescheduling.',
    },
    {
      icon: Shield,
      title: lang === 'hi' ? 'Strict Focus Lock & Screen Pinning' : 'Strict Focus Lock & Screen Pinning',
      desc:
        lang === 'hi'
          ? 'Android APK में Strict / Kiosk मोड Home, Recents और Back बटन को लॉक करता है और ऐप बदलने पर टाइमर स्वतः पॉज़ हो जाता है।'
          : 'Engages Android Screen Pinning (Lock Task Mode) in Strict/Kiosk mode to block Home, Recents, and Back, with automatic app-switch pause protection.',
    },
    {
      icon: Sparkles,
      title: lang === 'hi' ? 'नया Brushed Silver + Emerald लोगो' : 'New Brushed Silver & Emerald Identity',
      desc:
        lang === 'hi'
          ? 'ऑब्सीडियन डार्क और एलाबैस्टर लाइट दोनों थीम में प्रीमियम ग्लास हेडर, सर्कुलर डैशबोर्ड रिंग और अपडेटेड ऐप आइकन / स्प्लैश स्क्रीन।'
          : 'Flagship emblem, refined Splash Screen, frosted top/bottom bars, circular dashboard ring, and calibrated Obsidian Dark / Alabaster Light themes.',
    },
    {
      icon: Smartphone,
      title: lang === 'hi' ? 'स्थिर ज़ीरो-ड्रिफ्ट Android स्क्रॉल' : 'Zero-Drift Android Stability',
      desc:
        lang === 'hi'
          ? 'साइड-स्क्रॉल, ओवरस्क्रॉल बाउंस और एक्सीडेंटल ज़ूम लॉक किए गए हैं; सेफ Capacitor ब्रिज और रेफ़-आधारित डीप लिंक हैंडलिंग से क्रैश-फ़्री अनुभव।'
          : 'WebView horizontal drift, bounce, and accidental zoom are locked down, paired with safe Capacitor listener guards and single-fire cold-start alarm routing.',
    },
  ];

  const androidChecklist =
    lang === 'hi'
      ? [
          'Notifications और Exact Alarms (Alarms & Reminders) की अनुमति Allow रखें।',
          'Android 14+ पर Settings → Full-Screen Intent को चालू रखें ताकि स्क्रीन बंद होने पर अलार्म UI खुले।',
          'Battery Usage को "Unrestricted" सेट करें ताकि सिस्टम बैकग्राउंड अलार्म बंद न करे।',
          'MIUI / Oppo / Vivo / Realme पर "Display over other apps" और "Autostart" चालू करें।',
          'नया APK इंस्टॉल करते समय यदि "App not installed" दिखे, तो पहले पुराना APK अनइंस्टॉल करें।',
        ]
      : [
          'Keep Notifications and Exact Alarms (Alarms & Reminders) allowed.',
          'On Android 14+, enable Full-Screen Intent so the alarm wakes over a locked screen.',
          'Set Battery Usage to "Unrestricted" so the OS never kills background alarms.',
          'On MIUI / Oppo / Vivo / Realme, enable "Display over other apps" and "Autostart".',
          'If updating shows "App not installed", uninstall the older debug build first.',
        ];

  return (
    <div className="space-y-6">
      {/* 1. Flagship Brand Hero Card */}
      <section className="relative overflow-hidden rounded-3xl premium-hero-surface border border-[#00D68F]/25 p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full blur-3xl opacity-25"
          style={{
            background:
              'radial-gradient(circle, rgba(0,214,143,0.55) 0%, rgba(16,185,129,0.2) 45%, transparent 72%)',
          }}
        />

        <div className="relative flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-4 max-w-3xl min-w-0">
            <LearvexaLogo size="lg" />

            <div className="space-y-1.5">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#F5F7F7]">
                {LEARVEXA_BRAND.tagline}
              </h2>
              <p className="text-sm sm:text-base font-medium text-[#00D68F]">
                {LEARVEXA_BRAND.hindiTagline}
              </p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#929B9B] pt-1">
                <span className="font-mono text-[#F5F7F7] font-semibold">
                  v{LEARVEXA_BRAND.version} · {LEARVEXA_BRAND.edition}
                </span>
                <span aria-hidden="true">·</span>
                <span>{LEARVEXA_BRAND.category}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {MODULE_GUIDES.length} {lang === 'hi' ? 'लाइव मॉड्यूल' : 'Live Modules'}
                </span>
              </div>
            </div>

            <p className="text-sm text-[#929B9B] leading-relaxed max-w-2xl">
              {lang === 'hi'
                ? LEARVEXA_BRAND.aboutDescriptionHi
                : LEARVEXA_BRAND.aboutDescription}
            </p>
          </div>

          {/* Dedicated Hindi / English Switch */}
          <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
            <span className="text-[11px] font-medium text-[#929B9B]">
              {lang === 'hi' ? 'गाइड की भाषा चुनें' : 'Guide Language'}
            </span>
            <div
              className="inline-flex p-1 rounded-xl bg-[#0D1012] border border-white/[0.1]"
              role="group"
              aria-label="About and User Guide language toggle"
            >
              <button
                type="button"
                onClick={() => setLang('hi')}
                aria-pressed={lang === 'hi'}
                className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  lang === 'hi'
                    ? 'bg-[#00D68F] text-[#050607] shadow-sm'
                    : 'text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                हिन्दी
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-[#00D68F] text-[#050607] shadow-sm'
                    : 'text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                English
              </button>
            </div>
          </div>
        </div>

        {/* App Metadata Strip */}
        <div className="relative mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5 border-t border-white/[0.08]">
          {[
            {
              label: lang === 'hi' ? 'संस्करण' : 'Version',
              value: `v${LEARVEXA_BRAND.version}`,
            },
            {
              label: lang === 'hi' ? 'एडिशन' : 'Release',
              value: LEARVEXA_BRAND.edition,
            },
            {
              label: lang === 'hi' ? 'Android पैकेज' : 'Package ID',
              value: LEARVEXA_BRAND.packageId,
            },
            {
              label: lang === 'hi' ? 'स्टोरेज मोड' : 'Storage Mode',
              value: lang === 'hi' ? '100% ऑन-डिवाइस' : '100% On-Device',
            },
          ].map((meta) => (
            <div
              key={meta.label}
              className="rounded-xl bg-[#0D1012]/80 border border-white/[0.06] px-3.5 py-2.5"
            >
              <div className="text-[10px] uppercase tracking-[0.08em] text-[#929B9B]">
                {meta.label}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-[#F5F7F7] font-mono truncate">
                {meta.value}
              </div>
            </div>
          ))}
        </div>

        {/* 3 Core Principles Strip */}
        <div className="relative mt-6 pt-6 border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-3 gap-5">
          {pillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.title} className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/25 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#00D68F]" />
                </div>
                <div className="space-y-1 min-w-0">
                  <h3 className="text-xs sm:text-sm font-semibold text-[#F5F7F7]">
                    {pillar.title}
                  </h3>
                  <p className="text-xs text-[#929B9B] leading-relaxed">
                    {pillar.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. What's New in Final Update + Android Reliability Checklist */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#00D68F]">
                {lang === 'hi' ? 'फ़ाइनल रिलीज़ नोट्स' : 'Final Release Notes'}
              </p>
              <h3 className="mt-0.5 text-base sm:text-lg font-bold text-[#F5F7F7]">
                {lang === 'hi'
                  ? `LEARVEXA v${LEARVEXA_BRAND.version} में नया क्या है`
                  : `What's New in v${LEARVEXA_BRAND.version}`}
              </h3>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[#929B9B]">
              {LEARVEXA_BRAND.releaseYear}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {releaseHighlights.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-[#00D68F]/12 border border-[#00D68F]/25 flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5 text-[#00D68F]" />
                    </div>
                    <h4 className="text-xs font-semibold text-[#F5F7F7] leading-snug">
                      {item.title}
                    </h4>
                  </div>
                  <p className="text-[11px] text-[#929B9B] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 sm:p-6 space-y-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#438BFF]">
              {lang === 'hi' ? 'Android सेटअप गाइड' : 'Android Setup Checklist'}
            </p>
            <h3 className="mt-0.5 text-base sm:text-lg font-bold text-[#F5F7F7]">
              {lang === 'hi'
                ? 'सर्वोत्तम अलार्म व लॉक अनुभव'
                : 'Best Alarm & Lock Reliability'}
            </h3>
          </div>

          <ul className="space-y-2.5">
            {androidChecklist.map((line, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-xs text-[#929B9B] leading-relaxed"
              >
                <span className="w-5 h-5 rounded-md bg-[#00D68F]/12 border border-[#00D68F]/25 text-[#00D68F] font-mono tabular-nums text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="text-[#F5F7F7]/90">{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 3. Filter Bar & Interactive Module User Guide */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 px-1">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-[#00D68F]">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'संपूर्ण उपयोग मार्गदर्शिका' : 'Complete User Guide'}</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[#F5F7F7]">
              {lang === 'hi'
                ? 'हर मॉड्यूल का सरल स्टेप-बाय-स्टेप उपयोग'
                : 'Step-by-Step Guide for Every LEARVEXA Module'}
            </h2>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#929B9B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'मॉड्यूल या फीचर खोजें...'
                  : 'Search modules or features...'
              }
              className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.08] pl-9 pr-8 text-xs text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]/60"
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
        </div>

        {/* Category Filter Tabs */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
          role="tablist"
          aria-label="Filter guide modules"
        >
          {GUIDE_GROUPS.map((grp) => {
            const count =
              grp.id === 'all'
                ? MODULE_GUIDES.length
                : MODULE_GUIDES.filter((m) => m.group === grp.id).length;
            const isActive = selectedGroup === grp.id;
            return (
              <button
                key={grp.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedGroup(grp.id)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors border tabular-nums ${
                  isActive
                    ? 'bg-[#00D68F]/14 border-[#00D68F]/45 text-[#F5F7F7]'
                    : 'bg-[#121719] border-white/[0.07] text-[#929B9B] hover:text-[#F5F7F7] hover:border-white/[0.16]'
                }`}
              >
                {grp.label[lang]}
                <span className="ml-1.5 text-[11px] opacity-70">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Main Split Layout: Directory + Editorial Detail View */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Module Directory */}
          <aside className="lg:col-span-4 rounded-2xl bg-[#121719] border border-white/[0.08] p-3 space-y-1.5 max-h-[420px] lg:max-h-[760px] overflow-y-auto">
            {filteredGuides.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <p className="text-sm font-medium text-[#F5F7F7]">
                  {lang === 'hi' ? 'कोई मॉड्यूल नहीं मिला' : 'No matching module found'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedGroup('all');
                  }}
                  className="text-xs font-medium text-[#00D68F] hover:underline"
                >
                  {lang === 'hi' ? 'फ़िल्टर रीसेट करें' : 'Reset filters'}
                </button>
              </div>
            ) : (
              filteredGuides.map((guide) => {
                const Icon = guide.icon;
                const isSelected = activeGuide.id === guide.id;
                return (
                  <button
                    key={guide.id}
                    type="button"
                    onClick={() => setSelectedId(guide.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors flex items-center gap-3 ${
                      isSelected
                        ? 'bg-[#00D68F]/12 border-[#00D68F]/40 text-[#F5F7F7]'
                        : 'bg-transparent border-transparent hover:bg-[#0D1012] text-[#929B9B] hover:text-[#F5F7F7]'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-[#00D68F]/18 text-[#00D68F] border border-[#00D68F]/35'
                          : 'bg-[#0D1012] text-[#929B9B] border border-white/[0.06]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="text-[11px] font-mono tabular-nums text-[#929B9B]/75 shrink-0">
                          {guide.number}
                        </span>
                        <span className="text-xs sm:text-[13px] font-semibold text-[#F5F7F7] truncate">
                          {guide.title[lang]}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#929B9B] truncate mt-0.5">
                        {guide.subtitle[lang]}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </aside>

          {/* Right Detailed Module Guide */}
          <article className="lg:col-span-8 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 sm:p-7 space-y-6">
            {/* Module Title Header */}
            <header className="flex items-start gap-4 pb-5 border-b border-white/[0.08]">
              <div className="w-12 h-12 rounded-2xl bg-[#00D68F]/14 border border-[#00D68F]/30 flex items-center justify-center shrink-0">
                <ActiveIcon className="w-6 h-6 text-[#00D68F]" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#929B9B]">
                  <span className="font-mono tabular-nums text-[#00D68F] font-medium">
                    {activeGuide.number}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{GROUP_NAMES[activeGuide.group][lang]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{lang === 'hi' ? 'बिल्ट-इन व ऑफ़लाइन' : 'Built-in & Offline'}</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F5F7F7]">
                  {activeGuide.title[lang]}
                </h3>
                <p className="text-xs sm:text-sm text-[#929B9B]">
                  {activeGuide.subtitle[lang]}
                </p>
              </div>
            </header>

            {/* Overview */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[#F5F7F7]">
                {lang === 'hi' ? 'यह मॉड्यूल क्या करता है?' : 'Overview'}
              </h4>
              <p className="text-sm text-[#929B9B] leading-relaxed">
                {activeGuide.whatItDoes[lang]}
              </p>
            </div>

            {/* Key Highlights */}
            <div className="rounded-2xl bg-[#0D1012] border border-white/[0.06] p-4 sm:p-5 space-y-3">
              <h4 className="text-xs font-semibold text-[#F5F7F7]">
                {lang === 'hi' ? 'प्रमुख विशेषताएँ' : 'Key Highlights'}
              </h4>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeGuide.highlights[lang].map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[#F5F7F7] leading-snug"
                  >
                    <Check className="w-4 h-4 text-[#00D68F] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* How to Open */}
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-[#F5F7F7]">
                {lang === 'hi' ? 'कैसे खोलें?' : 'How to Open'}
              </h4>
              <p className="text-xs sm:text-sm text-[#929B9B] leading-relaxed">
                {activeGuide.howToOpen[lang]}
              </p>
            </div>

            {/* Step-by-Step Guide */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-[#F5F7F7]">
                {lang === 'hi' ? 'स्टेप-बाय-स्टेप उपयोग' : 'Step-by-Step Usage'}
              </h4>
              <ol className="space-y-2.5">
                {activeGuide.steps[lang].map((stepText, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 text-xs sm:text-sm text-[#929B9B] leading-relaxed"
                  >
                    <span className="w-6 h-6 rounded-lg bg-[#00D68F]/12 border border-[#00D68F]/25 text-[#00D68F] font-mono tabular-nums text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="text-[#F5F7F7]/90 pt-0.5">{stepText}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Key Controls */}
            <div className="space-y-3 pt-4 border-t border-white/[0.06]">
              <h4 className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-[#00D68F]" />
                {lang === 'hi' ? 'मुख्य बटन और उनका काम' : 'Key Controls'}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeGuide.buttons.map((btn, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3.5 space-y-1"
                  >
                    <div className="text-xs font-semibold text-[#F5F7F7]">
                      {btn.name[lang]}
                    </div>
                    <p className="text-xs text-[#929B9B] leading-relaxed">
                      {btn.action[lang]}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Data, Permissions & Troubleshooting */}
            <div className="grid grid-cols-1 gap-4 pt-4 border-t border-white/[0.06]">
              <div className="flex items-start gap-3">
                <Database className="w-4 h-4 text-[#00D68F] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <h4 className="text-xs font-semibold text-[#F5F7F7]">
                    {lang === 'hi' ? 'डेटा और प्राइवेसी' : 'Data & Storage'}
                  </h4>
                  <p className="text-xs sm:text-[13px] text-[#929B9B] leading-relaxed">
                    {activeGuide.dataManagement[lang]}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-[#438BFF] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <h4 className="text-xs font-semibold text-[#F5F7F7]">
                    {lang === 'hi' ? 'परमिशन व प्लेटफॉर्म नोट्स' : 'Permissions & Platform Notes'}
                  </h4>
                  <p className="text-xs sm:text-[13px] text-[#929B9B] leading-relaxed">
                    {activeGuide.permissions[lang]}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <HelpCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <h4 className="text-xs font-semibold text-[#F5F7F7]">
                    {lang === 'hi' ? 'समस्या समाधान' : 'Quick Troubleshooting'}
                  </h4>
                  <p className="text-xs sm:text-[13px] text-[#929B9B] leading-relaxed">
                    {activeGuide.troubleshooting[lang]}
                  </p>
                </div>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="pt-4 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#929B9B]">
        <span>
          {LEARVEXA_BRAND.name} v{LEARVEXA_BRAND.version} ({LEARVEXA_BRAND.edition}) · {LEARVEXA_BRAND.tagline}
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span>Made in India</span>
          <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 shrink-0" aria-label="heart" />
        </span>
      </footer>
    </div>
  );
};
