import React from 'react';
import {
  Bluetooth,
  Layers,
  ListMusic,
  Music2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  Usb,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  Lesson,
  MidiAdapterStatus,
  PracticeSnapshot,
  VisualMode,
} from '../types/drum';

export interface TopHudProps {
  activeLesson: Lesson;
  snapshot: PracticeSnapshot;
  visualMode: VisualMode;
  volume: number;
  bleStatus: MidiAdapterStatus;
  usbStatus: MidiAdapterStatus;
  onOpenMidiSetup: () => void;
  onOpenLessonLibrary: () => void;
  onVisualModeChange: (mode: VisualMode) => void;
  onToggleWaitMode: () => void;
  onStartOrResume: () => void;
  onStartDemo: () => void;
  onRestart: () => void;
  onTempoScaleChange: (scale: number) => void;
  onToggleMetronome: () => void;
  onLoopRangeChange: (startMeasure: number, endMeasure: number, enabled: boolean) => void;
  onVolumeChange: (volume: number) => void;
}

function getConnectionSummary(
  bleStatus: MidiAdapterStatus,
  usbStatus: MidiAdapterStatus,
): { label: string; dotClass: string; mode: 'ble' | 'usb' | 'virtual' } {
  if (bleStatus.state === 'connected') {
    return {
      label: bleStatus.deviceName ? `${bleStatus.deviceName} • BLE` : 'Carlsbro CSD15 • BLE',
      dotClass: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
      mode: 'ble',
    };
  }
  if (usbStatus.state === 'connected') {
    return {
      label: usbStatus.deviceName ? `${usbStatus.deviceName} • USB` : 'Carlsbro CSD15 • USB',
      dotClass: 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]',
      mode: 'usb',
    };
  }
  return {
    label: 'Carlsbro CSD15 • BLE / USB / Sanal Kit',
    dotClass: 'bg-slate-400',
    mode: 'virtual',
  };
}

export const TopHud: React.FC<TopHudProps> = ({
  activeLesson,
  snapshot,
  visualMode,
  volume,
  bleStatus,
  usbStatus,
  onOpenMidiSetup,
  onOpenLessonLibrary,
  onVisualModeChange,
  onToggleWaitMode,
  onStartOrResume,
  onStartDemo,
  onRestart,
  onTempoScaleChange,
  onToggleMetronome,
  onLoopRangeChange,
  onVolumeChange,
}) => {
  const conn = getConnectionSummary(bleStatus, usbStatus);
  const isRunning =
    snapshot.phase === 'playing' ||
    snapshot.phase === 'count_in' ||
    snapshot.phase === 'waiting';
  const tempoPct = Math.round(snapshot.tempoScale * 100);
  const effectiveBpm = Math.round(snapshot.effectiveBpm);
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
    <header className="w-full px-2.5 pt-2 pb-1 z-20 shrink-0">
      <div className="glass-hud rounded-2xl px-3 py-1.5 flex flex-col gap-1.5">
        {/* Primary HUD Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Connection Pill + Active Lesson */}
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <button
              type="button"
              data-testid="midi-setup-btn"
              onClick={onOpenMidiSetup}
              className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-950/70 border border-slate-700/70 hover:border-cyan-400/60 transition text-xs font-medium text-slate-200 cursor-pointer shrink-0"
              title="BLE-MIDI / USB MIDI Ayarları"
            >
              <span className={`w-2 h-2 rounded-full ${conn.dotClass}`} />
              {conn.mode === 'usb' ? (
                <Usb className="w-3.5 h-3.5 text-cyan-400" />
              ) : (
                <Bluetooth className="w-3.5 h-3.5 text-cyan-400" />
              )}
              <span className="truncate max-w-[220px]">{conn.label}</span>
            </button>

            <button
              type="button"
              data-testid="lesson-library-btn"
              onClick={onOpenLessonLibrary}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-800/70 border border-slate-700/60 hover:border-cyan-400/60 transition text-xs font-medium text-slate-100 cursor-pointer min-w-0"
              title="Ders Kütüphanesini Aç"
            >
              <ListMusic className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate max-w-[180px] sm:max-w-[240px]">
                {activeLesson.title}
              </span>
              <span className="text-cyan-300 font-semibold shrink-0">
                • {effectiveBpm} BPM
              </span>
            </button>
          </div>

          {/* Center: Mode Segmented Toggle */}
          <div className="flex items-center bg-slate-950/80 border border-slate-700/70 rounded-full p-0.5 shrink-0">
            <button
              type="button"
              data-testid="mode-waterfall"
              onClick={() => onVisualModeChange('waterfall')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                visualMode === 'waterfall'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/60 neon-cyan-glow'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Şelale</span>
            </button>
            <button
              type="button"
              data-testid="mode-staff"
              onClick={() => onVisualModeChange('staff')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                visualMode === 'staff'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/60 neon-cyan-glow'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Music2 className="w-3.5 h-3.5" />
              <span>Nota</span>
            </button>
          </div>

          {/* Right: Wait Mode, Transport, Accuracy & Combo */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="wait-mode-toggle"
              onClick={onToggleWaitMode}
              aria-pressed={snapshot.waitMode}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                snapshot.waitMode
                  ? 'bg-amber-500/20 border-amber-400/70 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.25)]'
                  : 'bg-slate-900/70 border-slate-700/70 text-slate-300 hover:border-slate-500'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  snapshot.waitMode ? 'bg-amber-400' : 'bg-slate-500'
                }`}
              />
              <span>Bekleme</span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="play-pause-btn"
                onClick={onStartOrResume}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition cursor-pointer shadow-[0_0_12px_rgba(34,211,238,0.35)]"
              >
                {isRunning ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>Duraklat</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{snapshot.phase === 'paused' ? 'Devam' : 'Başlat'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="demo-btn"
                onClick={onStartDemo}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                  snapshot.isDemo && isRunning
                    ? 'bg-purple-500/25 border-purple-400 text-purple-200'
                    : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-purple-400/60'
                }`}
                title="Dersi Otomatik Dinle (Demo)"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                <span>Demo</span>
              </button>

              <button
                type="button"
                data-testid="restart-btn"
                onClick={onRestart}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-200 hover:border-slate-500 text-xs font-semibold transition cursor-pointer"
                title="Yeniden Başlat"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Yeniden Başlat</span>
              </button>
            </div>

            {/* Stats: Accuracy & Combo */}
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-700/70">
              <div className="flex items-center gap-1 text-slate-100 font-bold text-sm tabular-nums">
                <Target className="w-4 h-4 text-cyan-400" />
                <span data-testid="hud-accuracy">{snapshot.stats.accuracy}%</span>
              </div>
              <div
                data-testid="hud-combo"
                className="text-emerald-400 font-extrabold text-sm tabular-nums drop-shadow-[0_0_8px_rgba(52,211,153,0.45)]"
              >
                x{snapshot.stats.combo}
              </div>
            </div>
          </div>
        </div>

        {/* Secondary Compact Practice Controls Strip */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-1 border-t border-slate-800/80 text-[11px] text-slate-300">
          {/* Tempo %50-%125 */}
          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-medium">Tempo</span>
            <button
              type="button"
              onClick={() =>
                onTempoScaleChange(Math.max(0.5, Math.round((snapshot.tempoScale - 0.05) * 100) / 100))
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
              onChange={(e) => onTempoScaleChange(Number(e.target.value) / 100)}
              className="w-20 sm:w-24 studio-slider cursor-pointer"
            />
            <button
              type="button"
              onClick={() =>
                onTempoScaleChange(Math.min(1.25, Math.round((snapshot.tempoScale + 0.05) * 100) / 100))
              }
              className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center font-bold cursor-pointer"
              aria-label="Tempo Artır"
            >
              +
            </button>
            <span className="font-semibold text-cyan-300 tabular-nums w-10">
              %{tempoPct}
            </span>
          </div>

          {/* Metronome & A-B Loop */}
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              data-testid="metronome-toggle"
              onClick={onToggleMetronome}
              aria-pressed={snapshot.metronomeEnabled}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md border transition cursor-pointer ${
                snapshot.metronomeEnabled
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300'
                  : 'bg-slate-900/60 border-slate-700 text-slate-400'
              }`}
            >
              <Timer className="w-3 h-3" />
              <span>Metronom</span>
            </button>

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
                className={`flex items-center gap-1 px-2 py-0.5 rounded-md border transition cursor-pointer ${
                  snapshot.loopRange.enabled
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                    : 'bg-slate-900/60 border-slate-700 text-slate-400'
                }`}
              >
                <Repeat className="w-3 h-3" />
                <span>A-B Döngü</span>
              </button>

              <select
                aria-label="Başlangıç Ölçüsü"
                value={snapshot.loopRange.startMeasure}
                onChange={(e) => handleStartMeasureChange(Number(e.target.value))}
                className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 text-[11px]"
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
                onChange={(e) => handleEndMeasureChange(Number(e.target.value))}
                className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 text-[11px]"
              >
                {measureOptions.map((m) => (
                  <option key={m} value={m}>
                    B:{m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Volume Slider */}
          <div className="flex items-center gap-1.5">
            {volume <= 0.01 ? (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
            )}
            <span className="text-slate-400 hidden sm:inline">Ses</span>
            <input
              type="range"
              aria-label="Ses Seviyesi"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className="w-16 sm:w-20 studio-slider cursor-pointer"
            />
            <span className="tabular-nums text-slate-300 w-7 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
