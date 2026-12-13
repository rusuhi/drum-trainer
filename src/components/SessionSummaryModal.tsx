import React from 'react';
import { ArrowRight, Award, Flame, RotateCcw } from 'lucide-react';
import { PAD_META } from '../midi/midiMapper';
import type { KitPadId, Lesson, PracticeStats } from '../types/drum';
import { ModalShell } from './ModalShell';

export interface SessionSummaryModalProps {
  open: boolean;
  onClose: () => void;
  lesson: Lesson;
  stats: PracticeStats;
  hasNextLesson: boolean;
  onReplay: () => void;
  onNextLesson: () => void;
}

const PAD_IDS: KitPadId[] = [
  'hihat',
  'hihat_pedal',
  'crash',
  'snare',
  'tom1',
  'kick',
  'tom2',
  'tom3',
  'ride',
];

const RING_RADIUS = 46;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const SessionSummaryModal: React.FC<SessionSummaryModalProps> = ({
  open,
  onClose,
  lesson,
  stats,
  hasNextLesson,
  onReplay,
  onNextLesson,
}) => {
  const breakdownItems = [
    {
      label: 'Mükemmel',
      count: stats.counts.perfect,
      color: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/40',
    },
    {
      label: 'İyi',
      count: stats.counts.good,
      color: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/40',
    },
    {
      label: 'Erken',
      count: stats.counts.early,
      color: 'text-amber-300 bg-amber-500/15 border-amber-400/40',
    },
    {
      label: 'Geç',
      count: stats.counts.late,
      color: 'text-orange-300 bg-orange-500/15 border-orange-400/40',
    },
    {
      label: 'Kaçtı',
      count: stats.counts.miss,
      color: 'text-rose-300 bg-rose-500/15 border-rose-400/40',
    },
  ];

  const totalJudged =
    stats.counts.perfect +
    stats.counts.good +
    stats.counts.early +
    stats.counts.late +
    stats.counts.miss;
  const activePads = PAD_IDS.filter((padId) => stats.perPad[padId]?.total > 0);
  const clampedAccuracy = Math.max(0, Math.min(100, stats.accuracy));
  const strokeDashoffset =
    totalJudged === 0
      ? RING_CIRCUMFERENCE
      : RING_CIRCUMFERENCE * (1 - clampedAccuracy / 100);
  const ringStrokeColor =
    totalJudged === 0
      ? '#475569'
      : clampedAccuracy >= 85
        ? '#34D399'
        : clampedAccuracy >= 60
          ? '#22D3EE'
          : '#FBBF24';

  const handleContinue = () => {
    if (hasNextLesson) {
      onNextLesson();
    } else {
      onReplay();
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Ders Özeti"
      subtitle={lesson.title}
      testId="session-summary-modal"
      maxWidthClass="max-w-3xl"
    >
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-5 items-center">
        {/* Left/Center: Circular Accuracy Ring + Metrics + Breakdown */}
        <div className="flex flex-col gap-4 min-w-0">
          {/* Central Circular SVG Accuracy Ring + Score & Max Combo */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4">
            <div
              data-testid="summary-accuracy-ring"
              className="relative w-28 h-28 flex items-center justify-center shrink-0"
            >
              <svg
                viewBox="0 0 112 112"
                className="w-full h-full -rotate-90"
                aria-hidden="true"
              >
                <defs>
                  <filter id="summary-ring-glow">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <circle
                  cx="56"
                  cy="56"
                  r={RING_RADIUS}
                  fill="rgba(15, 23, 42, 0.75)"
                  stroke="rgba(148, 163, 184, 0.18)"
                  strokeWidth="9"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={ringStrokeColor}
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  filter="url(#summary-ring-glow)"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-black text-white tabular-nums">
                  {totalJudged === 0 ? '—' : `%${stats.accuracy}`}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Doğruluk
                </span>
              </div>
            </div>

            <div className="flex-1 grid grid-cols-2 gap-2.5 min-w-[180px]">
              <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-700/70 flex flex-col items-center">
                <Award className="w-4 h-4 text-amber-400 mb-1" />
                <span className="text-xl font-black text-white tabular-nums">
                  {stats.score}
                </span>
                <span className="text-[11px] text-slate-400">Skor</span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-900/80 border border-emerald-500/40 flex flex-col items-center">
                <Flame className="w-4 h-4 text-emerald-400 mb-1" />
                <span className="text-xl font-black text-emerald-300 tabular-nums">
                  x{stats.maxCombo}
                </span>
                <span className="text-[11px] text-slate-400">Maks Kombo</span>
              </div>
            </div>
          </div>

          {/* Timing Breakdown */}
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Zamanlama Dağılımı
            </h3>
            <div className="grid grid-cols-5 gap-1.5">
              {breakdownItems.map((item) => (
                <div
                  key={item.label}
                  className={`p-1.5 rounded-xl border text-center ${item.color}`}
                >
                  <div className="text-base font-extrabold tabular-nums">
                    {item.count}
                  </div>
                  <div className="text-[10px] font-semibold">{item.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Per-Pad Accuracy Bars */}
          {activePads.length > 0 && (
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Parça Bazlı Doğruluk
              </h3>
              <div className="flex flex-col gap-1.5">
                {activePads.map((padId) => {
                  const stat = stats.perPad[padId];
                  const pct = Math.round((stat.hit / stat.total) * 100);
                  const meta = PAD_META[padId];

                  return (
                    <div key={padId} className="flex items-center gap-2.5 text-xs">
                      <span className="w-20 font-semibold text-slate-200 truncate">
                        {meta.label}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: meta.color,
                          }}
                        />
                      </div>
                      <span className="w-16 text-right tabular-nums text-slate-300 text-[11px]">
                        {stat.hit}/{stat.total} (%{pct})
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Large Glowing Circular Hands-Free Action Buttons */}
        <div className="flex flex-row md:flex-col items-center justify-center gap-4 md:pl-4 md:border-l md:border-slate-800/80">
          <button
            type="button"
            data-testid="summary-continue-btn"
            onClick={handleContinue}
            className="w-28 h-28 rounded-full bg-amber-400/15 border-2 border-amber-400 hover:bg-amber-400/25 flex flex-col items-center justify-center gap-1 text-amber-100 transition cursor-pointer neon-snare-ring"
          >
            <ArrowRight className="w-5 h-5 text-amber-300" />
            <span className="text-xs font-extrabold">
              {hasNextLesson ? 'Devam Et' : 'Sonraki / Tekrar'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-400/25 border border-amber-300/60 text-[10px] font-black text-amber-200">
              → SNARE
            </span>
          </button>

          <button
            type="button"
            data-testid="summary-replay-btn"
            onClick={onReplay}
            className="w-28 h-28 rounded-full bg-emerald-400/15 border-2 border-emerald-400 hover:bg-emerald-400/25 flex flex-col items-center justify-center gap-1 text-emerald-100 transition cursor-pointer neon-kick-ring"
          >
            <RotateCcw className="w-5 h-5 text-emerald-300" />
            <span className="text-xs font-extrabold">Tekrar Çal</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-400/25 border border-emerald-300/60 text-[10px] font-black text-emerald-200">
              ↻ KICK
            </span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
