import React, { useEffect, useMemo } from 'react';
import {
  Award,
  BarChart3,
  Bluetooth,
  Clock,
  Flame,
  Grid,
  Hand,
  Layers,
  Music2,
  Sparkles,
  Timer,
  Usb,
  Volume2,
  VolumeOff,
  X,
  Zap,
} from 'lucide-react';
import { BUILT_IN_LESSONS } from '../lessons/builtInLessons';
import type {
  LessonRecord,
  MidiAdapterStatus,
  PracticeAnalytics,
  VisualMode,
} from '../types/drum';
import { getCompactConnection } from './MinimalTopBar';

export interface SideDrawerProps {
  open: boolean;
  onClose: () => void;
  records: Record<string, LessonRecord>;
  analytics: PracticeAnalytics;
  bleStatus: MidiAdapterStatus;
  usbStatus: MidiAdapterStatus;
  visualMode: VisualMode;
  volume: number;
  metronomeEnabled: boolean;
  backingTrackEnabled: boolean;
  autoSpeedUpEnabled: boolean;
  muteUserHitSynthOnMidi: boolean;
  handsFreePauseEnabled: boolean;
  onOpenAnalytics: () => void;
  onOpenMidiSetup: () => void;
  onVisualModeChange: (mode: VisualMode) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMetronome: () => void;
  onToggleBackingTrack: (enabled: boolean) => void;
  onToggleAutoSpeedUp: (enabled: boolean) => void;
  onToggleMuteUserHitSynthOnMidi: (mute: boolean) => void;
  onToggleHandsFreePause: (enabled: boolean) => void;
}

export const SideDrawer: React.FC<SideDrawerProps> = ({
  open,
  onClose,
  records,
  analytics,
  bleStatus,
  usbStatus,
  visualMode,
  volume,
  metronomeEnabled,
  backingTrackEnabled,
  autoSpeedUpEnabled,
  muteUserHitSynthOnMidi,
  handsFreePauseEnabled,
  onOpenAnalytics,
  onOpenMidiSetup,
  onVisualModeChange,
  onVolumeChange,
  onToggleMetronome,
  onToggleBackingTrack,
  onToggleAutoSpeedUp,
  onToggleMuteUserHitSynthOnMidi,
  onToggleHandsFreePause,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const builtInCourseLessons = useMemo(
    () => BUILT_IN_LESSONS.filter((l) => !l.isImported && !l.isSong),
    [],
  );

  const completedBuiltInCount = useMemo(
    () => builtInCourseLessons.filter((l) => Boolean(records[l.id])).length,
    [builtInCourseLessons, records],
  );

  if (!open) return null;

  const conn = getCompactConnection(bleStatus, usbStatus);
  const totalMinutes = Math.max(
    0,
    Math.round(analytics.totalPracticeSeconds / 60),
  );
  const volumePct = Math.round(volume * 100);

  const stepVolume = (delta: number) => {
    const next = Math.min(
      1,
      Math.max(0, Math.round((volume + delta) * 100) / 100),
    );
    onVolumeChange(next);
  };

  return (
    <div
      data-testid="side-drawer-backdrop"
      className="fixed inset-0 z-50 flex bg-[#060912]/78 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        data-testid="side-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Profil, E-Drum Bağlantısı ve Ayarlar"
        className="w-[310px] sm:w-[340px] max-w-[88vw] h-full overflow-y-auto studio-scroll bg-[#0F1629]/98 border-r border-indigo-400/30 shadow-[20px_0_50px_rgba(0,0,0,0.85)] flex flex-col gap-3.5 p-4 pl-[max(1rem,env(safe-area-inset-left))]"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-2.5 border-b border-indigo-500/20 shrink-0">
          <div>
            <h2 className="text-sm font-black tracking-wide text-white">
              Drum Trainer
            </h2>
            <p className="text-[11px] text-cyan-300/80">
              Profil, E-Drum &amp; Stüdyo Ayarları
            </p>
          </div>
          <button
            type="button"
            data-testid="drawer-close-btn"
            aria-label="Menüyü Kapat"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. Profile & Progress Summary */}
        <section className="rounded-2xl bg-slate-900/80 border border-slate-800 p-3 flex flex-col gap-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Profil &amp; İlerleme Özeti
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="p-2 rounded-xl bg-slate-950/70 border border-amber-500/30">
              <Flame className="w-3.5 h-3.5 text-amber-400 mx-auto mb-0.5" />
              <div
                data-testid="drawer-streak"
                className="text-xs font-black text-white tabular-nums"
              >
                {analytics.streakDays} gün
              </div>
              <div className="text-[9px] text-slate-400">Seri</div>
            </div>

            <div className="p-2 rounded-xl bg-slate-950/70 border border-emerald-500/30">
              <Award className="w-3.5 h-3.5 text-emerald-400 mx-auto mb-0.5" />
              <div
                data-testid="drawer-completed-count"
                className="text-xs font-black text-white tabular-nums"
              >
                {completedBuiltInCount} / {builtInCourseLessons.length}
              </div>
              <div className="text-[9px] text-slate-400">Ders</div>
            </div>

            <div className="p-2 rounded-xl bg-slate-950/70 border border-cyan-500/30">
              <Clock className="w-3.5 h-3.5 text-cyan-400 mx-auto mb-0.5" />
              <div
                data-testid="drawer-active-minutes"
                className="text-xs font-black text-white tabular-nums"
              >
                {totalMinutes} dk
              </div>
              <div className="text-[9px] text-slate-400">Süre</div>
            </div>
          </div>

          <button
            type="button"
            data-testid="drawer-open-analytics-btn"
            onClick={() => {
              onClose();
              onOpenAnalytics();
            }}
            className="w-full py-2 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Detaylı Gelişimi Aç</span>
          </button>
        </section>

        {/* 2. E-Drum Connection */}
        <section className="rounded-2xl bg-slate-900/80 border border-slate-800 p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
              E-Drum Bağlantısı
            </span>
            <span
              data-testid="drawer-connection-badge"
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-200 max-w-[155px] min-w-0"
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${conn.dotClass}`} />
              {conn.mode === 'usb' ? (
                <Usb className="w-3 h-3 text-cyan-400 shrink-0" />
              ) : (
                <Bluetooth className="w-3 h-3 text-cyan-400 shrink-0" />
              )}
              <span className="truncate max-w-[125px]">{conn.label}</span>
            </span>
          </div>

          <button
            type="button"
            data-testid="drawer-open-midi-btn"
            onClick={() => {
              onClose();
              onOpenMidiSetup();
            }}
            className="w-full py-2 px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Bluetooth className="w-3.5 h-3.5" />
            <span>Kit / MIDI &amp; Kalibrasyon Aç</span>
          </button>
        </section>

        {/* 3. Settings (Zero range sliders) */}
        <section className="rounded-2xl bg-slate-900/80 border border-slate-800 p-3 flex flex-col gap-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Ayarlar
          </div>

          {/* Default Visual Mode */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-slate-300">
              Varsayılan Görünüm
            </span>
            <div className="grid grid-cols-3 gap-1 bg-slate-950/90 border border-slate-800 rounded-xl p-1">
              <button
                type="button"
                data-testid="drawer-mode-grid"
                aria-pressed={visualMode === 'grid'}
                onClick={() => onVisualModeChange('grid')}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  visualMode === 'grid'
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/60'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Grid className="w-3 h-3" />
                <span>Izgara</span>
              </button>

              <button
                type="button"
                data-testid="drawer-mode-staff"
                aria-pressed={visualMode === 'staff'}
                onClick={() => onVisualModeChange('staff')}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  visualMode === 'staff'
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/60'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Music2 className="w-3 h-3" />
                <span>Nota</span>
              </button>

              <button
                type="button"
                data-testid="drawer-mode-waterfall"
                aria-pressed={visualMode === 'waterfall'}
                onClick={() => onVisualModeChange('waterfall')}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  visualMode === 'waterfall'
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/60'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>Şelale</span>
              </button>
            </div>
          </div>

          {/* Volume Stepper */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
              <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>Ses</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="drawer-volume-dec"
                aria-label="Sesi Azalt"
                onClick={() => stepVolume(-0.1)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-sm font-bold flex items-center justify-center transition cursor-pointer"
              >
                -
              </button>
              <span
                data-testid="drawer-volume-value"
                className="w-10 text-center text-xs font-extrabold text-white tabular-nums"
              >
                {volumePct}%
              </span>
              <button
                type="button"
                data-testid="drawer-volume-inc"
                aria-label="Sesi Artır"
                onClick={() => stepVolume(0.1)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-sm font-bold flex items-center justify-center transition cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          {/* Feature Toggles */}
          <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800 text-[11px]">
            <button
              type="button"
              data-testid="drawer-metronome-toggle"
              aria-pressed={metronomeEnabled}
              onClick={onToggleMetronome}
              className={`w-full px-3 py-2 rounded-xl border font-semibold flex items-center justify-between transition cursor-pointer ${
                metronomeEnabled
                  ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400'
              }`}
            >
              <span className="flex items-center gap-2">
                <Timer className="w-3.5 h-3.5" />
                <span>Metronom</span>
              </span>
              <span className="font-extrabold">
                {metronomeEnabled ? 'AÇIK' : 'KAPALI'}
              </span>
            </button>

            <button
              type="button"
              data-testid="drawer-backing-toggle"
              aria-pressed={backingTrackEnabled}
              onClick={() => onToggleBackingTrack(!backingTrackEnabled)}
              className={`w-full px-3 py-2 rounded-xl border font-semibold flex items-center justify-between transition cursor-pointer ${
                backingTrackEnabled
                  ? 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400'
              }`}
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Altyapı Müziği</span>
              </span>
              <span className="font-extrabold">
                {backingTrackEnabled ? 'AÇIK' : 'KAPALI'}
              </span>
            </button>

            <button
              type="button"
              data-testid="drawer-speedup-toggle"
              aria-pressed={autoSpeedUpEnabled}
              onClick={() => onToggleAutoSpeedUp(!autoSpeedUpEnabled)}
              className={`w-full px-3 py-2 rounded-xl border font-semibold flex items-center justify-between transition cursor-pointer ${
                autoSpeedUpEnabled
                  ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400'
              }`}
            >
              <span className="flex items-center gap-2">
                <Zap className="w-3.5 h-3.5" />
                <span>Akıllı Hızlandırma</span>
              </span>
              <span className="font-extrabold">
                {autoSpeedUpEnabled ? 'AÇIK' : 'KAPALI'}
              </span>
            </button>

            <button
              type="button"
              data-testid="drawer-mute-synth-toggle"
              aria-pressed={muteUserHitSynthOnMidi}
              onClick={() =>
                onToggleMuteUserHitSynthOnMidi(!muteUserHitSynthOnMidi)
              }
              className={`w-full px-3 py-2 rounded-xl border font-semibold flex items-center justify-between transition cursor-pointer ${
                muteUserHitSynthOnMidi
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400'
              }`}
            >
              <span className="flex items-center gap-2">
                <VolumeOff className="w-3.5 h-3.5" />
                <span>E-Drum Sessiz Teyit</span>
              </span>
              <span className="font-extrabold">
                {muteUserHitSynthOnMidi ? 'AÇIK' : 'KAPALI'}
              </span>
            </button>

            <button
              type="button"
              data-testid="drawer-handsfree-toggle"
              aria-pressed={handsFreePauseEnabled}
              onClick={() => onToggleHandsFreePause(!handsFreePauseEnabled)}
              className={`w-full px-3 py-2 rounded-xl border font-semibold flex items-center justify-between transition cursor-pointer ${
                handsFreePauseEnabled
                  ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400'
              }`}
            >
              <span className="flex items-center gap-2">
                <Hand className="w-3.5 h-3.5" />
                <span>Bagetle Menü Kontrolü</span>
              </span>
              <span className="font-extrabold">
                {handsFreePauseEnabled ? 'AÇIK' : 'KAPALI'}
              </span>
            </button>
          </div>
        </section>
      </aside>
    </div>
  );
};
