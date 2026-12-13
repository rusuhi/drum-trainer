import React, { useEffect, useRef } from 'react';
import {
  Bluetooth,
  Eye,
  Gauge,
  Grid,
  ListMusic,
  Music,
  Music2,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  VolumeOff,
  X,
  Layers,
} from 'lucide-react';
import { PAD_META } from '../midi/midiMapper';
import type {
  GapClickMode,
  KitPadId,
  Lesson,
  PracticeSnapshot,
  VisualMode,
} from '../types/drum';

export interface PauseMenuModalProps {
  open: boolean;
  activeLesson: Lesson;
  snapshot: PracticeSnapshot;
  visualMode: VisualMode;
  volume: number;
  guidedFlowEnabled: boolean;
  muteUserHitSynthOnMidi: boolean;
  autoSpeedUpEnabled?: boolean;
  gapClickMode?: GapClickMode;
  backingTrackEnabled?: boolean;
  backingTrackVolume?: number;
  activeLessonPadIds?: KitPadId[];
  handsFreePauseEnabled?: boolean;
  onResume: () => void;
  onReplay: () => void;
  onWatchAndListen: () => void;
  onOpenLessons: () => void;
  onOpenMidiSetup: () => void;
  onVisualModeChange: (mode: VisualMode) => void;
  onTempoScaleChange: (scale: number) => void;
  onToggleWaitMode: () => void;
  onToggleMetronome: () => void;
  onToggleGuidedFlow: () => void;
  onToggleMuteUserHitSynthOnMidi: (mute: boolean) => void;
  onVolumeChange: (volume: number) => void;
  onToggleAutoSpeedUp?: (enabled: boolean) => void;
  onGapClickModeChange?: (mode: GapClickMode) => void;
  onToggleBackingTrack?: (enabled: boolean) => void;
  onBackingTrackVolumeChange?: (volume: number) => void;
  onToggleMutePad?: (padId: KitPadId) => void;
}

export const PauseMenuModal: React.FC<PauseMenuModalProps> = ({
  open,
  activeLesson,
  snapshot,
  visualMode,
  volume,
  guidedFlowEnabled,
  muteUserHitSynthOnMidi,
  onResume,
  onReplay,
  onWatchAndListen,
  onOpenLessons,
  onOpenMidiSetup,
  onVisualModeChange,
  onTempoScaleChange,
  onToggleWaitMode,
  onToggleMetronome,
  onToggleGuidedFlow,
  onToggleMuteUserHitSynthOnMidi,
  onVolumeChange,
  autoSpeedUpEnabled = false,
  gapClickMode = snapshot.gapClickMode ?? 'off',
  backingTrackEnabled = false,
  backingTrackVolume = 0.55,
  activeLessonPadIds = [],
  handsFreePauseEnabled = true,
  onToggleAutoSpeedUp,
  onGapClickModeChange,
  onToggleBackingTrack,
  onBackingTrackVolumeChange,
  onToggleMutePad,
}) => {
  const lastNonZeroVolumeRef = useRef(0.85);

  useEffect(() => {
    if (volume > 0.01) {
      lastNonZeroVolumeRef.current = volume;
    }
  }, [volume]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onResume();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onResume]);

  if (!open) return null;

  const tempoPct = Math.round(snapshot.tempoScale * 100);
  const volumePct = Math.round(volume * 100);
  const backingVolPct = Math.round(backingTrackVolume * 100);
  const isMuted = volume <= 0.01;
  const mutedPads = snapshot.mutedPads ?? [];

  const handleToggleMute = () => {
    if (isMuted) {
      const restored = lastNonZeroVolumeRef.current > 0.01
        ? lastNonZeroVolumeRef.current
        : 0.85;
      onVolumeChange(Math.round(restored * 100) / 100);
    } else {
      onVolumeChange(0);
    }
  };

  const stepVolume = (delta: number) => {
    const next = Math.min(1, Math.max(0, Math.round((volume + delta) * 100) / 100));
    onVolumeChange(next);
  };

  const stepTempo = (delta: number) => {
    const next = Math.min(
      1.25,
      Math.max(0.5, Math.round((snapshot.tempoScale + delta) * 100) / 100),
    );
    onTempoScaleChange(next);
  };

  const stepBackingVolume = (delta: number) => {
    const next = Math.min(
      1,
      Math.max(0, Math.round((backingTrackVolume + delta) * 100) / 100),
    );
    onBackingTrackVolumeChange?.(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#070B14]/82 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Duraklat ve Ayarlar Menüsü"
      data-testid="pause-menu-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onResume();
      }}
    >
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#0F1629]/95 border border-indigo-400/30 shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-indigo-500/20 bg-slate-950/60 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
              {activeLesson.title}
            </h2>
            <p className="text-[11px] text-indigo-200/70">
              Baget / Pedalla yönetim: Devam için Snare, Tekrar için Kick
            </p>
          </div>
          <button
            type="button"
            onClick={onResume}
            aria-label="Menüyü Kapat"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto studio-scroll p-3.5 sm:p-4 flex flex-col gap-3.5">
          {/* Primary InstaDrum Hands-Free Action Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <button
              type="button"
              data-testid="pause-resume-btn"
              onClick={onResume}
              className="col-span-1 flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-amber-400/15 border-2 border-amber-400/80 hover:bg-amber-400/25 text-amber-100 transition cursor-pointer neon-snare-ring"
            >
              <Play className="w-5 h-5 text-amber-300 fill-current" />
              <span className="text-xs font-extrabold tracking-wide">Devam Et</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-400/25 border border-amber-300/60 text-[10px] font-black text-amber-200">
                → SNARE
              </span>
            </button>

            <button
              type="button"
              data-testid="pause-replay-btn"
              onClick={onReplay}
              className="col-span-1 flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-emerald-400/15 border-2 border-emerald-400/80 hover:bg-emerald-400/25 text-emerald-100 transition cursor-pointer neon-kick-ring"
            >
              <RotateCcw className="w-5 h-5 text-emerald-300" />
              <span className="text-xs font-extrabold tracking-wide">Tekrar Çal</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-400/25 border border-emerald-300/60 text-[10px] font-black text-emerald-200">
                ↻ KICK
              </span>
            </button>

            <button
              type="button"
              data-testid="pause-watch-btn"
              onClick={onWatchAndListen}
              className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-indigo-500/15 border border-indigo-400/50 hover:border-indigo-300 hover:bg-indigo-500/25 text-indigo-100 transition cursor-pointer"
            >
              <Eye className="w-5 h-5 text-indigo-300" />
              <span className="text-xs font-bold">İzle & Dinle</span>
              <span className="text-[10px] text-indigo-300/80">Otomatik Demo</span>
            </button>

            <button
              type="button"
              data-testid="pause-lessons-btn"
              onClick={onOpenLessons}
              className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-slate-900/80 border border-slate-700 hover:border-cyan-400/60 text-slate-100 transition cursor-pointer"
            >
              <ListMusic className="w-5 h-5 text-cyan-400" />
              <span className="text-xs font-bold">Dersler</span>
              <span className="text-[10px] text-slate-400">Kütüphane</span>
            </button>

            <button
              type="button"
              data-testid="pause-midi-btn"
              onClick={onOpenMidiSetup}
              className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-slate-900/80 border border-slate-700 hover:border-cyan-400/60 text-slate-100 transition cursor-pointer"
            >
              <Bluetooth className="w-5 h-5 text-cyan-400" />
              <span className="text-xs font-bold">MIDI & Kit Ayarları</span>
              <span className="text-[10px] text-slate-400">BLE / USB / Learn</span>
            </button>
          </div>

          {/* Compact Settings Strip */}
          <div className="rounded-2xl bg-slate-950/70 border border-slate-800/90 p-3 flex flex-col gap-3">
            {/* Visual Mode Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-400 mr-1">
                  Görünüm:
                </span>
                <div className="flex items-center bg-slate-900 border border-slate-700/80 rounded-full p-0.5">
                  <button
                    type="button"
                    data-testid="mode-grid"
                    onClick={() => onVisualModeChange('grid')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      visualMode === 'grid'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/60 neon-cyan-glow'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Grid className="w-3 h-3" />
                    <span>Izgara</span>
                  </button>
                  <button
                    type="button"
                    data-testid="mode-staff"
                    onClick={() => onVisualModeChange('staff')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      visualMode === 'staff'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/60 neon-cyan-glow'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Music2 className="w-3 h-3" />
                    <span>Nota</span>
                  </button>
                  <button
                    type="button"
                    data-testid="mode-waterfall"
                    onClick={() => onVisualModeChange('waterfall')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      visualMode === 'waterfall'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/60 neon-cyan-glow'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    <span>Şelale</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Volume & Tempo Steppers */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80 text-[11px]">
              {/* Volume Stepper */}
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-medium mr-0.5">Ses</span>
                <button
                  type="button"
                  data-testid="volume-mute-toggle"
                  onClick={handleToggleMute}
                  aria-pressed={isMuted}
                  aria-label={isMuted ? 'Sesi Aç' : 'Sesi Kapat'}
                  className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center transition cursor-pointer ${
                    isMuted
                      ? 'bg-rose-500/20 border-rose-400/60 text-rose-300'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-cyan-400'
                  }`}
                >
                  {isMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  data-testid="volume-dec"
                  onClick={() => stepVolume(-0.1)}
                  aria-label="Sesi Azalt"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center justify-center text-sm font-bold transition cursor-pointer"
                >
                  -
                </button>
                <span
                  data-testid="volume-value"
                  className="font-bold text-slate-100 tabular-nums w-10 text-center"
                >
                  {volumePct}%
                </span>
                <button
                  type="button"
                  data-testid="volume-inc"
                  onClick={() => stepVolume(0.1)}
                  aria-label="Sesi Artır"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center justify-center text-sm font-bold transition cursor-pointer"
                >
                  +
                </button>
              </div>

              {/* Tempo Stepper */}
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-medium mr-0.5">Tempo</span>
                <button
                  type="button"
                  data-testid="tempo-dec"
                  onClick={() => stepTempo(-0.05)}
                  aria-label="Tempo Azalt"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center justify-center text-sm font-bold transition cursor-pointer"
                >
                  -
                </button>
                <span
                  data-testid="tempo-value"
                  className="font-bold text-cyan-300 tabular-nums w-11 text-center"
                >
                  %{tempoPct}
                </span>
                <button
                  type="button"
                  data-testid="tempo-inc"
                  onClick={() => stepTempo(0.05)}
                  aria-label="Tempo Artır"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center justify-center text-sm font-bold transition cursor-pointer"
                >
                  +
                </button>
                {tempoPct !== 100 && (
                  <button
                    type="button"
                    data-testid="tempo-reset"
                    onClick={() => onTempoScaleChange(1)}
                    className="min-h-[40px] px-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 font-bold transition cursor-pointer"
                  >
                    100%
                  </button>
                )}
              </div>
            </div>

            {/* Feature Toggles Row */}
            <div className="flex flex-col gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="wait-mode-toggle"
                  onClick={onToggleWaitMode}
                  aria-pressed={snapshot.waitMode}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-semibold transition cursor-pointer ${
                    snapshot.waitMode
                      ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      snapshot.waitMode ? 'bg-amber-400' : 'bg-slate-500'
                    }`}
                  />
                  <span>Bekleme Modu</span>
                </button>

                <button
                  type="button"
                  data-testid="metronome-toggle"
                  onClick={onToggleMetronome}
                  aria-pressed={snapshot.metronomeEnabled}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-semibold transition cursor-pointer ${
                    snapshot.metronomeEnabled
                      ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <Timer className="w-3 h-3" />
                  <span>Metronom</span>
                </button>

                <button
                  type="button"
                  data-testid="guided-flow-toggle"
                  onClick={onToggleGuidedFlow}
                  aria-pressed={guidedFlowEnabled}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-semibold transition cursor-pointer ${
                    guidedFlowEnabled
                      ? 'bg-indigo-500/25 border-indigo-400/70 text-indigo-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>
                    {guidedFlowEnabled
                      ? 'Rehberli Akış: AÇIK'
                      : 'Rehberli Akış: KAPALI'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="pause-mute-synth-toggle"
                  onClick={() =>
                    onToggleMuteUserHitSynthOnMidi(!muteUserHitSynthOnMidi)
                  }
                  aria-pressed={muteUserHitSynthOnMidi}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-semibold transition cursor-pointer ${
                    muteUserHitSynthOnMidi
                      ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <VolumeOff className="w-3 h-3" />
                  <span>E-Drum Sessiz Teyit</span>
                </button>

                <button
                  type="button"
                  data-testid="auto-speedup-toggle"
                  onClick={() => onToggleAutoSpeedUp?.(!autoSpeedUpEnabled)}
                  aria-pressed={autoSpeedUpEnabled}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-semibold transition cursor-pointer ${
                    autoSpeedUpEnabled
                      ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <Gauge className="w-3 h-3" />
                  <span>Akıllı Hızlandırma (+%5)</span>
                </button>
              </div>

              {/* Gap Click & Backing Track Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-400 font-medium mr-1">Gap Click:</span>
                  {(
                    [
                      { mode: 'off', testId: 'gap-click-off', label: 'Kapalı' },
                      { mode: '3+1', testId: 'gap-click-3-1', label: '3+1 Ölçü' },
                      { mode: '2+2', testId: 'gap-click-2-2', label: '2+2 Ölçü' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.mode}
                      type="button"
                      data-testid={item.testId}
                      aria-pressed={gapClickMode === item.mode}
                      onClick={() => onGapClickModeChange?.(item.mode)}
                      className={`px-2.5 py-1 rounded-full border font-semibold transition cursor-pointer ${
                        gapClickMode === item.mode
                          ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-start sm:justify-end gap-1.5">
                  <button
                    type="button"
                    data-testid="backing-track-toggle"
                    aria-pressed={backingTrackEnabled}
                    onClick={() => onToggleBackingTrack?.(!backingTrackEnabled)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-semibold transition cursor-pointer ${
                      backingTrackEnabled
                        ? 'bg-indigo-500/25 border-indigo-400/70 text-indigo-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    <Music className="w-3 h-3" />
                    <span>
                      Altyapı Müziği: {backingTrackEnabled ? 'Açık' : 'Kapalı'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="backing-vol-dec"
                    aria-label="Altyapı Sesini Azalt"
                    onClick={() => stepBackingVolume(-0.1)}
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center justify-center text-sm font-bold transition cursor-pointer"
                  >
                    -
                  </button>
                  <span
                    data-testid="backing-vol-value"
                    className="font-bold text-indigo-200 tabular-nums w-10 text-center"
                  >
                    {backingVolPct}%
                  </span>
                  <button
                    type="button"
                    data-testid="backing-vol-inc"
                    aria-label="Altyapı Sesini Artır"
                    onClick={() => stepBackingVolume(0.1)}
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center justify-center text-sm font-bold transition cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Uzuv İzolasyonu (Mute Pads) */}
              {activeLessonPadIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
                  <span className="text-slate-400 font-medium mr-1">
                    Uzuv İzolasyonu (Parça Kapat):
                  </span>
                  {activeLessonPadIds.map((padId) => {
                    const isPadMuted = mutedPads.includes(padId);
                    return (
                      <button
                        key={padId}
                        type="button"
                        data-testid={`mute-pad-${padId}`}
                        aria-pressed={isPadMuted}
                        onClick={() => onToggleMutePad?.(padId)}
                        className={`px-2.5 py-1 rounded-full border font-semibold transition cursor-pointer ${
                          isPadMuted
                            ? 'bg-rose-500/20 border-rose-400/70 text-rose-200 line-through'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        {PAD_META[padId].label}
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="text-[11px] text-slate-400">
                AÇIK: Tanıtım ➔ İzle &amp; Dinle ➔ Senin Sıran akışı • KAPALI: Doğrudan serbest çalma • Akıllı Hızlandırma: 2× &ge;%90 üst üste
              </p>

              {handsFreePauseEnabled && (
                <p
                  data-testid="handsfree-pause-hint"
                  className="text-[10px] font-semibold text-cyan-300/80 tracking-wide pt-1 border-t border-slate-800/60"
                >
                  TOM1 -5% | TOM2 +5% | TOM3 Sonraki | CRASH Devam
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
