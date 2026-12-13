import React, { useEffect, useMemo, useRef } from 'react';
import { PAD_META, VOICE_TO_PAD } from '../midi/midiMapper';
import type {
  KitPadId,
  Lesson,
  PadGlowState,
  PracticeSnapshot,
} from '../types/drum';
import { NotationOverlayBadges, useCanvasSize } from './notationHelpers';

export interface RhythmGridCanvasProps {
  lesson: Lesson;
  snapshot: PracticeSnapshot;
  padGlows: Record<KitPadId, PadGlowState>;
  activeLessonPadIds?: KitPadId[];
}

const CANONICAL_PITCH_ORDER: KitPadId[] = [
  'crash',
  'ride',
  'hihat',
  'tom1',
  'tom2',
  'snare',
  'tom3',
  'kick',
  'hihat_pedal',
];

const FALLBACK_PADS: KitPadId[] = ['hihat', 'snare', 'kick'];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawSparkBurst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  intensity: number,
): void {
  const size = 12 + intensity * 12;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;

  const rad = ctx.createRadialGradient(x, y, 1, x, y, size * 1.45);
  rad.addColorStop(0, `rgba(255, 255, 255, ${0.85 * intensity})`);
  rad.addColorStop(0.45, hexToRgba(color, 0.5 * intensity));
  rad.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = rad;
  ctx.beginPath();
  ctx.arc(x, y, size * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Bright diamond/square burst
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  const sq = size * 0.62;
  ctx.fillStyle = `rgba(255, 255, 255, ${0.72 * intensity})`;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.fillRect(-sq / 2, -sq / 2, sq, sq);
  ctx.strokeRect(-sq / 2, -sq / 2, sq, sq);

  // 4-point star flare
  ctx.rotate(-Math.PI / 4);
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.9 * intensity})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-size, 0);
  ctx.lineTo(size, 0);
  ctx.moveTo(0, -size);
  ctx.lineTo(0, size);
  ctx.stroke();

  ctx.restore();
}

export const RhythmGridCanvas: React.FC<RhythmGridCanvasProps> = ({
  lesson,
  snapshot,
  padGlows,
  activeLessonPadIds,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { width, height, dpr } = useCanvasSize(containerRef);

  const visibleRows = useMemo<KitPadId[]>(() => {
    if (!activeLessonPadIds || activeLessonPadIds.length === 0) {
      return FALLBACK_PADS;
    }
    const activeSet = new Set(activeLessonPadIds);
    const ordered = CANONICAL_PITCH_ORDER.filter((padId) => activeSet.has(padId));
    return ordered.length > 0 ? ordered : FALLBACK_PADS;
  }, [activeLessonPadIds]);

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

    const padX = 10;
    const padY = 6;
    const cardW = Math.max(120, width - padX * 2);
    const cardH = Math.max(80, height - padY * 2);

    // Deep indigo studio container card
    drawRoundedRect(ctx, padX, padY, cardW, cardH, 14);
    ctx.fillStyle = 'rgba(13, 19, 36, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const headerH = 20;
    const judgmentX = width * 0.26;
    const labelColW = Math.min(108, Math.max(66, Math.min(width * 0.14, judgmentX - 18)));
    const labelLeft = padX;
    const gridStartX = labelLeft + labelColW;
    const gridEndX = padX + cardW - 10;
    const gridTop = padY + headerH;
    const gridH = Math.max(40, cardH - headerH - 4);
    const rowH = gridH / visibleRows.length;

    const rowIndexMap = new Map<KitPadId, number>();
    visibleRows.forEach((padId, idx) => rowIndexMap.set(padId, idx));
    const mutedSet = new Set(snapshot.mutedPads ?? []);

    // 1. Horizontal Pad Lanes + Left Label Column
    visibleRows.forEach((padId, idx) => {
      const y = gridTop + idx * rowH;
      const meta = PAD_META[padId];
      const glow = padGlows[padId]?.intensity ?? 0;
      const isMuted = mutedSet.has(padId);

      // Subtle alternating row backdrop
      ctx.fillStyle =
        idx % 2 === 0
          ? 'rgba(15, 23, 42, 0.45)'
          : 'rgba(30, 41, 59, 0.24)';
      ctx.fillRect(gridStartX, y, gridEndX - gridStartX, rowH);

      // Left pad label pill cell
      ctx.fillStyle = 'rgba(11, 15, 26, 0.78)';
      ctx.fillRect(labelLeft + 1, y, labelColW - 2, rowH);

      if (isMuted) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
        ctx.fillRect(labelLeft + 1, y, gridEndX - (labelLeft + 1), rowH);
      }

      // Row divider
      ctx.beginPath();
      ctx.moveTo(labelLeft + 4, y + rowH);
      ctx.lineTo(gridEndX, y + rowH);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Center guide line per lane
      ctx.beginPath();
      ctx.moveTo(gridStartX, y + rowH / 2);
      ctx.lineTo(gridEndX, y + rowH / 2);
      ctx.strokeStyle = hexToRgba(
        meta.color,
        isMuted ? 0.06 : glow > 0.1 ? 0.35 : 0.12,
      );
      ctx.lineWidth = 1;
      ctx.stroke();

      // Glowing color dot + pad label on left
      const dotX = labelLeft + 14;
      const centerY = y + rowH / 2;
      ctx.save();
      ctx.shadowColor = meta.color;
      ctx.shadowBlur = isMuted ? 0 : glow > 0.1 ? 12 : 6;
      ctx.fillStyle = isMuted ? hexToRgba(meta.color, 0.32) : meta.color;
      ctx.beginPath();
      ctx.arc(dotX, centerY, glow > 0.1 && !isMuted ? 5.2 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = isMuted
        ? 'rgba(148, 163, 184, 0.48)'
        : glow > 0.1
          ? '#FFFFFF'
          : '#E2E8F0';
      ctx.font = `700 ${Math.max(10, Math.min(12, Math.round(rowH * 0.32)))}px sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const labelMaxW = isMuted ? Math.max(20, labelColW - 58) : labelColW - 28;
      ctx.fillText(meta.label, dotX + 10, centerY, labelMaxW);

      if (isMuted) {
        ctx.fillStyle = 'rgba(251, 113, 133, 0.85)';
        ctx.font = '800 8px sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('SESSİZ', labelLeft + labelColW - 5, centerY);
      }
    });

    // Vertical divider after left column
    ctx.beginPath();
    ctx.moveTo(gridStartX, padY + 4);
    ctx.lineTo(gridStartX, padY + cardH - 4);
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 2. Measure / 16th-Note Scrolling Grid
    const totalBeats = lesson.totalMeasures * lesson.beatsPerMeasure;
    const beatsAhead = Math.max(3.5, Math.min(7.5, (gridEndX - judgmentX) / 105));
    const pxPerBeat = (gridEndX - judgmentX) / beatsAhead;
    const minStep = Math.floor((snapshot.currentBeat - 1.5) * 4);
    const maxStep = Math.ceil((snapshot.currentBeat + beatsAhead + 0.5) * 4);
    const stepsPerMeasure = lesson.beatsPerMeasure * 4;

    ctx.save();
    ctx.beginPath();
    ctx.rect(gridStartX, padY, gridEndX - gridStartX, cardH);
    ctx.clip();

    for (let step = minStep; step <= maxStep; step += 1) {
      const beatVal = step / 4;
      if (beatVal < 0 || beatVal > totalBeats) continue;

      const x = judgmentX + (beatVal - snapshot.currentBeat) * pxPerBeat;
      if (x < gridStartX || x > gridEndX) continue;

      const isMeasure = step % stepsPerMeasure === 0;
      const isQuarter = step % 4 === 0;
      const isEighth = step % 2 === 0;

      ctx.beginPath();
      ctx.moveTo(x, gridTop);
      ctx.lineTo(x, gridTop + gridH);

      if (isMeasure) {
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.44)';
        ctx.lineWidth = 1.6;
      } else if (isQuarter) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
        ctx.lineWidth = 1.1;
      } else if (isEighth) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.lineWidth = 1;
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
        ctx.lineWidth = 0.8;
      }
      ctx.stroke();

      // Beat markers in header
      if (isQuarter && beatVal < totalBeats) {
        const beatInMeasure = (Math.floor(beatVal) % lesson.beatsPerMeasure) + 1;
        ctx.fillStyle = isMeasure
          ? 'rgba(226, 232, 240, 0.92)'
          : 'rgba(148, 163, 184, 0.78)';
        ctx.font = '700 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(beatInMeasure), x, padY + headerH / 2);
      } else if (isEighth && !isQuarter && pxPerBeat >= 54 && beatVal < totalBeats) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.font = '600 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('&', x, padY + headerH / 2);
      }
    }

    // 3. Color-Coded Glowing Rounded Note Blocks
    const waitingSet = new Set(snapshot.waitingNoteIds);
    const blockW = Math.max(16, Math.min(34, pxPerBeat * 0.28));
    const blockH = Math.max(14, Math.min(28, rowH * 0.58));

    for (const note of lesson.notes) {
      const padId = VOICE_TO_PAD[note.voice];
      const rowIdx = rowIndexMap.get(padId);
      if (rowIdx === undefined) continue;

      const x = judgmentX + (note.beat - snapshot.currentBeat) * pxPerBeat;
      const tailW =
        note.voice === 'hihat_open'
          ? (note.durationBeats ?? 0.5) * pxPerBeat
          : 0;

      if (x + blockW / 2 + tailW < gridStartX || x - blockW / 2 > gridEndX) {
        continue;
      }

      const grade = snapshot.judgedNoteGrades[note.id];
      const isMissed = grade === 'miss';
      const isHitPast =
        Boolean(grade) && grade !== 'miss' && note.beat < snapshot.currentBeat - 0.08;
      if (isHitPast) continue;

      const isMutedRow = mutedSet.has(padId);
      const isGhost = note.dynamic === 'ghost';
      const isAccent = note.dynamic === 'accent' || Boolean(note.accent);
      const effBlockW = isGhost
        ? Math.max(12, Math.round(blockW * 0.78))
        : isAccent
          ? Math.round(blockW * 1.06)
          : blockW;
      const effBlockH = isGhost
        ? Math.max(10, Math.round(blockH * 0.7))
        : isAccent
          ? Math.min(Math.max(14, rowH - 4), Math.round(blockH * 1.08))
          : blockH;

      const isWaiting = waitingSet.has(note.id);
      const isNearJudgment = Math.abs(note.beat - snapshot.currentBeat) <= 0.14;
      const baseColor = isMissed || isMutedRow ? '#64748B' : PAD_META[padId].color;
      const centerY = gridTop + rowIdx * rowH + rowH / 2;
      const rx = x - effBlockW / 2;
      const ry = centerY - effBlockH / 2;
      const alpha = isMutedRow ? 0.24 : isMissed ? 0.36 : isGhost ? 0.62 : 0.96;

      // Open Hi-Hat Sustain Tail Bar
      if (note.voice === 'hihat_open' && tailW > 4) {
        const sustainH = Math.max(6, effBlockH * 0.38);
        drawRoundedRect(
          ctx,
          x,
          centerY - sustainH / 2,
          tailW,
          sustainH,
          sustainH / 2,
        );
        ctx.fillStyle = hexToRgba('#22D3EE', isMissed || isMutedRow ? 0.12 : 0.28);
        ctx.fill();
        ctx.strokeStyle = hexToRgba('#22D3EE', isMissed || isMutedRow ? 0.18 : 0.55);
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.save();
      ctx.shadowColor = baseColor;
      ctx.shadowBlur = isMutedRow
        ? 0
        : isAccent
          ? 18
          : isWaiting || isNearJudgment
            ? 18
            : isGhost
              ? 4
              : 10;

      if (note.voice === 'snare_rim') {
        // Hollow coral ring block
        drawRoundedRect(ctx, rx, ry, effBlockW, effBlockH, 7);
        ctx.fillStyle = isMutedRow ? 'rgba(11, 15, 26, 0.45)' : 'rgba(11, 15, 26, 0.92)';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(baseColor, alpha);
        ctx.lineWidth = isAccent ? 3 : 2.6;
        ctx.stroke();
      } else if (note.voice === 'hihat_open') {
        // Double-ring white-cyan block
        drawRoundedRect(ctx, rx, ry, effBlockW, effBlockH, 7);
        ctx.fillStyle = isMutedRow ? 'rgba(11, 15, 26, 0.45)' : 'rgba(11, 15, 26, 0.9)';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(isMutedRow ? '#64748B' : '#22D3EE', alpha);
        ctx.lineWidth = 2.4;
        ctx.stroke();

        drawRoundedRect(ctx, rx + 3, ry + 3, effBlockW - 6, effBlockH - 6, 4);
        ctx.strokeStyle = hexToRgba('#FFFFFF', isMutedRow ? 0.25 : 0.95);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        // Filled glowing rounded block
        drawRoundedRect(ctx, rx, ry, effBlockW, effBlockH, isGhost ? 5 : 7);
        ctx.fillStyle = hexToRgba(baseColor, alpha);
        ctx.fill();

        // Top specular highlight
        drawRoundedRect(ctx, rx + 2, ry + 1.5, effBlockW - 4, effBlockH * 0.34, 3);
        ctx.fillStyle = `rgba(255, 255, 255, ${isMutedRow ? 0.1 : isAccent ? 0.48 : 0.34})`;
        ctx.fill();

        if (isAccent && !isMutedRow) {
          drawRoundedRect(ctx, rx, ry, effBlockW, effBlockH, 7);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        if (note.voice === 'hihat_pedal') {
          ctx.fillStyle = '#0B0F1A';
          ctx.font = `900 ${Math.max(9, Math.round(effBlockH * 0.72))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', x, centerY + 0.5);
        }
      }

      if (isGhost && !isMutedRow) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = hexToRgba(baseColor, 0.75);
        ctx.font = `700 ${Math.max(10, Math.round(effBlockH * 0.92))}px sans-serif`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('(', rx - 1.5, centerY);
        ctx.textAlign = 'left';
        ctx.fillText(')', rx + effBlockW + 1.5, centerY);
      } else if (isAccent && !isMutedRow) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#FDE047';
        ctx.font = '900 10px sans-serif';
        ctx.textBaseline = 'middle';
        const rowTop = gridTop + rowIdx * rowH;
        if (ry - rowTop >= 8) {
          ctx.textAlign = 'center';
          ctx.fillText('>', x, ry - 4.5);
        } else {
          ctx.textAlign = 'right';
          ctx.fillText('>', rx - 2, centerY);
        }
      }

      ctx.restore();
    }

    // 4. Bright Vertical Judgment Line (x = 26% of canvas width)
    ctx.save();
    ctx.shadowColor = '#22D3EE';
    ctx.shadowBlur = 16;
    const jGrad = ctx.createLinearGradient(judgmentX, gridTop, judgmentX, gridTop + gridH);
    jGrad.addColorStop(0, 'rgba(34, 211, 238, 0.25)');
    jGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.98)');
    jGrad.addColorStop(1, 'rgba(34, 211, 238, 0.25)');
    ctx.strokeStyle = jGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(judgmentX, gridTop - 2);
    ctx.lineTo(judgmentX, gridTop + gridH + 2);
    ctx.stroke();

    // Small top pointer triangle on judgment line
    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.moveTo(judgmentX - 5, gridTop - 5);
    ctx.lineTo(judgmentX + 5, gridTop - 5);
    ctx.lineTo(judgmentX, gridTop + 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 5. Spark Bursts on Hit / Match at Judgment Line
    visibleRows.forEach((padId, idx) => {
      const intensity = padGlows[padId]?.intensity ?? 0;
      if (intensity > 0.08) {
        const centerY = gridTop + idx * rowH + rowH / 2;
        drawSparkBurst(ctx, judgmentX, centerY, PAD_META[padId].color, intensity);
      }
    });

    ctx.restore();
    ctx.restore();
  }, [lesson, snapshot, padGlows, visibleRows, width, height, dpr]);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden">
      <canvas
        ref={canvasRef}
        data-testid="grid-canvas"
        className="w-full h-full block"
      />
      <NotationOverlayBadges snapshot={snapshot} positionClass="bottom-2.5 left-[26%]" />
    </div>
  );
};
