import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  Award,
  Bluetooth,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Menu,
  Music,
  PenTool,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  Usb,
} from 'lucide-react';
import { BUILT_IN_LESSONS } from '../lessons/builtInLessons';
import { PAD_META } from '../midi/midiMapper';
import type {
  BackingInstrumentId,
  KitPadId,
  Lesson,
  LessonRecord,
  MidiAdapterStatus,
  PracticeAnalytics,
} from '../types/drum';
import { getCompactConnection } from './MinimalTopBar';

export type HomeTab = 'courses' | 'songs' | 'custom' | 'analytics';

export interface HomeScreenProps {
  lessons: Lesson[];
  records: Record<string, LessonRecord>;
  analytics: PracticeAnalytics;
  activeLessonId: string;
  bleStatus: MidiAdapterStatus;
  usbStatus: MidiAdapterStatus;
  activeTab: HomeTab;
  onTabChange: (tab: HomeTab) => void;
  onOpenMenu: () => void;
  onOpenMidiSetup: () => void;
  onOpenSequencer: () => void;
  onImportMidi: (file: File) => Promise<Lesson>;
  onImportAudioTrack?: (file: File, bpm?: number) => Lesson;
  onDeleteLesson: (lessonId: string) => void;
  onSelectLesson: (lessonId: string) => void;
  onResetAnalytics: () => void;
}

interface UnitDefinition {
  id: string;
  unitNumber: number;
  title: string;
  subtitle: string;
  lessonPrefixes: string[];
  accentBorder: string;
  accentGlow: string;
  badgeBg: string;
}

const UNIT_DEFINITIONS: UnitDefinition[] = [
  {
    id: 'unit-1',
    unitNumber: 1,
    title: 'Ünite 1 — İlk Nabız',
    subtitle: 'Trampet, Kick ve Hi-Hat ile temel vuruş dengesi',
    lessonPrefixes: [
      'lesson-01',
      'lesson-02',
      'lesson-03',
      'lesson-04',
      'lesson-05',
      'lesson-06',
    ],
    accentBorder: 'border-cyan-400/45',
    accentGlow: 'from-cyan-500/18 via-indigo-500/10 to-slate-950/90',
    badgeBg: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50',
  },
  {
    id: 'unit-2',
    unitNumber: 2,
    title: 'Ünite 2 — Koordinasyon & Money Beat',
    subtitle: 'El-ayak eşzamanlılığı ve sekizlik rock nabzı',
    lessonPrefixes: [
      'lesson-07',
      'lesson-08',
      'lesson-09',
      'lesson-10',
      'lesson-11',
      'lesson-12',
    ],
    accentBorder: 'border-indigo-400/45',
    accentGlow: 'from-indigo-500/20 via-purple-500/12 to-slate-950/90',
    badgeBg: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/50',
  },
  {
    id: 'unit-3',
    unitNumber: 3,
    title: 'Ünite 3 — Rock, Ride & Hi-Hat Kontrolü',
    subtitle: 'Çift kick kalıpları, Ride zili ve pedal chick tekniği',
    lessonPrefixes: [
      'lesson-13',
      'lesson-14',
      'lesson-15',
      'lesson-16',
      'lesson-17',
    ],
    accentBorder: 'border-violet-400/45',
    accentGlow: 'from-violet-500/20 via-indigo-500/10 to-slate-950/90',
    badgeBg: 'bg-violet-500/20 text-violet-200 border-violet-400/50',
  },
  {
    id: 'unit-4',
    unitNumber: 4,
    title: 'Ünite 4 — Ataklar (Fill), Pop & Funk',
    subtitle: 'Tom inişleri, senkoplar ve seviye performans parçası',
    lessonPrefixes: [
      'lesson-18',
      'lesson-19',
      'lesson-20',
      'lesson-21',
      'lesson-22',
      'lesson-23',
      'lesson-24',
    ],
    accentBorder: 'border-amber-400/45',
    accentGlow: 'from-amber-500/16 via-purple-500/12 to-slate-950/90',
    badgeBg: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
  },
  {
    id: 'unit-5',
    unitNumber: 5,
    title: 'Ünite 5 — Rudiment & Hız Isınma',
    subtitle: 'Single stroke, double stroke ve paradiddle dayanıklılığı',
    lessonPrefixes: ['lesson-25', 'lesson-26', 'lesson-27'],
    accentBorder: 'border-emerald-400/45',
    accentGlow: 'from-emerald-500/18 via-cyan-500/10 to-slate-950/90',
    badgeBg: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
  },
];

const ALL_PADS: KitPadId[] = [
  'snare',
  'kick',
  'hihat',
  'hihat_pedal',
  'tom1',
  'tom2',
  'tom3',
  'crash',
  'ride',
];

const BACKING_INSTRUMENT_LABELS: Record<BackingInstrumentId, string> = {
  bass: 'Bas',
  guitar_rock: 'Rock Gitar',
  guitar_clean: 'Clean Gitar',
  epiano: 'Rhodes',
};

const DIFFICULTY_META: Record<
  Lesson['difficulty'],
  { label: string; stars: string; badgeClass: string }
> = {
  1: {
    label: 'Kolay',
    stars: '★☆☆',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
  },
  2: {
    label: 'Orta',
    stars: '★★☆',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  },
  3: {
    label: 'İleri',
    stars: '★★★',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/40',
  },
};

function getSongInstruments(lesson: Lesson): BackingInstrumentId[] {
  if (!lesson.backingEvents || lesson.backingEvents.length === 0) {
    return [];
  }
  const seen = new Set<BackingInstrumentId>();
  const instruments: BackingInstrumentId[] = [];
  for (const ev of lesson.backingEvents) {
    if (!seen.has(ev.instrument)) {
      seen.add(ev.instrument);
      instruments.push(ev.instrument);
    }
  }
  return instruments;
}

function buildCourseUnits(lessons: Lesson[]) {
  const builtInPool = lessons.filter((l) => !l.isImported && !l.isSong);
  const source = builtInPool.length > 0 ? builtInPool : BUILT_IN_LESSONS;
  return UNIT_DEFINITIONS.map((def) => {
    const unitLessons = def.lessonPrefixes
      .map((prefix) => source.find((l) => l.id.startsWith(prefix)))
      .filter((l): l is Lesson => Boolean(l));
    return {
      ...def,
      lessons: unitLessons,
    };
  });
}

function findInitialUnitIndex(
  units: ReturnType<typeof buildCourseUnits>,
  records: Record<string, LessonRecord>,
): number {
  const idx = units.findIndex((unit) =>
    unit.lessons.some((lesson) => !records[lesson.id]),
  );
  return idx >= 0 ? idx : 0;
}

function getCarouselStepWidth(el: HTMLElement): number {
  const first = el.children[0] as HTMLElement | undefined;
  const second = el.children[1] as HTMLElement | undefined;
  if (first && second) {
    const delta = second.offsetLeft - first.offsetLeft;
    if (delta > 0) return delta;
  }
  return el.clientWidth * 0.86 + 12;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  lessons,
  records,
  analytics,
  activeLessonId,
  bleStatus,
  usbStatus,
  activeTab,
  onTabChange,
  onOpenMenu,
  onOpenMidiSetup,
  onOpenSequencer,
  onImportMidi,
  onImportAudioTrack,
  onDeleteLesson,
  onSelectLesson,
  onResetAnalytics,
}) => {
  const units = useMemo(() => buildCourseUnits(lessons), [lessons]);
  const [activeUnitIndex, setActiveUnitIndex] = useState<number>(() =>
    findInitialUnitIndex(units, records),
  );
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const midiInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const activeUnitIndexRef = useRef(activeUnitIndex);
  activeUnitIndexRef.current = activeUnitIndex;
  const scrollTargetRef = useRef<number | null>(null);
  const scrollUnlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const isMountedRef = useRef(true);

  const releaseScrollLock = () => {
    scrollTargetRef.current = null;
    if (scrollUnlockTimerRef.current !== null) {
      clearTimeout(scrollUnlockTimerRef.current);
      scrollUnlockTimerRef.current = null;
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (scrollUnlockTimerRef.current !== null) {
        clearTimeout(scrollUnlockTimerRef.current);
        scrollUnlockTimerRef.current = null;
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (activeTab !== 'courses') return;
    const el = carouselRef.current;
    if (!el || el.clientWidth <= 0) return;
    const stepWidth = getCarouselStepWidth(el);
    if (stepWidth <= 0) return;
    releaseScrollLock();
    el.scrollLeft = activeUnitIndexRef.current * stepWidth;
  }, [activeTab]);

  const conn = getCompactConnection(bleStatus, usbStatus);
  const songs = useMemo(
    () => lessons.filter((l) => Boolean(l.isSong)),
    [lessons],
  );
  const customLessons = useMemo(
    () => lessons.filter((l) => Boolean(l.isImported) && !l.isSong),
    [lessons],
  );

  const totalMinutes = Math.max(
    0,
    Math.round(analytics.totalPracticeSeconds / 60),
  );
  const builtInCourseLessons = useMemo(
    () => BUILT_IN_LESSONS.filter((l) => !l.isImported && !l.isSong),
    [],
  );
  const completedBuiltInCount = useMemo(
    () => builtInCourseLessons.filter((l) => Boolean(records[l.id])).length,
    [builtInCourseLessons, records],
  );

  const sortedPads = useMemo(() => {
    return ALL_PADS.map((padId) => {
      const stat = analytics.perPadStats[padId] ?? {
        hit: 0,
        miss: 0,
        deltaSumMs: 0,
        deltaCount: 0,
      };
      const total = stat.hit + stat.miss;
      const accuracy = total > 0 ? Math.round((stat.hit / total) * 100) : null;
      const avgDelta =
        stat.deltaCount > 0 ? Math.round(stat.deltaSumMs / stat.deltaCount) : null;
      return { padId, stat, total, accuracy, avgDelta };
    }).sort((a, b) => {
      if (a.total > 0 && b.total === 0) return -1;
      if (a.total === 0 && b.total > 0) return 1;
      if (b.stat.miss !== a.stat.miss) return b.stat.miss - a.stat.miss;
      const accA = a.accuracy ?? 101;
      const accB = b.accuracy ?? 101;
      if (accA !== accB) return accA - accB;
      return b.total - a.total;
    });
  }, [analytics.perPadStats]);

  const navigateToUnit = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(units.length - 1, nextIndex));
    setActiveUnitIndex(clamped);
    releaseScrollLock();
    const el = carouselRef.current;
    if (el && el.clientWidth > 0) {
      const stepWidth = getCarouselStepWidth(el);
      const targetLeft = clamped * stepWidth;
      if (typeof el.scrollTo === 'function') {
        if (Math.abs(el.scrollLeft - targetLeft) >= 4) {
          scrollTargetRef.current = targetLeft;
          scrollUnlockTimerRef.current = setTimeout(() => {
            scrollTargetRef.current = null;
            scrollUnlockTimerRef.current = null;
          }, 600);
          el.scrollTo({
            left: targetLeft,
            behavior: 'smooth',
          });
        }
      } else {
        el.scrollLeft = targetLeft;
      }
    }
  };

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || el.clientWidth <= 0) return;
    if (scrollTargetRef.current !== null) {
      if (Math.abs(el.scrollLeft - scrollTargetRef.current) < 4) {
        releaseScrollLock();
      }
      return;
    }
    const stepWidth = getCarouselStepWidth(el);
    if (stepWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / stepWidth);
    const clamped = Math.max(0, Math.min(units.length - 1, idx));
    if (clamped !== activeUnitIndex) {
      setActiveUnitIndex(clamped);
    }
  };

  const handleAudioFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onImportAudioTrack?.(file, 100);
  };

  const handleMidiFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    setImporting(true);
    try {
      await onImportMidi(file);
    } catch (err: unknown) {
      if (!isMountedRef.current) return;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'MIDI dosyası ayrıştırılamadı. Kanal 10 davul izi içeren geçerli bir .mid dosyası seçin.';
      setImportError(msg);
    } finally {
      if (isMountedRef.current) {
        setImporting(false);
      }
    }
  };

  const tabs: Array<{ id: HomeTab; label: string; testId: string }> = [
    { id: 'courses', label: 'Kurslar', testId: 'home-tab-courses' },
    { id: 'songs', label: 'Şarkılar', testId: 'home-tab-songs' },
    { id: 'custom', label: 'Özel & MIDI', testId: 'home-tab-custom' },
    { id: 'analytics', label: 'Gelişim', testId: 'home-tab-analytics' },
  ];

  return (
    <div
      data-testid="home-screen"
      className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Top Bar (h-11) */}
      <header className="h-11 shrink-0 w-full bg-[#0B0F1A]/90 border-b border-indigo-500/20 backdrop-blur-md flex items-center justify-between gap-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
        {/* Left: Hamburger Menu */}
        <button
          type="button"
          data-testid="home-menu-btn"
          aria-label="Menü"
          title="Menü"
          onClick={onOpenMenu}
          className="h-8 w-8 rounded-lg bg-slate-900/90 border border-indigo-400/35 hover:border-cyan-400/70 text-slate-100 flex items-center justify-center transition cursor-pointer shrink-0"
        >
          <Menu className="w-4 h-4 text-cyan-300" />
        </button>

        {/* Center: Tabs with neon underline */}
        <nav
          aria-label="Ana Ekran Sekmeleri"
          className="flex items-center gap-2 sm:gap-5 h-full"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={tab.testId}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onTabChange(tab.id)}
                className={`relative h-full px-2 sm:px-3 flex items-center text-xs sm:text-sm font-extrabold tracking-wide transition cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-1 right-1 h-[3px] rounded-full bg-gradient-to-r from-indigo-400 via-purple-400 to-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.75)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Compact BLE/USB Connection Pill */}
        <button
          type="button"
          data-testid="home-midi-btn"
          onClick={onOpenMidiSetup}
          title="BLE-MIDI / USB MIDI Ayarları"
          className="h-7 px-2.5 rounded-full bg-slate-900/85 border border-slate-700/80 hover:border-cyan-400/60 flex items-center gap-1.5 text-[11px] font-semibold text-slate-200 transition cursor-pointer shrink-0"
        >
          <span className={`w-1.5 h-1.5 rounded-full ${conn.dotClass}`} />
          {conn.mode === 'usb' ? (
            <Usb className="w-3.5 h-3.5 text-cyan-400" />
          ) : (
            <Bluetooth className="w-3.5 h-3.5 text-cyan-400" />
          )}
          <span className="truncate max-w-[92px] hidden sm:inline">
            {conn.label}
          </span>
        </button>
      </header>

      {/* Tab Content */}
      {activeTab === 'courses' && (
        <div className="flex-1 min-h-0 flex flex-col justify-center relative py-2">
          {/* Left Gutter Prev Button */}
          <button
            type="button"
            data-testid="home-carousel-prev"
            aria-label="Önceki Ünite"
            disabled={activeUnitIndex === 0}
            onClick={() => navigateToUnit(activeUnitIndex - 1)}
            className="absolute left-1 sm:left-2 top-1/2 -translate-y-1/2 z-20 w-8 h-10 rounded-xl bg-slate-950/85 border border-slate-700/80 hover:border-cyan-400/70 disabled:opacity-30 disabled:pointer-events-none text-slate-100 flex items-center justify-center shadow-lg transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* Right Gutter Next Button */}
          <button
            type="button"
            data-testid="home-carousel-next"
            aria-label="Sonraki Ünite"
            disabled={activeUnitIndex === units.length - 1}
            onClick={() => navigateToUnit(activeUnitIndex + 1)}
            className="absolute right-1 sm:right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-10 rounded-xl bg-slate-950/85 border border-slate-700/80 hover:border-cyan-400/70 disabled:opacity-30 disabled:pointer-events-none text-slate-100 flex items-center justify-center shadow-lg transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {/* Horizontal Scroll-Snap Carousel */}
          <div
            ref={carouselRef}
            onScroll={handleCarouselScroll}
            onPointerDown={releaseScrollLock}
            onTouchStart={releaseScrollLock}
            onWheel={releaseScrollLock}
            data-testid="home-unit-carousel"
            className="flex items-center overflow-x-auto snap-x snap-mandatory px-[7%] gap-3 studio-scroll"
          >
            {units.map((unit, unitIdx) => {
              const isActiveUnit = unitIdx === activeUnitIndex;
              const completedInUnit = unit.lessons.filter((l) =>
                Boolean(records[l.id]),
              ).length;
              const progressPct =
                unit.lessons.length > 0
                  ? Math.round((completedInUnit / unit.lessons.length) * 100)
                  : 0;
              const firstUncompleted = unit.lessons.find(
                (l) => !records[l.id],
              );
              const targetLesson = firstUncompleted ?? unit.lessons[0];

              return (
                <article
                  key={unit.id}
                  data-testid={`unit-card-${unit.id}`}
                  aria-current={isActiveUnit ? 'true' : undefined}
                  className={`w-full shrink-0 snap-center rounded-2xl border bg-gradient-to-br ${unit.accentGlow} ${
                    isActiveUnit
                      ? `${unit.accentBorder} shadow-[0_16px_44px_rgba(0,0,0,0.65)]`
                      : 'border-slate-800/80 opacity-65 scale-[0.98]'
                  } px-4 py-3 flex flex-col justify-between gap-2.5 max-h-[300px] transition`}
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${unit.badgeBg}`}
                        >
                          Ünite {unit.unitNumber} / {units.length}
                        </span>
                        <span className="text-[11px] font-bold text-slate-300 tabular-nums">
                          {completedInUnit}/{unit.lessons.length} Ders
                        </span>
                      </div>
                      <h2 className="text-sm sm:text-base font-black text-white truncate">
                        {unit.title}
                      </h2>
                      <p className="text-[11px] text-slate-400 truncate">
                        {unit.subtitle}
                      </p>
                    </div>

                    {isActiveUnit && targetLesson && (
                      <button
                        type="button"
                        data-testid="home-start-lesson-btn"
                        onClick={() => onSelectLesson(targetLesson.id)}
                        className="shrink-0 h-8 px-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-[0_0_16px_rgba(34,211,238,0.45)] transition cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>
                          {completedInUnit > 0 ? 'Devam Et' : 'Derse Başla'}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Slim Unit Progress Bar */}
                  <div className="w-full h-1.5 rounded-full bg-slate-900/90 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-emerald-400 transition-[width] duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  {/* Single Non-Wrapping Row of Lesson Nodes */}
                  <div className="flex items-center justify-between w-full pt-0.5">
                    {unit.lessons.map((lesson, lessonIdx) => {
                      const record = records[lesson.id];
                      const isCompleted = Boolean(record);
                      const isNextTarget = targetLesson?.id === lesson.id;
                      const isCurrentSelected = activeLessonId === lesson.id;

                      return (
                        <React.Fragment key={lesson.id}>
                          {lessonIdx > 0 && (
                            <div
                              aria-hidden="true"
                              className={`flex-1 min-w-[6px] h-0 border-t-2 border-dotted -mt-4 mx-0.5 ${
                                records[unit.lessons[lessonIdx - 1].id]
                                  ? 'border-emerald-400/70'
                                  : 'border-slate-700/80'
                              }`}
                            />
                          )}

                          <button
                            type="button"
                            data-testid={`unit-lesson-node-${lesson.id}`}
                            onClick={() => onSelectLesson(lesson.id)}
                            title={`${lesson.title} (${lesson.bpm} BPM)`}
                            className="flex flex-col items-center gap-1 w-[62px] sm:w-[72px] shrink-0 group cursor-pointer"
                          >
                            {/* Top Stacked Badge */}
                            <div className="h-4 flex items-center justify-center">
                              {isCompleted && record ? (
                                <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 text-[9px] font-extrabold tabular-nums">
                                  %{record.bestAccuracy}
                                </span>
                              ) : isNextTarget ? (
                                <span className="px-1.5 py-0.2 rounded-full bg-cyan-500/20 border border-cyan-400/70 text-cyan-200 text-[9px] font-extrabold whitespace-nowrap">
                                  Başla &gt;
                                </span>
                              ) : null}
                            </div>

                            {/* Circular Node */}
                            <span
                              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-xs font-black transition ${
                                isCompleted
                                  ? 'bg-emerald-500/25 border-2 border-emerald-400 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.35)] group-hover:scale-105'
                                  : isNextTarget || isCurrentSelected
                                    ? 'bg-cyan-500/25 border-2 border-cyan-400 text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.45)] group-hover:scale-105'
                                    : 'bg-slate-900/90 border border-slate-600/80 text-slate-300 group-hover:border-cyan-400/60 group-hover:text-white'
                              }`}
                            >
                              {isCompleted ? (
                                <Check className="w-4 h-4 stroke-[2.75]" />
                              ) : (
                                lessonIdx + 1
                              )}
                            </span>

                            {/* Lesson Short Title */}
                            <span className="w-full text-[9px] sm:text-[10px] font-semibold text-slate-300 group-hover:text-cyan-200 text-center leading-tight line-clamp-2 h-6">
                              {lesson.title}
                            </span>
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Unit Indicator Dots */}
          <div
            aria-label="Ünite Göstergesi"
            className="flex items-center justify-center gap-1.5 mt-2 shrink-0"
          >
            {units.map((unit, idx) => (
              <button
                key={unit.id}
                type="button"
                aria-label={unit.title}
                onClick={() => navigateToUnit(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === activeUnitIndex
                    ? 'w-5 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.75)]'
                    : 'w-1.5 bg-slate-700 hover:bg-slate-500'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {activeTab === 'songs' && (
        <div
          data-testid="home-songs-view"
          className="flex-1 min-h-0 overflow-y-auto studio-scroll pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]"
        >
          <div className="max-w-5xl mx-auto">
            <div className="px-3 pt-3 pb-0.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-cyan-200/90 flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>
                  Gerçek stüdyo MP3 şarkılar — çevrimdışı çalışır (CC-BY 4.0)
                </span>
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full bg-slate-900/90 border border-slate-700/80 text-[11px] font-bold text-slate-300 tabular-nums">
                  {songs.length} Şarkı
                </span>
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  data-testid="home-upload-mp3-input"
                  onChange={handleAudioFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  data-testid="home-upload-mp3-btn"
                  onClick={() => audioInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 text-emerald-200 text-[11px] font-extrabold flex items-center gap-1.5 shadow-[0_0_10px_rgba(52,211,153,0.2)] transition cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3 h-3 shrink-0" />
                  <span>Kendi MP3&apos;ünü Ekle</span>
                </button>
              </div>
            </div>

            {songs.length === 0 ? (
              <div className="m-3 py-10 px-4 text-center rounded-2xl border border-dashed border-slate-700/80 bg-slate-950/40 text-slate-400 text-xs">
                Henüz şarkı bulunamadı.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3">
                {songs.map((song) => {
                  const rec = records[song.id];
                  const diff = DIFFICULTY_META[song.difficulty];
                  const instruments = getSongInstruments(song);

                  return (
                    <article
                      key={song.id}
                      data-testid={`song-card-${song.id}`}
                      className="p-3 rounded-2xl bg-gradient-to-br from-slate-900/90 via-indigo-950/35 to-slate-950/90 border border-indigo-400/25 hover:border-cyan-400/50 shadow-[0_8px_24px_rgba(0,0,0,0.45)] flex flex-col justify-between gap-2.5 transition"
                    >
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/45 text-indigo-200 text-[10px] font-extrabold uppercase tracking-wider">
                              {song.genre ?? song.category}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${diff.badgeClass}`}
                            >
                              {diff.stars} {diff.label}
                            </span>
                          </div>

                          {rec && (
                            <span
                              data-testid={`song-record-${song.id}`}
                              className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/55 text-emerald-200 text-[10px] font-extrabold tabular-nums"
                            >
                              %{rec.bestAccuracy} • {rec.bestScore}
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-black text-white truncate">
                          {song.title}
                        </h3>
                        <p className="text-[11px] text-slate-400 line-clamp-2 leading-snug">
                          {song.description}
                        </p>

                        {song.audioTrack && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span
                              data-testid={`song-mp3-badge-${song.id}`}
                              className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 text-[10px] font-extrabold shadow-[0_0_8px_rgba(52,211,153,0.2)] whitespace-nowrap"
                            >
                              ♪ Gerçek MP3
                            </span>
                            {song.audioTrack.title && (
                              <span className="text-[10px] text-slate-400 truncate max-w-full">
                                {song.audioTrack.title}
                                {song.audioTrack.artist
                                  ? ` • ${song.audioTrack.artist}`
                                  : ' • Kevin MacLeod'}
                              </span>
                            )}
                          </div>
                        )}

                        {instruments.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            {instruments.map((inst) => (
                              <span
                                key={inst}
                                className="px-1.5 py-0.5 rounded-md bg-slate-800/90 border border-slate-700/80 text-slate-200 text-[10px] font-semibold"
                              >
                                {BACKING_INSTRUMENT_LABELS[inst]}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-800/90 flex items-center justify-between gap-2 text-[11px]">
                        <span className="flex items-center gap-1.5 text-slate-300 font-semibold tabular-nums">
                          <span>{song.bpm} BPM</span>
                          <span aria-hidden="true" className="text-slate-600">
                            •
                          </span>
                          <span>{song.totalMeasures} ölçü</span>
                        </span>

                        <button
                          type="button"
                          data-testid={`song-play-btn-${song.id}`}
                          onClick={() => onSelectLesson(song.id)}
                          className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center gap-1 shadow-[0_0_14px_rgba(34,211,238,0.35)] transition cursor-pointer shrink-0"
                        >
                          <span>Çal →</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'custom' && (
        <div
          data-testid="home-custom-panel"
          className="flex-1 min-h-0 overflow-y-auto studio-scroll px-4 py-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
        >
          <div className="max-w-4xl mx-auto flex flex-col gap-3">
            {/* Actions Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-900/75 border border-indigo-500/25">
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  Özel Ritimler & MIDI İçe Aktar
                </h2>
                <p className="text-[11px] text-slate-400">
                  Kendi adım dizilimini çiz veya .mid (Kanal 10) davul dosyası yükle
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="home-open-sequencer-btn"
                  onClick={onOpenSequencer}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/60 text-indigo-100 font-bold text-xs transition cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5 text-indigo-300" />
                  <span>+ Kendi Ritimini Çiz</span>
                </button>

                <input
                  ref={midiInputRef}
                  type="file"
                  accept=".mid,.midi"
                  data-testid="home-midi-file-input"
                  onChange={handleMidiFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => midiInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs transition cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{importing ? 'Yükleniyor...' : '.mid İçe Aktar'}</span>
                </button>
              </div>
            </div>

            {importError && (
              <div
                role="alert"
                data-testid="home-midi-import-error"
                className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-950/60 border border-rose-500/50 text-rose-200 text-xs"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{importError}</span>
              </div>
            )}

            {customLessons.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-700/80 bg-slate-950/40 text-slate-400 text-xs">
                Henüz özel veya içe aktarılmış bir ritim yok. Yukarıdan yeni bir ritim çizebilir veya .mid dosyası ekleyebilirsin.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {customLessons.map((lesson) => {
                  const rec = records[lesson.id];
                  return (
                    <div
                      key={lesson.id}
                      data-testid={`home-custom-lesson-${lesson.id}`}
                      className="p-3 rounded-2xl bg-slate-900/75 border border-slate-700/80 flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[10px] font-bold uppercase">
                            {lesson.category}
                          </span>
                          <h3 className="mt-1 text-sm font-bold text-white truncate">
                            {lesson.title}
                          </h3>
                          <p className="text-[11px] text-slate-400 line-clamp-1">
                            {lesson.description}
                          </p>
                        </div>

                        <button
                          type="button"
                          data-testid={`home-delete-custom-${lesson.id}`}
                          aria-label={`${lesson.title} dersini sil`}
                          onClick={() => onDeleteLesson(lesson.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/50 transition cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                        <span className="flex items-center gap-1 text-slate-300 font-semibold">
                          <Music className="w-3 h-3 text-cyan-400" />
                          {lesson.bpm} BPM • {lesson.totalMeasures} Ölçü
                        </span>

                        <button
                          type="button"
                          data-testid={`home-play-custom-${lesson.id}`}
                          onClick={() => onSelectLesson(lesson.id)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold transition cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>{rec ? `%${rec.bestAccuracy} • Çal` : 'Çal'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'analytics' && (
        <div
          data-testid="home-analytics-panel"
          className="flex-1 min-h-0 overflow-y-auto studio-scroll px-4 py-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
        >
          <div className="max-w-4xl mx-auto flex flex-col gap-3">
            {/* Summary Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-amber-500/35 flex items-center gap-2.5">
                <Flame className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <div
                    data-testid="home-analytics-streak"
                    className="text-base font-black text-white tabular-nums leading-tight"
                  >
                    {analytics.streakDays} gün
                  </div>
                  <div className="text-[10px] text-slate-400">Günlük Seri</div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-cyan-500/35 flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-cyan-400 shrink-0" />
                <div>
                  <div
                    data-testid="home-analytics-duration"
                    className="text-base font-black text-white tabular-nums leading-tight"
                  >
                    {totalMinutes} dk
                  </div>
                  <div className="text-[10px] text-slate-400">Aktif Süre</div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-emerald-500/35 flex items-center gap-2.5">
                <Award className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <div
                    data-testid="home-analytics-sessions"
                    className="text-base font-black text-white tabular-nums leading-tight"
                  >
                    {analytics.totalSessions}
                  </div>
                  <div className="text-[10px] text-slate-400">Oturum</div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-indigo-500/35 flex items-center gap-2.5">
                <Check className="w-5 h-5 text-indigo-400 shrink-0" />
                <div>
                  <div
                    data-testid="home-analytics-completed"
                    className="text-base font-black text-white tabular-nums leading-tight"
                  >
                    {completedBuiltInCount} / {builtInCourseLessons.length}
                  </div>
                  <div className="text-[10px] text-slate-400">Tamamlanan Ders</div>
                </div>
              </div>
            </div>

            {/* Weakest Pads + Reset */}
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Zayıf Parçalar & Parça Bazlı İsabet
              </h2>
              <button
                type="button"
                data-testid="home-reset-analytics-btn"
                onClick={onResetAnalytics}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-400/60 text-slate-300 hover:text-rose-200 text-[11px] font-semibold transition cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Verileri Sıfırla</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {sortedPads.map(({ padId, stat, accuracy, avgDelta }) => {
                const meta = PAD_META[padId];
                const isWeak =
                  stat.miss > 0 || (accuracy !== null && accuracy < 80);
                return (
                  <div
                    key={padId}
                    data-testid={`home-analytics-pad-${padId}`}
                    className={`p-2 rounded-xl border text-[11px] flex flex-col gap-1 ${
                      isWeak
                        ? 'bg-rose-950/25 border-rose-500/45'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1.5 font-bold text-slate-100">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        {meta.label}
                      </span>
                      <span className="tabular-nums font-bold text-cyan-300">
                        {accuracy === null ? '—' : `%${accuracy}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                      <span>Kaçan: {stat.miss}</span>
                      <span>
                        Ort. Sapma:{' '}
                        {avgDelta === null
                          ? '—'
                          : `${avgDelta > 0 ? `+${avgDelta}` : avgDelta} ms`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
