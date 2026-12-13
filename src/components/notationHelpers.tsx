import React, { useEffect, useState } from 'react';
import type { PracticeSnapshot, TimingGrade } from '../types/drum';

export const GRADE_LABELS: Record<
  TimingGrade,
  { text: string; textClass: string; borderClass: string; glowHex: string }
> = {
  perfect: {
    text: 'MÜKEMMEL',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-400/70 bg-emerald-950/75',
    glowHex: 'rgba(52, 211, 153, 0.5)',
  },
  good: {
    text: 'İYİ',
    textClass: 'text-cyan-300',
    borderClass: 'border-cyan-400/70 bg-cyan-950/75',
    glowHex: 'rgba(34, 211, 238, 0.45)',
  },
  early: {
    text: 'ERKEN',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-400/70 bg-amber-950/75',
    glowHex: 'rgba(251, 191, 36, 0.45)',
  },
  late: {
    text: 'GEÇ',
    textClass: 'text-orange-300',
    borderClass: 'border-orange-400/70 bg-orange-950/75',
    glowHex: 'rgba(251, 146, 60, 0.45)',
  },
  miss: {
    text: 'KAÇTI',
    textClass: 'text-rose-300',
    borderClass: 'border-rose-400/70 bg-rose-950/75',
    glowHex: 'rgba(244, 63, 94, 0.45)',
  },
};

export function useCanvasSize(
  containerRef: React.RefObject<HTMLDivElement | null>,
): { width: number; height: number; dpr: number } {
  const [size, setSize] = useState({ width: 800, height: 240, dpr: 1 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width || el.clientWidth || 800));
      const height = Math.max(1, Math.floor(rect.height || el.clientHeight || 240));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      setSize((prev) =>
        prev.width === width && prev.height === height && prev.dpr === dpr
          ? prev
          : { width, height, dpr },
      );
    };

    update();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(update);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [containerRef]);

  return size;
}

export const NotationOverlayBadges: React.FC<{
  snapshot: PracticeSnapshot;
  positionClass?: string;
}> = ({ snapshot, positionClass = 'bottom-4 left-1/2' }) => {
  const countInNumber =
    snapshot.phase === 'count_in'
      ? Math.max(1, Math.ceil(Math.abs(snapshot.currentBeat)))
      : null;

  const evalInfo = snapshot.lastEvaluation
    ? GRADE_LABELS[snapshot.lastEvaluation.grade]
    : null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Count-In 4..3..2..1 Overlay */}
      {countInNumber !== null && (
        <div
          data-testid="count-in-overlay"
          data-blurred={countInNumber >= 3 ? 'true' : 'false'}
          className={`absolute inset-0 flex items-center justify-center ${
            countInNumber >= 3
              ? 'bg-slate-950/20 backdrop-blur-[1px]'
              : 'bg-transparent'
          }`}
        >
          <div className="flex flex-col items-center gap-1">
            <span className="text-xs uppercase tracking-[0.25em] text-cyan-300 font-semibold">
              Hazır Ol
            </span>
            <span
              data-testid="count-in-number"
              className="text-6xl font-black text-white drop-shadow-[0_0_24px_rgba(34,211,238,0.85)]"
            >
              {countInNumber}
            </span>
          </div>
        </div>
      )}

      {/* Wait Mode Indicator */}
      {snapshot.phase === 'waiting' && (
        <div className="absolute top-2.5 right-3 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/60 text-amber-200 text-xs font-semibold shadow-lg">
          Bekleme Modu: Vuruş Bekleniyor
        </div>
      )}

      {/* Floating Judgment & Hi-Hat Coaching Badge */}
      {(evalInfo || snapshot.lastCoachTip) && (
        <div
          key={`${snapshot.lastEvaluation?.noteId ?? 'none'}-${snapshot.lastEvaluation?.grade ?? ''}-${snapshot.lastCoachTip ?? ''}`}
          className={`absolute ${positionClass} -translate-x-1/2 flex flex-col items-center gap-1 animate-badge-pop`}
        >
          {evalInfo && (
            <div
              data-testid="judgment-badge"
              style={{ boxShadow: `0 0 18px ${evalInfo.glowHex}` }}
              className={`px-3.5 py-1 rounded-full border text-xs font-extrabold tracking-wider ${evalInfo.borderClass} ${evalInfo.textClass}`}
            >
              {evalInfo.text}
            </div>
          )}
          {snapshot.lastCoachTip && (
            <div
              data-testid="coach-tip-badge"
              className="px-3 py-0.5 rounded-full bg-cyan-950/90 border border-cyan-400/70 text-cyan-200 text-xs font-semibold shadow-[0_0_14px_rgba(34,211,238,0.4)]"
            >
              {snapshot.lastCoachTip}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
