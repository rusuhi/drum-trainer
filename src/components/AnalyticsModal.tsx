import React, { useMemo } from 'react';
import { Award, Clock, Flame, RotateCcw } from 'lucide-react';
import { PAD_META } from '../midi/midiMapper';
import type { KitPadId, PracticeAnalytics } from '../types/drum';
import { ModalShell } from './ModalShell';

export interface AnalyticsModalProps {
  open: boolean;
  onClose: () => void;
  analytics: PracticeAnalytics;
  onResetAnalytics: () => void;
}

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

export const AnalyticsModal: React.FC<AnalyticsModalProps> = ({
  open,
  onClose,
  analytics,
  onResetAnalytics,
}) => {
  const totalMinutes = Math.max(
    0,
    Math.round(analytics.totalPracticeSeconds / 60),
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

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Pratik Gelişim & Zayıf Nokta Analizi"
      subtitle="Günlük seri, toplam pratik süresi ve parça bazlı isabet özeti"
      testId="analytics-modal"
      maxWidthClass="max-w-3xl"
    >
      <div className="flex flex-col gap-3">
        {/* Top 3 Stat Tiles */}
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-xl bg-slate-900/80 border border-amber-500/35 flex items-center gap-2.5">
            <Flame className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <div
                data-testid="analytics-streak"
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
                data-testid="analytics-duration"
                className="text-base font-black text-white tabular-nums leading-tight"
              >
                {totalMinutes} dk
              </div>
              <div className="text-[10px] text-slate-400">Toplam Süre</div>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-900/80 border border-emerald-500/35 flex items-center gap-2.5">
            <Award className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <div
                data-testid="analytics-sessions"
                className="text-base font-black text-white tabular-nums leading-tight"
              >
                {analytics.totalSessions}
              </div>
              <div className="text-[10px] text-slate-400">Tamamlanan Ders</div>
            </div>
          </div>
        </div>

        {/* Weakest / Per-Pad Analysis Grid */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Parça Bazlı Zayıf Nokta Analizi
            </h3>
            <button
              type="button"
              data-testid="reset-analytics-btn"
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
              const isWeak = stat.miss > 0 || (accuracy !== null && accuracy < 80);
              return (
                <div
                  key={padId}
                  data-testid={`analytics-pad-${padId}`}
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
    </ModalShell>
  );
};
