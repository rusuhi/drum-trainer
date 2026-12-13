import React from 'react';
import { ArrowRight, Award, Flame, RotateCcw, Target } from 'lucide-react';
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
    { label: 'Mükemmel', count: stats.counts.perfect, color: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/40' },
    { label: 'İyi', count: stats.counts.good, color: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/40' },
    { label: 'Erken', count: stats.counts.early, color: 'text-amber-300 bg-amber-500/15 border-amber-400/40' },
    { label: 'Geç', count: stats.counts.late, color: 'text-orange-300 bg-orange-500/15 border-orange-400/40' },
    { label: 'Kaçtı', count: stats.counts.miss, color: 'text-rose-300 bg-rose-500/15 border-rose-400/40' },
  ];

  const totalJudged =
    stats.counts.perfect +
    stats.counts.good +
    stats.counts.early +
    stats.counts.late +
    stats.counts.miss;
  const activePads = PAD_IDS.filter((padId) => stats.perPad[padId]?.total > 0);

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Ders Özeti"
      subtitle={lesson.title}
      testId="session-summary-modal"
      maxWidthClass="max-w-2xl"
    >
      <div className="flex flex-col gap-5">
        {/* Hero Metrics */}
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-cyan-500/40 flex flex-col items-center">
            <Target className="w-5 h-5 text-cyan-400 mb-1" />
            <span className="text-2xl font-black text-white tabular-nums">
              {totalJudged === 0 ? '—' : `%${stats.accuracy}`}
            </span>
            <span className="text-[11px] text-slate-400">Doğruluk</span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-700/70 flex flex-col items-center">
            <Award className="w-5 h-5 text-amber-400 mb-1" />
            <span className="text-2xl font-black text-white tabular-nums">
              {stats.score}
            </span>
            <span className="text-[11px] text-slate-400">Skor</span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-emerald-500/40 flex flex-col items-center">
            <Flame className="w-5 h-5 text-emerald-400 mb-1" />
            <span className="text-2xl font-black text-emerald-300 tabular-nums">
              x{stats.maxCombo}
            </span>
            <span className="text-[11px] text-slate-400">Maks Kombo</span>
          </div>
        </div>

        {/* Timing Breakdown */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            Zamanlama Dağılımı
          </h3>
          <div className="grid grid-cols-5 gap-2">
            {breakdownItems.map((item) => (
              <div
                key={item.label}
                className={`p-2 rounded-xl border text-center ${item.color}`}
              >
                <div className="text-lg font-extrabold tabular-nums">
                  {item.count}
                </div>
                <div className="text-[11px] font-semibold">{item.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Per-Pad Accuracy Bars */}
        {activePads.length > 0 && (
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Parça Bazlı Doğruluk
            </h3>
            <div className="flex flex-col gap-2">
              {activePads.map((padId) => {
                const stat = stats.perPad[padId];
                const pct = Math.round((stat.hit / stat.total) * 100);
                const meta = PAD_META[padId];

                return (
                  <div key={padId} className="flex items-center gap-3 text-xs">
                    <span className="w-20 font-semibold text-slate-200 truncate">
                      {meta.label}
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: meta.color,
                        }}
                      />
                    </div>
                    <span className="w-16 text-right tabular-nums text-slate-300">
                      {stat.hit}/{stat.total} (%{pct})
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onReplay}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Tekrar Çal</span>
          </button>

          {hasNextLesson && (
            <button
              type="button"
              onClick={onNextLesson}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition cursor-pointer"
            >
              <span>Sonraki Ders</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </ModalShell>
  );
};
