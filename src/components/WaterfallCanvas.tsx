import React, { useEffect, useRef } from 'react';
import { PAD_META, VOICE_TO_PAD } from '../midi/midiMapper';
import type {
  KitPadId,
  Lesson,
  PadGlowState,
  PracticeSnapshot,
} from '../types/drum';
import { NotationOverlayBadges, useCanvasSize } from './notationHelpers';

export interface WaterfallCanvasProps {
  lesson: Lesson;
  snapshot: PracticeSnapshot;
  padGlows: Record<KitPadId, PadGlowState>;
}

const WATERFALL_LANES: KitPadId[] = [
  'hihat',
  'crash',
  'snare',
  'tom1',
  'tom2',
  'tom3',
  'ride',
];

const LANE_INDEX_MAP: Partial<Record<KitPadId, number>> = {
  hihat: 0,
  crash: 1,
  snare: 2,
  tom1: 3,
  tom2: 4,
  tom3: 5,
  ride: 6,
};

const LOOKAHEAD_BEATS = 4.0;
const PAST_BEATS = 0.55;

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

export const WaterfallCanvas: React.FC<WaterfallCanvasProps> = ({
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

    const topY = 8;
    const hitY = height * 0.84;
    const bottomY = height;
    const topSpan = Math.min(width * 0.44, 500);
    const bottomSpan = Math.min(width * 0.84, 960);

    const progressFromDelta = (deltaBeats: number): number => {
      const linear = 1 - deltaBeats / LOOKAHEAD_BEATS;
      if (linear <= 0) return 0;
      if (linear <= 1) return Math.pow(linear, 1.28);
      return 1 + (linear - 1) * 1.15;
    };

    const yFromProgress = (p: number): number => topY + (hitY - topY) * p;
    const spanAtY = (y: number): number => {
      const ratio = (y - topY) / Math.max(1, hitY - topY);
      return topSpan + (bottomSpan - topSpan) * ratio;
    };
    const leftAtY = (y: number): number => (width - spanAtY(y)) / 2;

    // 1. Draw 7 perspective lanes
    for (let i = 0; i < WATERFALL_LANES.length; i += 1) {
      const padId = WATERFALL_LANES[i];
      const color = PAD_META[padId].color;

      const xTopL = leftAtY(topY) + (i / 7) * topSpan;
      const xTopR = leftAtY(topY) + ((i + 1) / 7) * topSpan;
      const xBotL = leftAtY(bottomY) + (i / 7) * spanAtY(bottomY);
      const xBotR = leftAtY(bottomY) + ((i + 1) / 7) * spanAtY(bottomY);

      const grad = ctx.createLinearGradient(0, topY, 0, bottomY);
      grad.addColorStop(0, hexToRgba(color, 0.03));
      grad.addColorStop(0.75, hexToRgba(color, 0.13));
      grad.addColorStop(1, hexToRgba(color, 0.2));

      ctx.beginPath();
      ctx.moveTo(xTopL, topY);
      ctx.lineTo(xTopR, topY);
      ctx.lineTo(xBotR, bottomY);
      ctx.lineTo(xBotL, bottomY);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Divider line
      ctx.beginPath();
      ctx.moveTo(xTopL, topY);
      ctx.lineTo(xBotL, bottomY);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Rightmost outer lane border
    ctx.beginPath();
    ctx.moveTo(leftAtY(topY) + topSpan, topY);
    ctx.lineTo(leftAtY(bottomY) + spanAtY(bottomY), bottomY);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 2. Beat & Measure Horizontal Grid Lines
    const startBeat = Math.max(0, Math.floor(snapshot.currentBeat));
    const endBeat = Math.ceil(snapshot.currentBeat + LOOKAHEAD_BEATS);
    for (let b = startBeat; b <= endBeat; b += 1) {
      const delta = b - snapshot.currentBeat;
      if (delta < -PAST_BEATS || delta > LOOKAHEAD_BEATS) continue;
      const p = progressFromDelta(delta);
      const y = yFromProgress(p);
      const isMeasure = b % lesson.beatsPerMeasure === 0;
      const xL = leftAtY(y);
      const span = spanAtY(y);

      ctx.beginPath();
      ctx.moveTo(xL, y);
      ctx.lineTo(xL + span, y);
      ctx.strokeStyle = isMeasure
        ? 'rgba(226, 232, 240, 0.36)'
        : 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = isMeasure ? 1.5 : 1;
      ctx.stroke();
    }

    // 3. Glowing Hit Target Line
    const hitLeft = leftAtY(hitY);
    const hitSpan = spanAtY(hitY);
    const lineGrad = ctx.createLinearGradient(hitLeft, hitY, hitLeft + hitSpan, hitY);
    WATERFALL_LANES.forEach((padId, idx) => {
      lineGrad.addColorStop((idx + 0.5) / 7, PAD_META[padId].color);
    });
    ctx.save();
    ctx.shadowColor = '#22D3EE';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(hitLeft - 10, hitY);
    ctx.lineTo(hitLeft + hitSpan + 10, hitY);
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();

    // 4. Visible Notes (sorted farthest first)
    const waitingSet = new Set(snapshot.waitingNoteIds);
    const visibleNotes = lesson.notes
      .filter((note) => {
        const delta = note.beat - snapshot.currentBeat;
        const tailEnd = delta + (note.durationBeats ?? 0);
        return tailEnd >= -PAST_BEATS && delta <= LOOKAHEAD_BEATS;
      })
      .sort((a, b) => b.beat - a.beat);

    for (const note of visibleNotes) {
      const grade = snapshot.judgedNoteGrades[note.id];
      if (grade && grade !== 'miss' && note.beat < snapshot.currentBeat) {
        continue;
      }

      const delta = note.beat - snapshot.currentBeat;
      const p = progressFromDelta(delta);
      const y = yFromProgress(p);
      const span = spanAtY(y);
      const left = leftAtY(y);
      const noteH = Math.max(7, Math.min(15, 7 + p * 7));
      const isMissed = grade === 'miss';
      const isWaiting = waitingSet.has(note.id);
      const alpha = isMissed ? 0.35 : 0.95;

      // Kick spans all 7 lanes as horizontal glowing orange bar
      if (note.voice === 'kick') {
        const barW = span - 16;
        const barX = left + 8;
        const barY = y - noteH / 2;
        const kickColor = isMissed ? '#94A3B8' : PAD_META.kick.color;

        ctx.save();
        ctx.shadowColor = kickColor;
        ctx.shadowBlur = isWaiting ? 20 : 12;
        drawRoundedRect(ctx, barX, barY, barW, noteH + 2, 6);
        ctx.fillStyle = hexToRgba(kickColor, alpha);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 237, 213, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const padId = VOICE_TO_PAD[note.voice];
      const laneIdx = LANE_INDEX_MAP[padId] ?? 0;
      const laneW = span / 7;
      const padColor = isMissed ? '#94A3B8' : PAD_META[padId].color;
      const pillW = Math.max(18, laneW * 0.78);
      const pillX = left + laneIdx * laneW + (laneW - pillW) / 2;
      const pillY = y - noteH / 2;

      // Open Hi-Hat Sustain Tail
      if (note.voice === 'hihat_open') {
        const tailBeats = note.durationBeats ?? 0.5;
        const pTail = progressFromDelta(Math.min(LOOKAHEAD_BEATS, delta + tailBeats));
        const yTail = yFromProgress(pTail);
        const tailLaneW = spanAtY(yTail) / 7;
        const tailPillW = Math.max(10, tailLaneW * 0.44);
        const tailX = leftAtY(yTail) + laneIdx * tailLaneW + (tailLaneW - tailPillW) / 2;

        ctx.beginPath();
        ctx.moveTo(pillX + pillW * 0.28, y);
        ctx.lineTo(tailX, yTail);
        ctx.lineTo(tailX + tailPillW, yTail);
        ctx.lineTo(pillX + pillW * 0.72, y);
        ctx.closePath();
        ctx.fillStyle = hexToRgba('#22D3EE', 0.28);
        ctx.fill();
      }

      ctx.save();
      ctx.shadowColor = padColor;
      ctx.shadowBlur = isWaiting ? 18 : 11;

      if (note.voice === 'snare_rim') {
        // Hollow red ring in Snare lane
        drawRoundedRect(ctx, pillX, pillY, pillW, noteH, 6);
        ctx.fillStyle = 'rgba(11, 15, 26, 0.88)';
        ctx.fill();
        ctx.strokeStyle = padColor;
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else if (note.voice === 'hihat_open') {
        // Double-ring hollow cyan-white pill
        drawRoundedRect(ctx, pillX, pillY, pillW, noteH + 2, 7);
        ctx.fillStyle = 'rgba(11, 15, 26, 0.85)';
        ctx.fill();
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        drawRoundedRect(ctx, pillX + 3, pillY + 2.5, pillW - 6, noteH - 3, 4);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        // Standard filled 3D pill
        drawRoundedRect(ctx, pillX, pillY, pillW, noteH, 6);
        ctx.fillStyle = hexToRgba(padColor, alpha);
        ctx.fill();

        // Top specular bevel
        drawRoundedRect(ctx, pillX + 2, pillY + 1.5, pillW - 4, noteH * 0.35, 3);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.fill();

        if (note.voice === 'hihat_pedal') {
          ctx.fillStyle = '#0B0F1A';
          ctx.font = `bold ${Math.max(10, Math.round(noteH * 0.88))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', pillX + pillW / 2, y + 0.5);
        }
      }

      ctx.restore();
    }

    // 5. Strike Flash / Sparks on Hit Line
    const activeSparkPads: Array<{ x: number; color: string; intensity: number }> = [];
    WATERFALL_LANES.forEach((padId, idx) => {
      const intensity = padGlows[padId]?.intensity ?? 0;
      if (intensity > 0.08) {
        const laneW = hitSpan / 7;
        activeSparkPads.push({
          x: hitLeft + idx * laneW + laneW / 2,
          color: PAD_META[padId].color,
          intensity,
        });
      }
    });
    if ((padGlows.kick?.intensity ?? 0) > 0.08) {
      activeSparkPads.push({
        x: width / 2,
        color: PAD_META.kick.color,
        intensity: padGlows.kick.intensity,
      });
    }

    for (const spark of activeSparkPads) {
      ctx.save();
      const grad = ctx.createRadialGradient(
        spark.x,
        hitY,
        2,
        spark.x,
        hitY,
        28 * spark.intensity + 10,
      );
      grad.addColorStop(0, `rgba(255, 255, 255, ${spark.intensity * 0.9})`);
      grad.addColorStop(0.45, hexToRgba(spark.color, spark.intensity * 0.6));
      grad.addColorStop(1, hexToRgba(spark.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(spark.x, hitY, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }, [lesson, snapshot, padGlows, width, height, dpr]);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden">
      <canvas
        ref={canvasRef}
        data-testid="waterfall-canvas"
        className="w-full h-full block"
      />
      <NotationOverlayBadges snapshot={snapshot} positionClass="bottom-5 left-1/2" />
    </div>
  );
};
