import React, { useEffect } from 'react';
import {
  Bluetooth,
  Eye,
  Grid,
  ListMusic,
  Music2,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  VolumeOff,
  X,
  Layers,
} from 'lucide-react';
import type { Lesson, PracticeSnapshot, VisualMode } from '../types/drum';

export interface PauseMenuModalProps {
  open: boolean;
  activeLesson: Lesson;
  snapshot: PracticeSnapshot;
  visualMode: VisualMode;
  volume: number;
  guidedFlowEnabled: boolean;
  muteUserHitSynthOnMidi: boolean;
  onResume: () => void;
  onReplay: () => void;
  onWatchAndListen: () => void;
  onOpenLessons: () => void;
  onOpenMidiSetup: () => void;
  onVisualModeChange: (mode: VisualMode) => void;
  onTempoScaleChange: (scale: number) => void;
  onToggleWaitMode: () => void;
  onToggleMetronome: () => void;
  onLoopRangeChange: (
    startMeasure: number,
    endMeasure: number,
    enabled: boolean,
  ) => void;
  onToggleGuidedFlow: () => void;
  onToggleMuteUserHitSynthOnMidi: (mute: boolean) => void;
  onVolumeChange: (volume: number) => void;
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
  onLoopRangeChange,
  onToggleGuidedFlow,
  onToggleMuteUserHitSynthOnMidi,
  onVolumeChange,
}) => {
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
  const measureOptions = Array.from(
    { length: Math.max(1, activeLesson.totalMeasures) },
    (_, idx) => idx + 1,
  );

  const handleStartMeasureChange = (nextStart: number) => {
    const clampedEnd = Math.max(nextStart, snapshot.loopRange.endMeasure);
    onLoopRangeChange(nextStart, clampedEnd, snapshot.loopRange.enabled);
  };

  const handleEndMeasureChange = (nextEnd: number) => {
    const clampedStart = Math.min(snapshot.loopRange.startMeasure, nextEnd);
    onLoopRangeChange(clampedStart, nextEnd, snapshot.loopRange.enabled);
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
            {/* Visual Mode Selector + Volume */}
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

              {/* Volume Slider */}
              <div className="flex items-center gap-2 text-xs">
                {volume <= 0.01 ? (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                )}
                <span className="text-[11px] text-slate-400">Ses</span>
                <input
                  type="range"
                  aria-label="Ses Seviyesi"
                  min={0}
                  max={100}
                  value={Math.round(volume * 100)}
                  onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                  className="w-24 studio-slider cursor-pointer"
                />
                <span className="text-[11px] font-semibold text-slate-200 tabular-nums w-8 text-right">
                  {Math.round(volume * 100)}%
                </span>
              </div>
            </div>

            {/* Tempo & A-B Loop */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-800/80 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-medium">Tempo</span>
                <button
                  type="button"
                  onClick={() =>
                    onTempoScaleChange(
                      Math.max(
                        0.5,
                        Math.round((snapshot.tempoScale - 0.05) * 100) / 100,
                      ),
                    )
                  }
                  className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center font-bold cursor-pointer"
                  aria-label="Tempo Azalt"
                >
                  -
                </button>
                <input
                  type="range"
                  aria-label="Tempo Ölçeği"
                  min={50}
                  max={125}
                  step={5}
                  value={tempoPct}
                  onChange={(e) =>
                    onTempoScaleChange(Number(e.target.value) / 100)
                  }
                  className="w-24 studio-slider cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() =>
                    onTempoScaleChange(
                      Math.min(
                        1.25,
                        Math.round((snapshot.tempoScale + 0.05) * 100) / 100,
                      ),
                    )
                  }
                  className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center font-bold cursor-pointer"
                  aria-label="Tempo Artır"
                >
                  +
                </button>
                <span className="font-bold text-cyan-300 tabular-nums w-9">
                  %{tempoPct}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="loop-toggle"
                  onClick={() =>
                    onLoopRangeChange(
                      snapshot.loopRange.startMeasure,
                      snapshot.loopRange.endMeasure,
                      !snapshot.loopRange.enabled,
                    )
                  }
                  aria-pressed={snapshot.loopRange.enabled}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border font-semibold transition cursor-pointer ${
                    snapshot.loopRange.enabled
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  <Repeat className="w-3 h-3" />
                  <span>A-B Döngü</span>
                </button>

                <select
                  aria-label="Başlangıç Ölçüsü"
                  value={snapshot.loopRange.startMeasure}
                  onChange={(e) =>
                    handleStartMeasureChange(Number(e.target.value))
                  }
                  className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200"
                >
                  {measureOptions.map((m) => (
                    <option key={m} value={m}>
                      A:{m}
                    </option>
                  ))}
                </select>
                <span className="text-slate-500">–</span>
                <select
                  aria-label="Bitiş Ölçüsü"
                  value={snapshot.loopRange.endMeasure}
                  onChange={(e) =>
                    handleEndMeasureChange(Number(e.target.value))
                  }
                  className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200"
                >
                  {measureOptions.map((m) => (
                    <option key={m} value={m}>
                      B:{m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Feature Toggles Row */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
              <button
                type="button"
                data-testid="wait-mode-toggle"
                onClick={onToggleWaitMode}
                aria-pressed={snapshot.waitMode}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold transition cursor-pointer ${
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
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold transition cursor-pointer ${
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
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold transition cursor-pointer ${
                  guidedFlowEnabled
                    ? 'bg-indigo-500/25 border-indigo-400/70 text-indigo-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Rehberli Akış (4 Aşama)</span>
              </button>

              <button
                type="button"
                data-testid="pause-mute-synth-toggle"
                onClick={() =>
                  onToggleMuteUserHitSynthOnMidi(!muteUserHitSynthOnMidi)
                }
                aria-pressed={muteUserHitSynthOnMidi}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold transition cursor-pointer ${
                  muteUserHitSynthOnMidi
                    ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                <VolumeOff className="w-3 h-3" />
                <span>E-Drum Sessiz Teyit</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
