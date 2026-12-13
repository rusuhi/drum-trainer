import React, { useEffect, useRef } from 'react';
import { PAD_META, VOICE_TO_PAD } from '../midi/midiMapper';
import type {
  DrumVoice,
  KitPadId,
  Lesson,
  LessonNote,
  PadGlowState,
  PracticeSnapshot,
} from '../types/drum';
import { NotationOverlayBadges, useCanvasSize } from './notationHelpers';

export interface StaffNotationCanvasProps {
  lesson: Lesson;
  snapshot: PracticeSnapshot;
  padGlows: Record<KitPadId, PadGlowState>;
}

interface StaffPosition {
  slot: number; // relative to top staff line (0..4 are the 5 lines)
  symbol: 'x' | 'oval' | 'rim' | 'pedal_x';
  stemDir: 'up' | 'down';
  color: string;
  ledgerLine?: boolean;
}

const VOICE_STAFF_MAP: Record<DrumVoice, StaffPosition> = {
  crash: {
    slot: -1.0,
    symbol: 'x',
    stemDir: 'up',
    color: PAD_META.crash.color,
    ledgerLine: true,
  },
  hihat_closed: {
    slot: -0.5,
    symbol: 'x',
    stemDir: 'up',
    color: PAD_META.hihat.color,
  },
  hihat_open: {
    slot: -0.5,
    symbol: 'x',
    stemDir: 'up',
    color: PAD_META.hihat.color,
  },
  ride: {
    slot: 0.0,
    symbol: 'x',
    stemDir: 'up',
    color: PAD_META.ride.color,
  },
  tom1: {
    slot: 0.5,
    symbol: 'oval',
    stemDir: 'down',
    color: PAD_META.tom1.color,
  },
  tom2: {
    slot: 1.0,
    symbol: 'oval',
    stemDir: 'down',
    color: PAD_META.tom2.color,
  },
  snare: {
    slot: 1.5,
    symbol: 'oval',
    stemDir: 'down',
    color: PAD_META.snare.color,
  },
  snare_rim: {
    slot: 1.5,
    symbol: 'rim',
    stemDir: 'down',
    color: PAD_META.snare.color,
  },
  tom3: {
    slot: 2.5,
    symbol: 'oval',
    stemDir: 'down',
    color: PAD_META.tom3.color,
  },
  kick: {
    slot: 3.5,
    symbol: 'oval',
    stemDir: 'down',
    color: PAD_META.kick.color,
  },
  hihat_pedal: {
    slot: 4.75,
    symbol: 'pedal_x',
    stemDir: 'down',
    color: PAD_META.hihat_pedal.color,
  },
};

function drawXHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.beginPath();
  ctx.moveTo(x - size, y - size);
  ctx.lineTo(x + size, y + size);
  ctx.moveTo(x + size, y - size);
  ctx.lineTo(x - size, y + size);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.stroke();
}

export const StaffNotationCanvas: React.FC<StaffNotationCanvasProps> = ({
  lesson,
  snapshot,
  padGlows,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { width, height, dpr } = useCanvasSize(containerRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // Staff container card
    const padX = 12;
    const padY = 8;
    const cardW = Math.max(100, width - padX * 2);
    const cardH = Math.max(80, height - padY * 2);
    ctx.fillStyle = 'rgba(13, 19, 36, 0.84)';
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect?.(padX, padY, cardW, cardH, 16);
    if (!ctx.roundRect) {
      ctx.rect(padX, padY, cardW, cardH);
    }
    ctx.fill();
    ctx.stroke();

    const lineGap = Math.max(11, Math.min(18, cardH * 0.085));
    const staffHeight = lineGap * 4;
    const staffTop = padY + (cardH - staffHeight) / 2;
    const staffBottom = staffTop + staffHeight;
    const playheadX = width * 0.18;
    const staffStartX = padX + 16;
    const staffEndX = padX + cardW - 14;

    // 1. 5 Horizontal Staff Lines
    for (let i = 0; i < 5; i += 1) {
      const y = staffTop + i * lineGap;
      ctx.beginPath();
      ctx.moveTo(staffStartX, y);
      ctx.lineTo(staffEndX, y);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // 2. Neutral Percussion Clef & Time Signature
    const clefX = staffStartX + 10;
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(clefX, staffTop + lineGap * 0.8, 3.5, lineGap * 2.4);
    ctx.fillRect(clefX + 7, staffTop + lineGap * 0.8, 3.5, lineGap * 2.4);

    ctx.font = `bold ${Math.round(lineGap * 1.35)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(String(lesson.beatsPerMeasure), clefX + 24, staffTop + lineGap * 1.1);
    ctx.fillText(String(lesson.beatUnit), clefX + 24, staffTop + lineGap * 2.95);

    // 3. Beat Grid & Measure Barlines
    const beatsAhead = Math.max(4, Math.min(7.5, (staffEndX - playheadX) / 110));
    const pxPerBeat = (staffEndX - playheadX) / beatsAhead;
    const minBeat = Math.floor(snapshot.currentBeat - 1);
    const maxBeat = Math.ceil(snapshot.currentBeat + beatsAhead);

    for (let b = minBeat; b <= maxBeat; b += 1) {
      if (b < 0 || b > lesson.totalMeasures * lesson.beatsPerMeasure) continue;
      const x = playheadX + (b - snapshot.currentBeat) * pxPerBeat;
      if (x >= clefX + 38 && x <= staffEndX) {
        const isMeasure = b % lesson.beatsPerMeasure === 0;
        const beatInMeasure = (b % lesson.beatsPerMeasure) + 1;

        if (isMeasure) {
          ctx.beginPath();
          ctx.moveTo(x, staffTop);
          ctx.lineTo(x, staffBottom);
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // '1 & 2 & 3 & 4 &' markers above staff
        ctx.fillStyle = 'rgba(148, 163, 184, 0.82)';
        ctx.font = '600 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(beatInMeasure), x, padY + 14);

        const andX = x + pxPerBeat * 0.5;
        if (andX < staffEndX - 8 && b < lesson.totalMeasures * lesson.beatsPerMeasure) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
          ctx.fillText('&', andX, padY + 14);
        }
      }
    }

    // 4. Filter visible notes & group for stems/beams
    const visibleNotes = lesson.notes.filter((n) => {
      const x = playheadX + (n.beat - snapshot.currentBeat) * pxPerBeat;
      return x >= clefX + 36 && x <= staffEndX + 16;
    });

    const waitingSet = new Set(snapshot.waitingNoteIds);

    // Group by beat-step and stem direction for beaming within each beat
    const drawStemGroup = (
      notes: LessonNote[],
      stemDir: 'up' | 'down',
      beamColor: string,
    ) => {
      if (notes.length === 0) return;
      const sorted = [...notes].sort((a, b) => a.beat - b.beat);
      const beamY =
        stemDir === 'up'
          ? staffTop - lineGap * 2.15
          : staffBottom + lineGap * 2.05;

      // Draw stems (neutral studio slate for multi-note chords, per-note color for single stems)
      const points: Array<{ x: number; beat: number }> = [];
      for (const n of sorted) {
        const x = playheadX + (n.beat - snapshot.currentBeat) * pxPerBeat;
        const pos = VOICE_STAFF_MAP[n.voice];
        const noteY = staffTop + pos.slot * lineGap;
        const stemX = stemDir === 'up' ? x + 5 : x - 5;
        const isChord = sorted.some(
          (other) => other.id !== n.id && Math.abs(other.beat - n.beat) < 0.02,
        );

        ctx.beginPath();
        ctx.moveTo(stemX, noteY);
        ctx.lineTo(stemX, beamY);
        ctx.strokeStyle = isChord ? beamColor : pos.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        points.push({ x: stemX, beat: n.beat });
      }

      // Draw eighth/sixteenth beams inside same quarter-beat bucket
      const byQuarter = new Map<number, Array<{ x: number; beat: number }>>();
      for (const pt of points) {
        const q = Math.floor(pt.beat + 1e-4);
        const list = byQuarter.get(q) ?? [];
        if (!list.some((existing) => Math.abs(existing.beat - pt.beat) < 0.02)) {
          list.push(pt);
        }
        byQuarter.set(q, list);
      }

      for (const group of byQuarter.values()) {
        if (group.length < 2) continue;
        const first = group[0];
        const last = group[group.length - 1];
        ctx.fillStyle = beamColor;
        ctx.fillRect(
          first.x,
          stemDir === 'up' ? beamY : beamY - 3,
          Math.max(2, last.x - first.x),
          3.2,
        );

        // Secondary beam if 16th-note subdivisions exist
        const hasSixteenth = group.some(
          (pt, idx) => idx > 0 && pt.beat - group[idx - 1].beat <= 0.28,
        );
        if (hasSixteenth) {
          const secondOffset = stemDir === 'up' ? 5 : -8;
          ctx.fillRect(
            first.x,
            beamY + secondOffset,
            Math.max(2, last.x - first.x),
            2.6,
          );
        }
      }
    };

    const upperNotes = visibleNotes.filter(
      (n) => VOICE_STAFF_MAP[n.voice].stemDir === 'up',
    );
    const lowerNotes = visibleNotes.filter(
      (n) => VOICE_STAFF_MAP[n.voice].stemDir === 'down',
    );

    drawStemGroup(upperNotes, 'up', 'rgba(203, 213, 225, 0.78)');
    drawStemGroup(lowerNotes, 'down', 'rgba(203, 213, 225, 0.78)');

    // 5. Draw Noteheads
    for (const note of visibleNotes) {
      const pos = VOICE_STAFF_MAP[note.voice];
      const x = playheadX + (note.beat - snapshot.currentBeat) * pxPerBeat;
      const y = staffTop + pos.slot * lineGap;
      const grade = snapshot.judgedNoteGrades[note.id];
      const isMissed = grade === 'miss';
      const isWaiting = waitingSet.has(note.id);
      const isAtPlayhead = Math.abs(note.beat - snapshot.currentBeat) < 0.12;
      const padId = VOICE_TO_PAD[note.voice];
      const padActive = (padGlows[padId]?.intensity ?? 0) > 0.2 && isAtPlayhead;
      const color = isMissed ? '#64748B' : pos.color;

      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = isWaiting || isAtPlayhead || padActive ? 16 : isMissed ? 0 : 9;

      if (pos.ledgerLine) {
        ctx.beginPath();
        ctx.moveTo(x - 10, y);
        ctx.lineTo(x + 10, y);
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (pos.symbol === 'x') {
        drawXHead(ctx, x, y, 5.6, color);
        if (note.voice === 'hihat_open') {
          ctx.beginPath();
          ctx.arc(x, y - 12, 4.4, 0, Math.PI * 2);
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.9;
          ctx.stroke();
        }
      } else if (pos.symbol === 'pedal_x') {
        drawXHead(ctx, x, y, 5.1, color);
        ctx.fillStyle = color;
        ctx.font = 'bold 9.5px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('+', x + 6, y + 3);
      } else if (pos.symbol === 'rim') {
        ctx.beginPath();
        ctx.ellipse(x, y, 6.6, 4.8, -0.22, 0, Math.PI * 2);
        ctx.fillStyle = '#0B0F1A';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(x, y, 6.8, 5.0, -0.22, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        if (!isMissed) {
          ctx.beginPath();
          ctx.ellipse(x - 1.5, y - 1.3, 2.4, 1.3, -0.22, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.fill();
        }
      }

      ctx.restore();
    }

    // 6. Glowing Cyan Playhead
    ctx.save();
    ctx.shadowColor = '#22D3EE';
    ctx.shadowBlur = 16;
    const phGrad = ctx.createLinearGradient(playheadX, padY + 6, playheadX, padY + cardH - 6);
    phGrad.addColorStop(0, 'rgba(34, 211, 238, 0.1)');
    phGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.95)');
    phGrad.addColorStop(1, 'rgba(34, 211, 238, 0.1)');
    ctx.strokeStyle = phGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(playheadX, padY + 10);
    ctx.lineTo(playheadX, padY + cardH - 10);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [lesson, snapshot, padGlows, width, height, dpr]);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden">
      <canvas
        ref={canvasRef}
        data-testid="staff-canvas"
        className="w-full h-full block"
      />
      <NotationOverlayBadges snapshot={snapshot} positionClass="bottom-3 left-[18%]" />
    </div>
  );
};
