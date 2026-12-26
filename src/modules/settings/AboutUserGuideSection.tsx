import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  Briefcase,
  Check,
  Database,
  Footprints,
  Search,
  ShieldCheck,
  SlidersHorizontal,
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

const CUSTOMIZE_ID = '__customize_modules__';

export const AboutUserGuideSection: React.FC = () => {
  const [lang, setLang] = useState<GuideLang>('hi');
  const [selectedGroup, setSelectedGroup] = useState<GuideGroupId>('all');
  const [selectedId, setSelectedId] = useState<string>(CUSTOMIZE_ID);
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
    selectedId === CUSTOMIZE_ID
      ? null
      : filteredGuides.find((g) => g.id === selectedId) ||
        filteredGuides[0] ||
        null;

  const ActiveIcon = activeGuide?.icon || SlidersHorizontal;

  const presets = [
    {
      name: 'Pure Study',
      desc:
        lang === 'hi'
          ? 'Focus, Attendance, Plan, Timetable, PDF — बिना किसी शोर के।'
          : 'Focus, Attendance, Plan, Timetable & PDF — zero distractions.',
    },
    {
      name: 'Exam + OMR',
      desc:
        lang === 'hi'
          ? 'Focus, Calc Speed, OMR Sheet, Analytics, Calculator, PDF।'
          : 'Focus, Calc Speed, OMR Sheet, Analytics, Calculator & PDF.',
    },
    {
      name: 'All Modules',
      desc:
        lang === 'hi'
          ? 'सभी 15 मॉड्यूल, टूल्स, अलार्म, स्कैनर व Rest & Exercise चालू।'
          : 'All 15 modules, tools, alarms, scanner & Rest & Exercise active.',
    },
  ];

  const customizeSteps =
    lang === 'hi'
      ? [
          'Settings खोलें और "Modules" सेक्शन में जाएँ।',
          'Pure Study, Exam + OMR, या All Modules प्रीसेट एक टैप में चुनें।',
          'या किसी भी मॉड्यूल पर टैप करके उसे अपनी ज़रूरत के अनुसार ON / OFF करें।',
          'Rest & Exercise के अंदर "Modules" बटन से केवल ज़रूरी टूल्स (Run GPS, Yoga, Breathing, Sleep, Water) रखें।',
          'कोई भी मॉड्यूल छुपाने से उसका सेव डेटा डिलीट नहीं होता — कभी भी वापस चालू कर सकते हैं।',
        ]
      : [
          'Open Settings and navigate to the Modules section.',
          'Pick a preset in one tap: Pure Study, Exam + OMR, or All Modules.',
          'Or toggle any individual module ON or OFF to match your routine.',
          'Inside Rest & Exercise, tap Modules to keep only essentials (Run GPS, Yoga, Breathing, Sleep, Water).',
          'Hiding a module never deletes your saved data — re-enable anytime.',
        ];

  const featuredToolCards = [
    {
      id: 'alarm',
      icon: AlarmClock,
      title: lang === 'hi' ? 'Smart Alarm & Sleep' : 'Smart Alarm & Sleep',
      detail:
        lang === 'hi'
          ? 'Math, Memory, Typing, Shake, QR, Power Nap, Wake-Up Check, Sleep Cycles व ऑफ़लाइन साउंड्स।'
          : 'Math, Memory, Typing, Shake, QR, Power Nap, Wake-Up Check, Sleep Cycles & offline sounds.',
    },
    {
      id: 'job-utility',
      icon: Briefcase,
      title: lang === 'hi' ? 'Photo Studio & PDF Suite' : 'Photo Studio & PDF Suite',
      detail:
        lang === 'hi'
          ? 'All-in-One क्रॉप, W×H, KB, Name/Date स्ट्रिप + PDF Merge, Delete, Watermark, Page No. & Compress।'
          : 'All-in-One crop, W×H, KB, Name/Date strip + PDF Merge, Delete, Watermark, Page No. & Compress.',
    },
    {
      id: 'health',
      icon: Footprints,
      title: lang === 'hi' ? 'Rest & Exercise (GPS)' : 'Rest & Exercise (GPS)',
      detail:
        lang === 'hi'
          ? 'Run & Walk लाइव GPS, Exercise & Yoga, Breathing, Eye/Posture ब्रेक, Sleep & Water।'
          : 'Live GPS Run & Walk, Exercise & Yoga, Breathing, Eye/Posture breaks, Sleep & Water.',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Compact Premium Header */}
      <section className="relative overflow-hidden rounded-3xl premium-hero-surface border border-[#00D68F]/25 p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full blur-3xl opacity-20"
          style={{
            background:
              'radial-gradient(circle, rgba(0,214,143,0.6) 0%, transparent 72%)',
          }}
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2.5 min-w-0">
            <LearvexaLogo size="md" />
            <p className="text-xs sm:text-[13px] text-[#929B9B] leading-relaxed max-w-2xl">
              {lang === 'hi'
                ? LEARVEXA_BRAND.aboutDescriptionHi
                : LEARVEXA_BRAND.aboutDescription}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-medium text-[#F5F7F7]/85">
              <span className="inline-flex items-center gap-1.5 text-[#00D68F]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00D68F]" aria-hidden="true" />
                {LEARVEXA_BRAND.origin}
              </span>
              <span className="text-[#929B9B]/60" aria-hidden="true">·</span>
              <span className="text-[#929B9B]">
                {lang === 'hi'
                  ? 'पूर्ण ऑफ़लाइन · बिना अकाउंट व विज्ञापन'
                  : '100% Offline · No Account or Ads'}
              </span>
              <span className="text-[#929B9B]/60" aria-hidden="true">·</span>
              <span className="text-[#929B9B]">
                {lang === 'hi'
                  ? 'Android फ़ोन और टैबलेट के लिए निर्मित'
                  : 'Built for Android Phones & Tablets'}
              </span>
            </div>
          </div>

          <div
            className="inline-flex p-1 rounded-xl bg-[#0D1012] border border-white/[0.1] self-start sm:self-auto shrink-0"
            role="group"
            aria-label="Guide language toggle"
          >
            <button
              type="button"
              onClick={() => setLang('hi')}
              aria-pressed={lang === 'hi'}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                lang === 'hi'
                  ? 'bg-[#00D68F] text-[#050607]'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              हिन्दी
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              aria-pressed={lang === 'en'}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                lang === 'en'
                  ? 'bg-[#00D68F] text-[#050607]'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          role="tablist"
          aria-label="Filter guide modules"
        >
          {GUIDE_GROUPS.map((grp) => {
            const isActive = selectedGroup === grp.id;
            return (
              <button
                key={grp.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setSelectedGroup(grp.id);
                  if (grp.id !== 'all' && selectedId === CUSTOMIZE_ID) {
                    const firstInGroup = MODULE_GUIDES.find((m) => m.group === grp.id);
                    if (firstInGroup) setSelectedId(firstInGroup.id);
                  }
                }}
                className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                  isActive
                    ? 'bg-[#00D68F]/14 border-[#00D68F]/45 text-[#F5F7F7]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                {grp.label[lang]}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-[#929B9B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              lang === 'hi' ? 'टूल या मॉड्यूल खोजें...' : 'Search tools or modules...'
            }
            className="w-full min-h-[36px] rounded-xl bg-[#121719] border border-white/[0.08] pl-8 pr-8 text-xs text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]/60"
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

      {/* Main Split Directory + Editorial Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside className="lg:col-span-4 rounded-2xl bg-[#121719] border border-white/[0.08] p-2.5 space-y-1 max-h-[360px] lg:max-h-[720px] overflow-y-auto">
          <button
            type="button"
            onClick={() => setSelectedId(CUSTOMIZE_ID)}
            className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors flex items-center gap-3 ${
              selectedId === CUSTOMIZE_ID
                ? 'bg-[#00D68F]/12 border-[#00D68F]/40 text-[#F5F7F7]'
                : 'bg-transparent border-transparent hover:bg-[#0D1012] text-[#929B9B] hover:text-[#F5F7F7]'
            }`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                selectedId === CUSTOMIZE_ID
                  ? 'bg-[#00D68F]/18 border-[#00D68F]/35 text-[#00D68F]'
                  : 'bg-[#0D1012] border-white/[0.06] text-[#929B9B]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#F5F7F7] truncate">
                {lang === 'hi' ? 'मॉड्यूल कस्टमाइज़ करें' : 'Customize Modules'}
              </div>
              <p className="text-[11px] text-[#929B9B] truncate">
                {lang === 'hi' ? 'प्रीसेट व ON/OFF कंट्रोल' : 'Presets & ON/OFF controls'}
              </p>
            </div>
          </button>

          {filteredGuides.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-2">
              <p className="text-xs text-[#929B9B]">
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
                {lang === 'hi' ? 'रीसेट करें' : 'Reset'}
              </button>
            </div>
          ) : (
            filteredGuides.map((guide) => {
              const Icon = guide.icon;
              const isSelected = activeGuide?.id === guide.id;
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
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                      isSelected
                        ? 'bg-[#00D68F]/18 border-[#00D68F]/35 text-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.06] text-[#929B9B]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span className="text-[10px] font-mono tabular-nums text-[#929B9B]/75 shrink-0">
                        {guide.number}
                      </span>
                      <span className="text-xs font-semibold text-[#F5F7F7] truncate">
                        {guide.title[lang]}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#929B9B] truncate">
                      {guide.subtitle[lang]}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </aside>

        <article className="lg:col-span-8 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 sm:p-6 space-y-5">
          {selectedId === CUSTOMIZE_ID || !activeGuide ? (
            <>
              <header className="flex items-center gap-3.5 pb-4 border-b border-white/[0.08]">
                <div className="w-11 h-11 rounded-2xl bg-[#00D68F]/14 border border-[#00D68F]/30 flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-5 h-5 text-[#00D68F]" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-xl font-bold tracking-tight text-[#F5F7F7]">
                    {lang === 'hi'
                      ? 'ऐप को अपने हिसाब से कस्टमाइज़ करें'
                      : 'Customize LEARVEXA Your Way'}
                  </h3>
                  <p className="text-xs text-[#929B9B]">
                    {lang === 'hi'
                      ? 'सिर्फ वही मॉड्यूल व टूल्स रखें जो आप रोज़ इस्तेमाल करते हैं।'
                      : 'Keep only the modules and tools you actually use every day.'}
                  </p>
                </div>
              </header>

              {/* 3 Preset Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {presets.map((p) => (
                  <div
                    key={p.name}
                    className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-1"
                  >
                    <div className="text-xs font-semibold text-[#00D68F]">
                      {p.name}
                    </div>
                    <p className="text-[11px] text-[#929B9B] leading-relaxed">
                      {p.desc}
                    </p>
                  </div>
                ))}
              </div>

              {/* Steps */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-[#F5F7F7]">
                  {lang === 'hi' ? 'कस्टमाइज़ करने के स्टेप्स' : 'How to Customize'}
                </h4>
                <ol className="space-y-2.5">
                  {customizeSteps.map((stepText, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 text-xs sm:text-sm text-[#F5F7F7]/90 leading-relaxed"
                    >
                      <span className="w-6 h-6 rounded-lg bg-[#00D68F]/12 border border-[#00D68F]/25 text-[#00D68F] font-mono tabular-nums text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="pt-0.5">{stepText}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Highlighted Power Tools */}
              <div className="space-y-2.5 pt-4 border-t border-white/[0.06]">
                <h4 className="text-xs font-semibold text-[#F5F7F7]">
                  {lang === 'hi' ? 'प्रमुख बिल्ट-इन टूल्स' : 'Key Built-In Tools'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {featuredToolCards.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => {
                          setSelectedGroup('all');
                          setSelectedId(card.id);
                        }}
                        className="text-left rounded-xl bg-[#0D1012] border border-white/[0.08] hover:border-[#00D68F]/45 p-3.5 space-y-1.5 transition-colors group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Icon className="w-4 h-4 text-[#00D68F]" />
                          <ArrowRight className="w-3.5 h-3.5 text-[#929B9B] group-hover:text-[#00D68F] transition-colors" />
                        </div>
                        <div className="text-xs font-semibold text-[#F5F7F7]">
                          {card.title}
                        </div>
                        <p className="text-[11px] text-[#929B9B] leading-relaxed">
                          {card.detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              <header className="flex items-start gap-3.5 pb-4 border-b border-white/[0.08]">
                <div className="w-11 h-11 rounded-2xl bg-[#00D68F]/14 border border-[#00D68F]/30 flex items-center justify-center shrink-0">
                  <ActiveIcon className="w-5 h-5 text-[#00D68F]" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#929B9B]">
                    <span className="font-mono tabular-nums text-[#00D68F] font-semibold">
                      {activeGuide.number}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{GROUP_NAMES[activeGuide.group][lang]}</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold tracking-tight text-[#F5F7F7]">
                    {activeGuide.title[lang]}
                  </h3>
                  <p className="text-xs text-[#929B9B]">
                    {activeGuide.subtitle[lang]}
                  </p>
                </div>
              </header>

              {/* Overview */}
              <p className="text-xs sm:text-sm text-[#929B9B] leading-relaxed">
                {activeGuide.whatItDoes[lang]}
              </p>

              {/* Key Features & Tools */}
              <div className="rounded-2xl bg-[#0D1012] border border-white/[0.06] p-4 space-y-2.5">
                <h4 className="text-xs font-semibold text-[#F5F7F7]">
                  {lang === 'hi' ? 'शामिल टूल्स व फीचर्स' : 'Included Tools & Features'}
                </h4>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeGuide.highlights[lang].map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-[#F5F7F7]/90 leading-snug"
                    >
                      <Check className="w-3.5 h-3.5 text-[#00D68F] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* How to Open */}
              <div className="space-y-1">
                <h4 className="text-xs font-semibold text-[#00D68F]">
                  {lang === 'hi' ? 'कैसे खोलें' : 'How to Open'}
                </h4>
                <p className="text-xs sm:text-sm text-[#929B9B] leading-relaxed">
                  {activeGuide.howToOpen[lang]}
                </p>
              </div>

              {/* Step-by-Step */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-[#00D68F]">
                  {lang === 'hi' ? 'स्टेप-बाय-स्टेप उपयोग' : 'Step-by-Step Usage'}
                </h4>
                <ol className="space-y-2">
                  {activeGuide.steps[lang].map((stepText, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 text-xs sm:text-sm text-[#F5F7F7]/90 leading-relaxed"
                    >
                      <span className="w-6 h-6 rounded-lg bg-[#00D68F]/12 border border-[#00D68F]/25 text-[#00D68F] font-mono tabular-nums text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="pt-0.5">{stepText}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Key Controls */}
              {activeGuide.buttons.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-4 border-t border-white/[0.06]">
                  {activeGuide.buttons.map((btn, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3 space-y-0.5"
                    >
                      <div className="text-xs font-semibold text-[#F5F7F7]">
                        {btn.name[lang]}
                      </div>
                      <p className="text-[11px] text-[#929B9B] leading-relaxed">
                        {btn.action[lang]}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Compact Data & Permission Note */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-white/[0.06] text-[11px]">
                <div className="flex items-start gap-2 text-[#929B9B]">
                  <Database className="w-3.5 h-3.5 text-[#00D68F] shrink-0 mt-0.5" />
                  <span>{activeGuide.dataManagement[lang]}</span>
                </div>
                <div className="flex items-start gap-2 text-[#929B9B]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#438BFF] shrink-0 mt-0.5" />
                  <span>{activeGuide.permissions[lang]}</span>
                </div>
              </div>
            </>
          )}
        </article>
      </div>
    </div>
  );
};
