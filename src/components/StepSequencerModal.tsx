import React, { useState } from 'react';
import { Play, RotateCcw, Sparkles } from 'lucide-react';
import type { DrumVoice, Lesson, LessonNote } from '../types/drum';
import { ModalShell } from './ModalShell';

export interface StepSequencerModalProps {
  open: boolean;
  onClose: () => void;
  onCreateLesson: (lesson: Lesson) => void;
}

interface SequencerRowMeta {
  voice: DrumVoice;
  label: string;
  color: string;
  activeClass: string;
}

const SEQUENCER_ROWS: SequencerRowMeta[] = [
  {
    voice: 'crash',
    label: 'Crash',
    color: '#FACC15',
    activeClass: 'bg-yellow-400 border-yellow-200 shadow-[0_0_10px_rgba(250,204,21,0.6)]',
  },
  {
    voice: 'hihat_closed',
    label: 'Hi-Hat',
    color: '#22D3EE',
    activeClass: 'bg-cyan-400 border-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.6)]',
  },
  {
    voice: 'tom1',
    label: 'Tom 1',
    color: '#A855F7',
    activeClass: 'bg-purple-400 border-purple-200 shadow-[0_0_10px_rgba(168,85,247,0.6)]',
  },
  {
    voice: 'snare',
    label: 'Snare',
    color: '#F43F5E',
    activeClass: 'bg-rose-500 border-rose-200 shadow-[0_0_10px_rgba(244,63,94,0.6)]',
  },
  {
    voice: 'kick',
    label: 'Kick',
    color: '#FB923C',
    activeClass: 'bg-orange-400 border-orange-200 shadow-[0_0_10px_rgba(251,146,60,0.6)]',
  },
];

type PatternGrid = Record<DrumVoice, boolean[]>;

function createEmptyMeasureGrid(): PatternGrid {
  return {
    hihat_closed: Array(16).fill(false),
    hihat_open: Array(16).fill(false),
    hihat_pedal: Array(16).fill(false),
    crash: Array(16).fill(false),
    snare: Array(16).fill(false),
    snare_rim: Array(16).fill(false),
    tom1: Array(16).fill(false),
    tom2: Array(16).fill(false),
    tom3: Array(16).fill(false),
    kick: Array(16).fill(false),
    ride: Array(16).fill(false),
  };
}

function createSampleRockMeasure(): PatternGrid {
  const grid = createEmptyMeasureGrid();
  for (let i = 0; i < 16; i += 2) {
    grid.hihat_closed[i] = true;
  }
  grid.snare[4] = true;
  grid.snare[12] = true;
  grid.kick[0] = true;
  grid.kick[8] = true;
  grid.kick[10] = true;
  return grid;
}

export const StepSequencerModal: React.FC<StepSequencerModalProps> = ({
  open,
  onClose,
  onCreateLesson,
}) => {
  const [title, setTitle] = useState('Özel Ritimim');
  const [measureCount, setMeasureCount] = useState<1 | 2>(1);
  const [activeMeasureTab, setActiveMeasureTab] = useState<0 | 1>(0);
  const [bpm, setBpm] = useState(80);
  const [measures, setMeasures] = useState<[PatternGrid, PatternGrid]>(() => [
    createSampleRockMeasure(),
    createSampleRockMeasure(),
  ]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const currentGrid = measures[activeMeasureTab];

  const toggleStep = (voice: DrumVoice, stepIdx: number) => {
    setValidationError(null);
    setMeasures((prev) => {
      const copy: [PatternGrid, PatternGrid] = [
        { ...prev[0], [voice]: [...prev[0][voice]] },
        { ...prev[1], [voice]: [...prev[1][voice]] },
      ];
      copy[activeMeasureTab][voice][stepIdx] = !copy[activeMeasureTab][voice][stepIdx];
      return copy;
    });
  };

  const handleClear = () => {
    setValidationError(null);
    setMeasures([createEmptyMeasureGrid(), createEmptyMeasureGrid()]);
  };

  const handleLoadRockPreset = () => {
    setValidationError(null);
    setMeasures([createSampleRockMeasure(), createSampleRockMeasure()]);
  };

  const handleStepBpm = (delta: number) => {
    setBpm((prev) => Math.max(50, Math.min(160, prev + delta)));
  };

  const handleMeasureCountChange = (count: 1 | 2) => {
    setMeasureCount(count);
    if (count === 1) {
      setActiveMeasureTab(0);
    }
  };

  const handleSave = () => {
    const notes: LessonNote[] = [];
    const lessonId = `custom-seq-${Date.now()}`;

    for (let m = 0; m < measureCount; m += 1) {
      const grid = measures[m];
      for (const row of SEQUENCER_ROWS) {
        const steps = grid[row.voice];
        for (let s = 0; s < 16; s += 1) {
          if (steps[s]) {
            notes.push({
              id: `${lessonId}-m${m}-s${s}-${row.voice}`,
              beat: m * 4 + s * 0.25,
              voice: row.voice,
              velocity: row.voice === 'crash' ? 112 : 100,
            });
          }
        }
      }
    }

    if (notes.length === 0) {
      setValidationError('En az bir vuruş adımı seçmelisiniz.');
      return;
    }

    notes.sort((a, b) => a.beat - b.beat);
    const trimmedTitle = title.trim() || 'Özel Ritimim';

    const lesson: Lesson = {
      id: lessonId,
      title: trimmedTitle,
      description: `${measureCount} Ölçü • ${bpm} BPM özel adım sıralayıcı ritmi`,
      category: 'İçe Aktarılan',
      difficulty: 1,
      bpm,
      beatsPerMeasure: 4,
      beatUnit: 4,
      totalMeasures: measureCount,
      notes,
      isImported: true,
    };

    try {
      onCreateLesson(lesson);
      onClose();
    } catch (err: unknown) {
      setValidationError(
        err instanceof Error && err.message
          ? err.message
          : 'Ritim kaydedilemedi.',
      );
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="16 Adımlık Ritim Düzenleyici"
      subtitle="Kendi bateri kalıbınızı oluşturun ve hemen pratik yapın"
      testId="step-sequencer-modal"
      maxWidthClass="max-w-4xl"
    >
      <div className="flex flex-col gap-2.5">
        {/* Top Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-1 min-w-[160px]">
            <input
              type="text"
              data-testid="sequencer-title-input"
              aria-label="Ders Adı"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={40}
              placeholder="Özel Ritimim"
              className="w-full max-w-[200px] px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-slate-700 text-slate-100 text-xs font-semibold focus:outline-none focus:border-cyan-400"
            />

            {/* Measure Count Selector */}
            <div className="flex items-center bg-slate-900 border border-slate-700 rounded-xl p-0.5 shrink-0">
              {([1, 2] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  data-testid={`sequencer-measures-${count}`}
                  onClick={() => handleMeasureCountChange(count)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    measureCount === count
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {count} Ölçü
                </button>
              ))}
            </div>
          </div>

          {/* BPM Steppers + Quick Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-slate-400 font-semibold">BPM</span>
              <button
                type="button"
                data-testid="sequencer-bpm-dec"
                aria-label="BPM Azalt"
                onClick={() => handleStepBpm(-5)}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center justify-center text-sm font-bold transition cursor-pointer"
              >
                -
              </button>
              <span
                data-testid="sequencer-bpm-value"
                className="w-10 text-center font-extrabold text-cyan-300 tabular-nums"
              >
                {bpm}
              </span>
              <button
                type="button"
                data-testid="sequencer-bpm-inc"
                aria-label="BPM Artır"
                onClick={() => handleStepBpm(5)}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center justify-center text-sm font-bold transition cursor-pointer"
              >
                +
              </button>
            </div>

            <button
              type="button"
              data-testid="sequencer-preset-clear"
              onClick={handleClear}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold transition cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Boşalt</span>
            </button>

            <button
              type="button"
              data-testid="sequencer-preset-rock"
              onClick={handleLoadRockPreset}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/50 text-indigo-200 text-[11px] font-semibold transition cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Örnek Rock</span>
            </button>
          </div>
        </div>

        {/* Measure Tab Switcher when 2 Measures */}
        {measureCount === 2 && (
          <div className="flex items-center gap-1.5">
            {([0, 1] as const).map((tabIdx) => (
              <button
                key={tabIdx}
                type="button"
                data-testid={`sequencer-tab-${tabIdx + 1}`}
                onClick={() => setActiveMeasureTab(tabIdx)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  activeMeasureTab === tabIdx
                    ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                {tabIdx + 1}. Ölçü
              </button>
            ))}
          </div>
        )}

        {/* 5x16 Step Grid */}
        <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2 flex flex-col gap-1">
          {/* Beat Number Header */}
          <div className="grid grid-cols-[64px_repeat(16,minmax(0,1fr))] gap-1 items-center text-[9px] font-bold text-slate-500">
            <span className="pl-1">Parça</span>
            {Array.from({ length: 16 }, (_, step) => (
              <span
                key={step}
                className={`text-center ${
                  step % 4 === 0 ? 'text-cyan-300' : 'text-slate-500'
                }`}
              >
                {step % 4 === 0 ? step / 4 + 1 : '·'}
              </span>
            ))}
          </div>

          {SEQUENCER_ROWS.map((row) => (
            <div
              key={row.voice}
              className="grid grid-cols-[64px_repeat(16,minmax(0,1fr))] gap-1 items-center"
            >
              <div className="flex items-center gap-1.5 pl-1 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: row.color }}
                />
                <span className="text-[11px] font-bold text-slate-200 truncate">
                  {row.label}
                </span>
              </div>

              {currentGrid[row.voice].map((isActive, stepIdx) => {
                const isBeatStart = stepIdx % 4 === 0;
                return (
                  <button
                    key={stepIdx}
                    type="button"
                    data-testid={`seq-cell-${row.voice}-${stepIdx}`}
                    aria-pressed={isActive}
                    aria-label={`${row.label} Adım ${stepIdx + 1}`}
                    onClick={() => toggleStep(row.voice, stepIdx)}
                    className={`h-6 rounded border transition cursor-pointer ${
                      isActive
                        ? row.activeClass
                        : isBeatStart
                          ? 'bg-slate-800/90 border-slate-600/80 hover:border-slate-400'
                          : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'
                    }`}
                  />
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer: Error & Save */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="text-[11px]">
            {validationError ? (
              <span role="alert" className="text-rose-300 font-semibold">
                {validationError}
              </span>
            ) : (
              <span className="text-slate-400">
                16&apos;lık adımlara dokunarak ritmi düzenleyin.
              </span>
            )}
          </div>

          <button
            type="button"
            data-testid="sequencer-save-btn"
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Kaydet &amp; Başlat</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
