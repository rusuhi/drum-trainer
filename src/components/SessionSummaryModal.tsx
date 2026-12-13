import React from 'react';
import { ArrowRight, Award, Flame, RotateCcw, Zap } from 'lucide-react';
import { PAD_META } from '../midi/midiMapper';
import type { KitPadId, Lesson, PracticeStats } from '../types/drum';
import { ModalShell } from './ModalShell';

export interface SessionSummaryModalProps {
  open: boolean;
  onClose: () => void;
  lesson: Lesson;
  stats: PracticeStats;
  hasNextLesson: boolean;
  autoSpeedUpPct?: number | null;
  activeSectionLabel?: string;
  nextSectionLabel?: string | null;
  onNextSection?: () => void;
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
  autoSpeedUpPct = null,
  activeSectionLabel,
  nextSectionLabel = null,
  onNextSection,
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

  const rawMeanDeltaMs = stats.meanDeltaMs ?? null;
  const meanDeltaMs =
    rawMeanDeltaMs === null ? null : Math.round(rawMeanDeltaMs) || 0;
  const microTimingText =
    meanDeltaMs === null
      ? 'Ölçüm yok'
      : meanDeltaMs === 0
        ? 'Tam Zamanında (0 ms)'
        : meanDeltaMs < 0
          ? `Erken (${meanDeltaMs} ms)`
          : `Geç (+${meanDeltaMs} ms)`;
  const needlePct =
    meanDeltaMs === null
      ? 50
      : Math.max(4, Math.min(96, 50 + (meanDeltaMs / 100) * 50));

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
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-center">
        {/* Left/Center: Circular Accuracy Ring + Metrics + Breakdown */}
        <div className="flex flex-col gap-2.5 min-w-0">
          {activeSectionLabel && (
            <div className="flex items-center">
              <span
                data-testid="summary-section-badge"
                className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/50 text-indigo-200 text-[10px] font-bold"
              >
                Bölüm: {activeSectionLabel}
              </span>
            </div>
          )}
          {/* Central Circular SVG Accuracy Ring + Score & Max Combo */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
            <div
              data-testid="summary-accuracy-ring"
              className="relative w-20 h-20 flex items-center justify-center shrink-0"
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
                <span className="text-lg sm:text-xl font-black text-white tabular-nums">
                  {totalJudged === 0 ? '—' : `%${stats.accuracy}`}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                  Doğruluk
                </span>
              </div>
            </div>

            <div className="flex-1 flex flex-col gap-1.5 min-w-[160px]">
              <div className="grid grid-cols-2 gap-2">
                <div className="px-2 py-1.5 rounded-xl bg-slate-900/80 border border-slate-700/70 flex flex-col items-center">
                  <div className="flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-base font-black text-white tabular-nums leading-tight">
                      {stats.score}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">Skor</span>
                </div>

                <div className="px-2 py-1.5 rounded-xl bg-slate-900/80 border border-emerald-500/40 flex flex-col items-center">
                  <div className="flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-base font-black text-emerald-300 tabular-nums leading-tight">
                      x{stats.maxCombo}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">Maks Kombo</span>
                </div>
              </div>

              <div
                data-testid="micro-timing-bar"
                className="px-2.5 py-1 rounded-xl bg-slate-900/80 border border-slate-700/70 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between text-[9px] text-slate-400 font-semibold">
                  <span>Erken</span>
                  <span className="text-cyan-300 font-bold tabular-nums">
                    {microTimingText}
                  </span>
                  <span>Geç</span>
                </div>
                <div className="relative w-full h-1.5 rounded-full bg-slate-800 overflow-visible">
                  <div className="absolute left-1/2 -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 bg-slate-500/80" />
                  {meanDeltaMs !== null && (
                    <div
                      className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border border-white shadow ${
                        Math.abs(meanDeltaMs) <= 15
                          ? 'bg-emerald-400'
                          : meanDeltaMs < 0
                            ? 'bg-amber-400'
                            : 'bg-orange-400'
                      }`}
                      style={{ left: `${needlePct}%` }}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Timing Breakdown */}
          <div>
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Zamanlama Dağılımı
            </h3>
            <div className="grid grid-cols-5 gap-1">
              {breakdownItems.map((item) => (
                <div
                  key={item.label}
                  className={`p-1 rounded-lg border text-center ${item.color}`}
                >
                  <div className="text-sm font-extrabold tabular-nums leading-tight">
                    {item.count}
                  </div>
                  <div className="text-[9px] font-semibold">{item.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Per-Pad Accuracy Bars */}
          {activePads.length > 0 && (
            <div>
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Parça Bazlı Doğruluk
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1">
                {activePads.map((padId) => {
                  const stat = stats.perPad[padId];
                  const pct = Math.round((stat.hit / stat.total) * 100);
                  const meta = PAD_META[padId];

                  return (
                    <div key={padId} className="flex flex-col gap-0.5 text-[11px] min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-slate-200 truncate">
                          {meta.label}
                        </span>
                        <span className="tabular-nums text-slate-300 text-[10px] shrink-0">
                          {stat.hit}/{stat.total} (%{pct})
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: meta.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Auto Speed-Up Badge + Next Section CTA + Large Glowing Circular Hands-Free Action Buttons */}
        <div className="flex flex-col items-center justify-center gap-2 sm:pl-3 sm:border-l sm:border-slate-800/80 shrink-0">
          {autoSpeedUpPct !== null && (
            <div
              data-testid="auto-speedup-badge"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[10px] font-extrabold whitespace-nowrap"
            >
              <Zap className="w-3 h-3 text-amber-300" />
              <span>Akıllı Hızlandırma: %{autoSpeedUpPct}</span>
            </div>
          )}

          {nextSectionLabel && onNextSection && (
            <button
              type="button"
              data-testid="summary-next-section-btn"
              onClick={onNextSection}
              className="w-full px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(34,211,238,0.4)] transition cursor-pointer whitespace-nowrap"
            >
              <span>Sonraki Bölüm: {nextSectionLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}

          <div className="flex flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              data-testid="summary-continue-btn"
              onClick={handleContinue}
              className="w-24 h-24 rounded-full bg-amber-400/15 border-2 border-amber-400 hover:bg-amber-400/25 flex flex-col items-center justify-center gap-0.5 text-amber-100 transition cursor-pointer neon-snare-ring"
            >
              <ArrowRight className="w-4 h-4 text-amber-300" />
              <span className="text-[11px] font-extrabold leading-tight text-center px-1">
                {hasNextLesson ? 'Devam Et' : 'Sonraki / Tekrar'}
              </span>
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400/25 border border-amber-300/60 text-[9px] font-black text-amber-200">
                → SNARE
              </span>
            </button>

            <button
              type="button"
              data-testid="summary-replay-btn"
              onClick={onReplay}
              className="w-24 h-24 rounded-full bg-emerald-400/15 border-2 border-emerald-400 hover:bg-emerald-400/25 flex flex-col items-center justify-center gap-0.5 text-emerald-100 transition cursor-pointer neon-kick-ring"
            >
              <RotateCcw className="w-4 h-4 text-emerald-300" />
              <span className="text-[11px] font-extrabold leading-tight text-center">
                Tekrar Çal
              </span>
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-400/25 border border-emerald-300/60 text-[9px] font-black text-emerald-200">
                ↻ KICK
              </span>
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
};
