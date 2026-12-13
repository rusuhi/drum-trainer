import React from 'react';
import {
  BarChart3,
  Bluetooth,
  ChevronLeft,
  ChevronRight,
  Eye,
  ListMusic,
  Pause,
  Play,
  Target,
  Usb,
} from 'lucide-react';
import type {
  GuidedStage,
  Lesson,
  MidiAdapterStatus,
  PracticeSnapshot,
  VisualMode,
} from '../types/drum';

export interface MinimalTopBarProps {
  activeLesson: Lesson;
  snapshot: PracticeSnapshot;
  guidedStage: GuidedStage;
  bleStatus: MidiAdapterStatus;
  usbStatus: MidiAdapterStatus;
  visualMode?: VisualMode;
  onVisualModeChange?: (mode: VisualMode) => void;
  onBackToHome?: () => void;
  hasPrevLesson?: boolean;
  hasNextLesson?: boolean;
  onPrevLesson?: () => void;
  onNextLesson?: () => void;
  onOpenPauseMenu: () => void;
  onOpenMidiSetup: () => void;
  onOpenLessonLibrary: () => void;
  onOpenAnalytics?: () => void;
  onResumeOrStart: () => void;
  onWatchAndListen: () => void;
}

const STAGE_BADGE_META: Record<
  GuidedStage,
  { label: string; badgeClass: string }
> = {
  intro: {
    label: 'Enstrümanları Tanı',
    badgeClass: 'bg-amber-500/15 border-amber-400/50 text-amber-200',
  },
  watch: {
    label: 'İzle ve Dinle',
    badgeClass: 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200',
  },
  play: {
    label: 'Sıra Sende',
    badgeClass: 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200',
  },
  summary: {
    label: 'Ders Özeti',
    badgeClass: 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200',
  },
  free: {
    label: 'Serbest Pratik',
    badgeClass: 'bg-slate-800/80 border-slate-600/70 text-slate-200',
  },
};

export function getCompactConnection(
  bleStatus: MidiAdapterStatus,
  usbStatus: MidiAdapterStatus,
): { label: string; dotClass: string; mode: 'ble' | 'usb' | 'virtual' } {
  if (bleStatus.state === 'connected') {
    return {
      label: bleStatus.deviceName ?? 'BLE Bağlı',
      dotClass: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
      mode: 'ble',
    };
  }
  if (usbStatus.state === 'connected') {
    return {
      label: usbStatus.deviceName ?? 'USB Bağlı',
      dotClass: 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]',
      mode: 'usb',
    };
  }
  return {
    label: 'Kit / MIDI',
    dotClass: 'bg-slate-400',
    mode: 'virtual',
  };
}

const VIEW_MODES: Array<{ mode: VisualMode; label: string; testId: string }> = [
  { mode: 'grid', label: 'Izgara', testId: 'topbar-mode-grid' },
  { mode: 'staff', label: 'Nota', testId: 'topbar-mode-staff' },
  { mode: 'waterfall', label: 'Şelale', testId: 'topbar-mode-waterfall' },
];

export const MinimalTopBar: React.FC<MinimalTopBarProps> = ({
  activeLesson,
  snapshot,
  guidedStage,
  bleStatus,
  usbStatus,
  visualMode = 'grid',
  onVisualModeChange,
  onBackToHome,
  hasPrevLesson = false,
  hasNextLesson = false,
  onPrevLesson,
  onNextLesson,
  onOpenPauseMenu,
  onOpenMidiSetup,
  onOpenLessonLibrary,
  onOpenAnalytics,
  onResumeOrStart,
  onWatchAndListen,
}) => {
  const progressPct =
    snapshot.totalBeats > 0
      ? Math.max(0, Math.min(100, (snapshot.currentBeat / snapshot.totalBeats) * 100))
      : 0;
  const stageMeta = STAGE_BADGE_META[guidedStage];
  const conn = getCompactConnection(bleStatus, usbStatus);
  const effectiveBpm = Math.round(snapshot.effectiveBpm);
  const showQuickPlay =
    snapshot.phase === 'paused' ||
    (guidedStage === 'free' &&
      (snapshot.phase === 'idle' || snapshot.phase === 'completed'));

  return (
    <header className="w-full z-20 shrink-0 bg-[#0B0F1A]/90 border-b border-indigo-500/20 backdrop-blur-md">
      {/* Slim 3px Lesson Progress Bar */}
      <div className="w-full h-[3px] bg-slate-900 overflow-hidden">
        <div
          data-testid="topbar-progress"
          className="h-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-emerald-400 transition-[width] duration-100"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Single Slim Row (h-10) */}
      <div className="h-10 flex items-center justify-between gap-1.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
        {/* Left: Back to Home, Pause/Menu, Active Lesson Title, Stage Pill */}
        <div className="flex items-center gap-1.5 min-w-0">
          {onBackToHome && (
            <button
              type="button"
              data-testid="back-to-home-btn"
              onClick={onBackToHome}
              aria-label="Ana Ekrana Dön"
              title="Ana Ekrana Dön"
              className="h-7 w-7 rounded-lg bg-slate-900/90 border border-slate-700/80 hover:border-cyan-400/70 text-slate-200 flex items-center justify-center text-xs font-bold transition cursor-pointer shrink-0"
            >
              ←
            </button>
          )}

          <button
            type="button"
            data-testid="pause-menu-btn"
            onClick={onOpenPauseMenu}
            aria-label="Duraklat ve Menü"
            title="Duraklat ve Menü"
            className="h-7 w-7 lg:w-auto lg:px-2.5 rounded-lg bg-slate-900/90 border border-indigo-400/35 hover:border-cyan-400/70 text-slate-100 flex items-center justify-center gap-1 text-xs font-bold transition cursor-pointer shrink-0"
          >
            <Pause className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span className="sr-only lg:not-sr-only lg:inline text-[11px] tracking-wide">
              Menü
            </span>
          </button>

          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              data-testid="prev-lesson-btn"
              onClick={onPrevLesson}
              disabled={!hasPrevLesson}
              aria-label="Önceki Ders"
              title="Önceki Ders"
              className="h-7 w-6 rounded-lg bg-slate-900/90 border border-slate-700/80 hover:border-cyan-400/70 disabled:opacity-35 disabled:pointer-events-none text-slate-200 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span
              data-testid="topbar-lesson-title"
              className="text-xs sm:text-sm font-bold text-slate-100 truncate max-w-[104px] sm:max-w-[130px] lg:max-w-[190px]"
              title={activeLesson.title}
            >
              {activeLesson.title}
            </span>
            <button
              type="button"
              data-testid="next-lesson-btn"
              onClick={onNextLesson}
              disabled={!hasNextLesson}
              aria-label="Sonraki Ders"
              title="Sonraki Ders"
              className="h-7 w-6 rounded-lg bg-slate-900/90 border border-slate-700/80 hover:border-cyan-400/70 disabled:opacity-35 disabled:pointer-events-none text-slate-200 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <span
            data-testid="guided-stage-pill"
            className={`hidden xl:inline-flex px-2 py-0.5 rounded-full border text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 ${stageMeta.badgeClass}`}
          >
            {stageMeta.label}
          </span>
        </div>

        {/* Right: Quick Play/Watch, Direct View Mode Switcher, Analytics, BLE/USB badge, Lesson selector, Accuracy & Combo */}
        <div className="flex items-center gap-1 lg:gap-1.5 shrink-0">
          {showQuickPlay && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="topbar-play-btn"
                onClick={onResumeOrStart}
                className="h-7 px-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1 transition cursor-pointer shadow-[0_0_10px_rgba(34,211,238,0.35)]"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{snapshot.phase === 'paused' ? 'Devam' : 'Başlat'}</span>
              </button>
              {guidedStage === 'free' && snapshot.phase === 'idle' && (
                <button
                  type="button"
                  data-testid="topbar-watch-btn"
                  onClick={onWatchAndListen}
                  title="İzle ve Dinle"
                  className="hidden lg:flex h-7 px-2 rounded-lg bg-indigo-500/20 border border-indigo-400/50 hover:border-indigo-300 text-indigo-200 text-[11px] font-semibold items-center gap-1 transition cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  <span>İzle</span>
                </button>
              )}
            </div>
          )}

          {onVisualModeChange && (
            <div
              role="group"
              aria-label="Görünüm Modu"
              className="flex items-center bg-slate-900/90 border border-slate-700/80 rounded-lg p-0.5 shrink-0"
            >
              {VIEW_MODES.map(({ mode, label, testId }) => {
                const isActive = visualMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    data-testid={testId}
                    aria-pressed={isActive}
                    onClick={() => onVisualModeChange(mode)}
                    className={`h-6 px-1.5 rounded-md text-[10px] font-bold transition cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60 shadow-[0_0_8px_rgba(34,211,238,0.25)]'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {onOpenAnalytics && (
            <button
              type="button"
              data-testid="analytics-btn"
              onClick={onOpenAnalytics}
              aria-label="Gelişim Analitiği"
              title="Gelişim Analitiği"
              className="h-7 px-2 rounded-lg bg-slate-900/80 border border-slate-700/80 hover:border-cyan-400/60 flex items-center gap-1 text-[11px] font-semibold text-slate-200 transition cursor-pointer shrink-0"
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="hidden lg:inline">Gelişim</span>
            </button>
          )}

          <button
            type="button"
            data-testid="midi-setup-btn"
            onClick={onOpenMidiSetup}
            title="BLE-MIDI / USB MIDI Ayarları"
            className="h-7 px-2 rounded-full bg-slate-900/80 border border-slate-700/80 hover:border-cyan-400/60 flex items-center gap-1.5 text-[11px] font-medium text-slate-200 transition cursor-pointer"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${conn.dotClass}`} />
            {conn.mode === 'usb' ? (
              <Usb className="w-3 h-3 text-cyan-400" />
            ) : (
              <Bluetooth className="w-3 h-3 text-cyan-400" />
            )}
            <span className="truncate max-w-[78px] hidden lg:inline">
              {conn.label}
            </span>
          </button>

          <button
            type="button"
            data-testid="lesson-library-btn"
            onClick={onOpenLessonLibrary}
            title={`Ders Kütüphanesi (${activeLesson.title})`}
            className="h-7 px-2 rounded-lg bg-slate-900/80 border border-slate-700/80 hover:border-cyan-400/60 flex items-center gap-1 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
          >
            <ListMusic className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="hidden lg:inline">Dersler</span>
            <span className="text-cyan-300 tabular-nums">{effectiveBpm} BPM</span>
          </button>

          <div className="flex items-center gap-2 pl-1.5 border-l border-slate-700/70">
            <div className="flex items-center gap-1 text-slate-100 font-bold text-xs tabular-nums">
              <Target className="w-3.5 h-3.5 text-cyan-400" />
              <span data-testid="hud-accuracy">{snapshot.stats.accuracy}%</span>
            </div>
            <div
              data-testid="hud-combo"
              className="text-emerald-400 font-extrabold text-xs tabular-nums drop-shadow-[0_0_6px_rgba(52,211,153,0.45)]"
            >
              x{snapshot.stats.combo}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
