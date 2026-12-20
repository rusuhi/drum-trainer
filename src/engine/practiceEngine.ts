import { VOICE_TO_PAD } from '../midi/midiMapper';
import type {
  BackingNoteEvent,
  DrumHitEvent,
  DrumVoice,
  DynamicFeedback,
  GapClickMode,
  HitEvaluation,
  KitPadId,
  Lesson,
  LessonNote,
  PracticeSnapshot,
  PracticeStats,
  TimingGrade,
} from '../types/drum';

export interface PracticeEngineOptions {
  tempoScale?: number;
  waitMode?: boolean;
  metronomeEnabled?: boolean;
  latencyOffsetMs?: number;
  relaxedHiHatScoring?: boolean;
  gapClickMode?: GapClickMode;
  mutedPads?: KitPadId[];
  onMetronomeBeat?: (beatIndex: number, isAccent: boolean) => void;
  onDemoTrigger?: (note: LessonNote) => void;
  onBackingBeat?: (measureIndex: number, beatInMeasure: number) => void;
  onBackingEvent?: (event: BackingNoteEvent) => void;
}

export interface PracticeEngine {
  getSnapshot(): PracticeSnapshot;
  start(nowMs: number, options?: { demo?: boolean }): void;
  pause(nowMs: number): void;
  resume(nowMs: number): void;
  stop(): void;
  setTempoScale(scale: number, nowMs: number): void;
  setWaitMode(enabled: boolean): void;
  setMetronomeEnabled(enabled: boolean): void;
  setMutedPads(pads: KitPadId[]): void;
  setGapClickMode(mode: GapClickMode): void;
  setLoopRange(startMeasure: number, endMeasure: number, enabled: boolean): void;
  setMidiOptions(opts: { latencyOffsetMs?: number; relaxedHiHatScoring?: boolean }): void;
  tick(nowMs: number): PracticeSnapshot;
  registerHit(hit: DrumHitEvent): HitEvaluation | null;
}

const ALL_PADS: KitPadId[] = [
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
const ALL_PADS_SET = new Set<KitPadId>(ALL_PADS);

const CHORD_GROUP_TOLERANCE_BEATS = 0.05;
const PERFECT_WINDOW_MS = 45;
const GOOD_WINDOW_MS = 95;
const MAX_TIMING_WINDOW_MS = 150;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createEmptyPerPad(): Record<
  KitPadId,
  { hit: number; total: number; deltaSumMs: number; deltaCount: number }
> {
  const perPad = {} as Record<
    KitPadId,
    { hit: number; total: number; deltaSumMs: number; deltaCount: number }
  >;
  for (const padId of ALL_PADS) {
    perPad[padId] = { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 };
  }
  return perPad;
}

function createEmptyStats(initialAccuracy = 100): PracticeStats {
  return {
    score: 0,
    combo: 0,
    maxCombo: 0,
    accuracy: initialAccuracy,
    counts: {
      perfect: 0,
      good: 0,
      early: 0,
      late: 0,
      miss: 0,
    },
    extraHits: 0,
    perPad: createEmptyPerPad(),
    timingDeltasMs: [],
    meanDeltaMs: null,
  };
}

function computeAccuracy(
  counts: Record<TimingGrade, number>,
  phase: PracticeSnapshot['phase'],
  isDemo: boolean,
): number {
  if (isDemo) return 0;
  const totalJudged =
    counts.perfect + counts.good + counts.early + counts.late + counts.miss;
  if (totalJudged === 0) {
    return phase === 'completed' ? 0 : 100;
  }
  const weighted =
    counts.perfect * 1.0 +
    counts.good * 0.75 +
    (counts.early + counts.late) * 0.4;
  return Math.round((weighted / totalJudged) * 100);
}

function getBasePoints(grade: TimingGrade): number {
  switch (grade) {
    case 'perfect':
      return 100;
    case 'good':
      return 75;
    case 'early':
    case 'late':
      return 40;
    case 'miss':
      return 0;
  }
}

function getHiHatCoachingTip(
  expectedVoice: DrumVoice,
  hitVoice: DrumVoice,
): string | undefined {
  if (expectedVoice === 'hihat_open' && hitVoice === 'hihat_closed') {
    return "Hi-Hat'i Aç (Open)";
  }
  if (expectedVoice === 'hihat_closed' && hitVoice === 'hihat_open') {
    return 'Pedala Bas (Closed)';
  }
  return undefined;
}

function isOppositeHiHat(expectedVoice: DrumVoice, hitVoice: DrumVoice): boolean {
  return (
    (expectedVoice === 'hihat_open' && hitVoice === 'hihat_closed') ||
    (expectedVoice === 'hihat_closed' && hitVoice === 'hihat_open')
  );
}

function gradeFromDeltaMs(deltaMs: number): TimingGrade {
  const absDelta = Math.abs(deltaMs);
  if (absDelta <= PERFECT_WINDOW_MS) return 'perfect';
  if (absDelta <= GOOD_WINDOW_MS) return 'good';
  return deltaMs < 0 ? 'early' : 'late';
}

export function createPracticeEngine(
  lesson: Lesson,
  options?: PracticeEngineOptions,
): PracticeEngine {
  const sortedNotes: LessonNote[] = [...lesson.notes].sort(
    (a, b) => a.beat - b.beat,
  );
  const sortedBackingEvents: BackingNoteEvent[] = [
    ...(lesson.backingEvents ?? []),
  ].sort((a, b) => a.beat - b.beat);
  const beatsPerMeasure = Math.max(1, lesson.beatsPerMeasure || 4);
  const totalMeasures = Math.max(1, lesson.totalMeasures || 1);
  const totalBeats = totalMeasures * beatsPerMeasure;
  const baseBpm = Math.max(20, lesson.bpm || 80);

  let phase: PracticeSnapshot['phase'] = 'idle';
  let phaseBeforePause: 'count_in' | 'playing' | 'waiting' = 'playing';
  let isDemo = false;
  let tempoScale = clamp(options?.tempoScale ?? 1, 0.5, 1.25);
  let waitMode = Boolean(options?.waitMode ?? false);
  let metronomeEnabled = options?.metronomeEnabled ?? true;
  let latencyOffsetMs = clamp(options?.latencyOffsetMs ?? 0, -150, 150);
  let relaxedHiHatScoring = Boolean(options?.relaxedHiHatScoring ?? false);
  let gapClickMode: GapClickMode =
    options?.gapClickMode === '3+1' || options?.gapClickMode === '2+2'
      ? options.gapClickMode
      : 'off';
  let mutedPadSet = new Set<KitPadId>(
    (options?.mutedPads ?? []).filter((p) => ALL_PADS_SET.has(p)),
  );

  const isNoteMuted = (note: LessonNote): boolean =>
    mutedPadSet.has(VOICE_TO_PAD[note.voice]);

  let loopRange: PracticeSnapshot['loopRange'] = {
    enabled: false,
    startMeasure: 1,
    endMeasure: totalMeasures,
  };

  let currentBeat = 0;
  let anchorBeat = 0;
  let anchorTimeMs = 0;
  let lastTickMs = 0;
  let waitEnteredMs = 0;
  let lastMetronomeBeat = -beatsPerMeasure - 1;

  let waitingNoteIds: string[] = [];
  let waitingPadIds: KitPadId[] = [];
  let judgedNoteGrades: Record<string, TimingGrade> = {};
  let demoTriggeredIds = new Set<string>();
  let triggeredBackingIds = new Set<string>();
  let lastEvaluation: HitEvaluation | null = null;
  let lastCoachTip: string | null = null;
  let stats: PracticeStats = createEmptyStats();

  const msPerBeat = (): number => 60_000 / (baseBpm * tempoScale);

  const getActiveBeatBounds = (): { minBeat: number; maxBeat: number } => {
    if (!loopRange.enabled) {
      return { minBeat: 0, maxBeat: totalBeats };
    }
    const minBeat = (loopRange.startMeasure - 1) * beatsPerMeasure;
    const maxBeat = loopRange.endMeasure * beatsPerMeasure;
    return { minBeat, maxBeat };
  };

  const resetProgress = (keepDemo: boolean) => {
    currentBeat = 0;
    anchorBeat = 0;
    anchorTimeMs = 0;
    lastTickMs = 0;
    waitEnteredMs = 0;
    lastMetronomeBeat = -beatsPerMeasure - 1;
    waitingNoteIds = [];
    waitingPadIds = [];
    judgedNoteGrades = {};
    demoTriggeredIds = new Set<string>();
    triggeredBackingIds = new Set<string>();
    lastEvaluation = null;
    lastCoachTip = null;
    stats = createEmptyStats(keepDemo ? 0 : 100);
    isDemo = keepDemo;
  };

  const applyJudgment = (
    note: LessonNote,
    grade: TimingGrade,
    deltaMs: number,
    hiHatCoaching?: string,
    velocity?: number,
  ): HitEvaluation => {
    judgedNoteGrades[note.id] = grade;
    stats.counts[grade] += 1;
    const padId = VOICE_TO_PAD[note.voice];
    stats.perPad[padId].total += 1;

    let dynamicFeedback: DynamicFeedback | undefined;
    let dynamicCoachTip: string | undefined;

    if (grade === 'miss') {
      stats.combo = 0;
    } else {
      stats.perPad[padId].hit += 1;
      const clampedDelta = Math.round(
        clamp(deltaMs, -MAX_TIMING_WINDOW_MS, MAX_TIMING_WINDOW_MS),
      );
      stats.timingDeltasMs.push(clampedDelta);
      stats.perPad[padId].deltaSumMs += clampedDelta;
      stats.perPad[padId].deltaCount += 1;
      const totalDeltaSum = stats.timingDeltasMs.reduce((acc, d) => acc + d, 0);
      stats.meanDeltaMs = totalDeltaSum / stats.timingDeltasMs.length;

      if (grade === 'perfect' || grade === 'good') {
        stats.combo += 1;
        if (stats.combo > stats.maxCombo) {
          stats.maxCombo = stats.combo;
        }
      }

      let dynamicBonus = 0;
      if (velocity !== undefined) {
        if (note.dynamic === 'ghost') {
          if (velocity <= 65) {
            dynamicFeedback = 'matched';
            dynamicBonus = 15;
          } else {
            dynamicFeedback = 'too_loud';
            dynamicCoachTip = 'Hafif vur (Ghost Note)';
          }
        } else if (note.dynamic === 'accent') {
          if (velocity >= 85) {
            dynamicFeedback = 'matched';
            dynamicBonus = 15;
          } else {
            dynamicFeedback = 'too_soft';
            dynamicCoachTip = 'Güçlü vur (Accent)';
          }
        }
      }

      const basePoints = getBasePoints(grade);
      const multiplier = 1 + Math.min(4, Math.floor(stats.combo / 10)) * 0.25;
      stats.score += Math.round(basePoints * multiplier) + dynamicBonus;
    }

    stats.accuracy = computeAccuracy(stats.counts, phase, isDemo);

    const evaluation: HitEvaluation = {
      noteId: note.id,
      voice: note.voice,
      grade,
      deltaMs: Math.round(deltaMs),
      ...(hiHatCoaching ? { hiHatCoaching } : {}),
      ...(dynamicFeedback ? { dynamicFeedback } : {}),
    };
    lastEvaluation = evaluation;
    lastCoachTip = hiHatCoaching ?? dynamicCoachTip ?? null;
    return evaluation;
  };

  const isMeasureGapSilenced = (measureIndex: number): boolean =>
    (gapClickMode === '3+1' && measureIndex % 4 === 3) ||
    (gapClickMode === '2+2' && measureIndex % 4 >= 2);

  const fireMetronomeThrough = (
    fromExclusiveBeat: number,
    toInclusiveBeat: number,
    inCountIn: boolean,
  ) => {
    const startInt = Math.max(lastMetronomeBeat + 1, Math.floor(fromExclusiveBeat));
    const endInt = Math.floor(toInclusiveBeat);
    for (let b = startInt; b <= endInt; b += 1) {
      if (inCountIn) {
        if (b >= -beatsPerMeasure && b < 0) {
          const mod = ((b % beatsPerMeasure) + beatsPerMeasure) % beatsPerMeasure;
          options?.onMetronomeBeat?.(b, mod === 0);
          lastMetronomeBeat = b;
        }
      } else if (b >= 0 && b < totalBeats) {
        const { maxBeat } = getActiveBeatBounds();
        if (b < maxBeat) {
          const measureIndex = Math.floor(b / beatsPerMeasure);
          const beatInMeasure = b % beatsPerMeasure;
          if (!isMeasureGapSilenced(measureIndex)) {
            if (metronomeEnabled) {
              options?.onMetronomeBeat?.(b, beatInMeasure === 0);
            }
            if (sortedBackingEvents.length === 0) {
              options?.onBackingBeat?.(measureIndex, beatInMeasure);
            }
          }
          lastMetronomeBeat = b;
        }
      }
    }
  };

  const triggerBackingEventsUpTo = (
    beatLimit: number,
    minBeat: number,
    maxBeat: number,
  ) => {
    if (sortedBackingEvents.length === 0) return;
    for (const ev of sortedBackingEvents) {
      if (ev.beat < minBeat) continue;
      if (ev.beat >= maxBeat || ev.beat > beatLimit) break;
      if (triggeredBackingIds.has(ev.id)) continue;
      triggeredBackingIds.add(ev.id);
      const measureIndex = Math.floor(ev.beat / beatsPerMeasure);
      if (!isMeasureGapSilenced(measureIndex)) {
        options?.onBackingEvent?.(ev);
      }
    }
  };

  const triggerDemoNotesUpTo = (beatLimit: number, minBeat: number) => {
    if (!isDemo) return;
    for (const note of sortedNotes) {
      if (note.beat < minBeat) continue;
      if (isNoteMuted(note)) continue;
      if (note.beat <= beatLimit && !demoTriggeredIds.has(note.id)) {
        demoTriggeredIds.add(note.id);
        options?.onDemoTrigger?.(note);
      }
    }
  };

  const markMissedNotes = (songBeat: number, minBeat: number, forceEndBeat?: number) => {
    if (waitMode || isDemo) return;
    const beatMs = msPerBeat();
    for (const note of sortedNotes) {
      if (note.beat < minBeat) continue;
      if (forceEndBeat !== undefined && note.beat >= forceEndBeat) continue;
      if (judgedNoteGrades[note.id] !== undefined) continue;
      if (isNoteMuted(note)) continue;

      const elapsedPastNoteMs = (songBeat - note.beat) * beatMs;
      if (elapsedPastNoteMs > MAX_TIMING_WINDOW_MS || forceEndBeat !== undefined) {
        applyJudgment(note, 'miss', elapsedPastNoteMs);
      }
    }
  };

  const findNextWaitChordGroup = (
    minBeat: number,
    maxBeat: number,
  ): LessonNote[] => {
    let firstUnjudged: LessonNote | null = null;
    for (const note of sortedNotes) {
      if (note.beat < minBeat || note.beat >= maxBeat) continue;
      if (judgedNoteGrades[note.id] !== undefined) continue;
      if (isNoteMuted(note)) continue;
      firstUnjudged = note;
      break;
    }
    if (!firstUnjudged) return [];

    const group: LessonNote[] = [];
    for (const note of sortedNotes) {
      if (note.beat < minBeat || note.beat >= maxBeat) continue;
      if (judgedNoteGrades[note.id] !== undefined) continue;
      if (isNoteMuted(note)) continue;
      if (Math.abs(note.beat - firstUnjudged.beat) <= CHORD_GROUP_TOLERANCE_BEATS) {
        group.push(note);
      } else if (note.beat > firstUnjudged.beat + CHORD_GROUP_TOLERANCE_BEATS) {
        break;
      }
    }
    return group;
  };

  const refreshWaitingState = () => {
    if (waitingNoteIds.length === 0) {
      waitingPadIds = [];
      return;
    }
    const pads = new Set<KitPadId>();
    for (const id of waitingNoteIds) {
      const note = sortedNotes.find((n) => n.id === id);
      if (note) {
        pads.add(VOICE_TO_PAD[note.voice]);
      }
    }
    waitingPadIds = Array.from(pads);
  };

  const advanceBeatAt = (nowMs: number): number => {
    const dtMs = Math.max(0, nowMs - anchorTimeMs);
    return anchorBeat + dtMs / msPerBeat();
  };

  const getSnapshot = (): PracticeSnapshot => ({
    phase,
    isDemo,
    currentBeat,
    totalBeats,
    effectiveBpm: Math.round(baseBpm * tempoScale * 100) / 100,
    tempoScale,
    waitMode,
    metronomeEnabled,
    mutedPads: Array.from(mutedPadSet),
    gapClickMode,
    loopRange: { ...loopRange },
    waitingNoteIds: [...waitingNoteIds],
    waitingPadIds: [...waitingPadIds],
    judgedNoteGrades: { ...judgedNoteGrades },
    lastEvaluation: lastEvaluation ? { ...lastEvaluation } : null,
    lastCoachTip,
    stats: {
      score: stats.score,
      combo: stats.combo,
      maxCombo: stats.maxCombo,
      accuracy: stats.accuracy,
      counts: { ...stats.counts },
      extraHits: stats.extraHits,
      perPad: Object.fromEntries(
        ALL_PADS.map((p) => [p, { ...stats.perPad[p] }]),
      ) as Record<
        KitPadId,
        { hit: number; total: number; deltaSumMs: number; deltaCount: number }
      >,
      timingDeltasMs: [...stats.timingDeltasMs],
      meanDeltaMs: stats.meanDeltaMs,
    },
  });

  return {
    getSnapshot,

    start(nowMs, startOpts) {
      resetProgress(Boolean(startOpts?.demo));
      phase = 'count_in';
      currentBeat = -beatsPerMeasure;
      anchorBeat = -beatsPerMeasure;
      anchorTimeMs = nowMs;
      lastTickMs = nowMs;
      lastMetronomeBeat = -beatsPerMeasure - 1;
    },

    pause(nowMs) {
      if (phase === 'playing' || phase === 'count_in') {
        currentBeat = advanceBeatAt(nowMs);
        anchorBeat = currentBeat;
        anchorTimeMs = nowMs;
        lastTickMs = nowMs;
        phaseBeforePause = phase;
        phase = 'paused';
      } else if (phase === 'waiting') {
        lastTickMs = nowMs;
        phaseBeforePause = 'waiting';
        phase = 'paused';
      }
    },

    resume(nowMs) {
      if (phase !== 'paused') return;
      phase = phaseBeforePause;
      anchorBeat = currentBeat;
      anchorTimeMs = nowMs;
      lastTickMs = nowMs;
      if (phase === 'waiting') {
        waitEnteredMs = nowMs;
      }
    },

    stop() {
      phase = 'idle';
      resetProgress(false);
    },

    setTempoScale(scale, nowMs) {
      const nextScale = clamp(scale, 0.5, 1.25);
      if (phase === 'playing' || phase === 'count_in') {
        currentBeat = advanceBeatAt(nowMs);
        anchorBeat = currentBeat;
        anchorTimeMs = nowMs;
        lastTickMs = nowMs;
      }
      tempoScale = nextScale;
    },

    setWaitMode(enabled) {
      waitMode = enabled;
      if (!enabled) {
        if (phase === 'waiting') {
          waitingNoteIds = [];
          waitingPadIds = [];
          phase = 'playing';
          anchorBeat = currentBeat;
          anchorTimeMs = lastTickMs;
        } else if (phase === 'paused' && phaseBeforePause === 'waiting') {
          waitingNoteIds = [];
          waitingPadIds = [];
          phaseBeforePause = 'playing';
        }
      }
    },

    setMetronomeEnabled(enabled) {
      metronomeEnabled = enabled;
    },

    setMutedPads(pads) {
      mutedPadSet = new Set(pads.filter((p) => ALL_PADS_SET.has(p)));

      if (
        phase === 'waiting' ||
        (phase === 'paused' && phaseBeforePause === 'waiting')
      ) {
        const { minBeat, maxBeat } = getActiveBeatBounds();
        waitingNoteIds = sortedNotes
          .filter(
            (n) =>
              n.beat >= minBeat &&
              n.beat < maxBeat &&
              judgedNoteGrades[n.id] === undefined &&
              !isNoteMuted(n) &&
              Math.abs(n.beat - currentBeat) <= CHORD_GROUP_TOLERANCE_BEATS,
          )
          .map((n) => n.id);
        refreshWaitingState();

        if (waitingNoteIds.length === 0) {
          if (phase === 'waiting') {
            phase = 'playing';
            anchorBeat = currentBeat;
            anchorTimeMs = lastTickMs;
          } else {
            phaseBeforePause = 'playing';
          }
        }
      }
    },

    setGapClickMode(mode) {
      gapClickMode = mode === '3+1' || mode === '2+2' ? mode : 'off';
    },

    setLoopRange(startMeasure, endMeasure, enabled) {
      const clampedStart = clamp(Math.round(startMeasure), 1, totalMeasures);
      const clampedEnd = clamp(Math.round(endMeasure), clampedStart, totalMeasures);
      loopRange = {
        enabled,
        startMeasure: clampedStart,
        endMeasure: clampedEnd,
      };
    },

    setMidiOptions(opts) {
      if (opts.latencyOffsetMs !== undefined) {
        latencyOffsetMs = clamp(Math.round(opts.latencyOffsetMs), -150, 150);
      }
      if (opts.relaxedHiHatScoring !== undefined) {
        relaxedHiHatScoring = opts.relaxedHiHatScoring;
      }
    },

    tick(nowMs) {
      lastTickMs = Math.max(lastTickMs, nowMs);
      if (phase === 'idle' || phase === 'paused' || phase === 'completed') {
        return getSnapshot();
      }

      if (phase === 'waiting') {
        anchorBeat = currentBeat;
        anchorTimeMs = nowMs;
        return getSnapshot();
      }

      let nextBeat = advanceBeatAt(nowMs);

      if (phase === 'count_in') {
        if (nextBeat < 0) {
          fireMetronomeThrough(-beatsPerMeasure, nextBeat, true);
          currentBeat = nextBeat;
          return getSnapshot();
        }

        // Finish count-in beats up to -1
        fireMetronomeThrough(-beatsPerMeasure, -0.0001, true);

        const { minBeat } = getActiveBeatBounds();
        const overshootBeats = nextBeat;
        phase = 'playing';
        currentBeat = minBeat + overshootBeats;
        anchorBeat = currentBeat;
        anchorTimeMs = nowMs;
        lastMetronomeBeat = Math.floor(minBeat) - 1;
        nextBeat = currentBeat;
      }

      // Now in 'playing' phase
      const { minBeat, maxBeat } = getActiveBeatBounds();

      // Handle Wait Mode chord pause before advancing past groupBeat
      if (waitMode && !isDemo) {
        const group = findNextWaitChordGroup(minBeat, maxBeat);
        if (group.length > 0 && nextBeat >= group[0].beat) {
          const groupBeat = group[0].beat;
          fireMetronomeThrough(minBeat, groupBeat, false);
          triggerBackingEventsUpTo(groupBeat, minBeat, maxBeat);
          currentBeat = groupBeat;
          anchorBeat = groupBeat;
          anchorTimeMs = nowMs;
          waitEnteredMs = nowMs;
          phase = 'waiting';
          waitingNoteIds = group.map((n) => n.id);
          refreshWaitingState();
          return getSnapshot();
        }
      }

      // Handle A-B loop wrap or song completion
      if (loopRange.enabled && nextBeat >= maxBeat) {
        fireMetronomeThrough(minBeat, maxBeat - 0.0001, false);
        triggerBackingEventsUpTo(maxBeat - 0.0001, minBeat, maxBeat);
        triggerDemoNotesUpTo(maxBeat - 0.0001, minBeat);
        markMissedNotes(maxBeat, minBeat, maxBeat);

        const loopLength = Math.max(0.001, maxBeat - minBeat);
        const remainder = (nextBeat - maxBeat) % loopLength;
        const wrappedBeat = minBeat + remainder;

        // Clear judged & demo flags inside loop range for the next pass
        for (const note of sortedNotes) {
          if (note.beat >= minBeat && note.beat < maxBeat) {
            delete judgedNoteGrades[note.id];
            demoTriggeredIds.delete(note.id);
          }
        }
        for (const ev of sortedBackingEvents) {
          if (ev.beat >= minBeat && ev.beat < maxBeat) {
            triggeredBackingIds.delete(ev.id);
          }
        }
        waitingNoteIds = [];
        waitingPadIds = [];

        currentBeat = wrappedBeat;
        anchorBeat = wrappedBeat;
        anchorTimeMs = nowMs;
        lastMetronomeBeat = Math.floor(minBeat) - 1;

        fireMetronomeThrough(minBeat, wrappedBeat, false);
        triggerBackingEventsUpTo(wrappedBeat, minBeat, maxBeat);
        triggerDemoNotesUpTo(wrappedBeat, minBeat);
        return getSnapshot();
      }

      if (!loopRange.enabled && nextBeat >= totalBeats) {
        fireMetronomeThrough(0, totalBeats - 0.0001, false);
        triggerBackingEventsUpTo(totalBeats - 0.0001, 0, totalBeats);
        triggerDemoNotesUpTo(totalBeats - 0.0001, 0);
        markMissedNotes(totalBeats, 0, totalBeats);
        currentBeat = totalBeats;
        anchorBeat = totalBeats;
        anchorTimeMs = nowMs;
        phase = 'completed';
        stats.accuracy = computeAccuracy(stats.counts, phase, isDemo);
        waitingNoteIds = [];
        waitingPadIds = [];
        return getSnapshot();
      }

      // Normal playing progression
      fireMetronomeThrough(minBeat, nextBeat, false);
      triggerBackingEventsUpTo(nextBeat, minBeat, maxBeat);
      triggerDemoNotesUpTo(nextBeat, minBeat);
      markMissedNotes(nextBeat, minBeat);
      currentBeat = nextBeat;

      return getSnapshot();
    },

    registerHit(hit) {
      if (
        phase !== 'playing' &&
        phase !== 'count_in' &&
        phase !== 'waiting'
      ) {
        return null;
      }
      if (isDemo) {
        return null;
      }
      if (mutedPadSet.has(hit.padId)) {
        return null;
      }

      const effectiveHitMs = hit.timestampMs + latencyOffsetMs;
      const beatMs = msPerBeat();

      if (phase === 'waiting') {
        const waitingNotes = waitingNoteIds
          .map((id) => sortedNotes.find((n) => n.id === id))
          .filter((n): n is LessonNote => n !== undefined && !isNoteMuted(n));

        // 1. Exact voice match in waiting group
        const exactMatch = waitingNotes.find((n) => n.voice === hit.voice);
        if (exactMatch) {
          const rawDelta = effectiveHitMs - waitEnteredMs;
          const grade =
            Math.abs(rawDelta) <= MAX_TIMING_WINDOW_MS
              ? gradeFromDeltaMs(rawDelta)
              : 'late';
          const evaluation = applyJudgment(
            exactMatch,
            grade,
            rawDelta,
            undefined,
            hit.velocity,
          );
          waitingNoteIds = waitingNoteIds.filter((id) => id !== exactMatch.id);
          refreshWaitingState();

          if (waitingNoteIds.length === 0) {
            phase = 'playing';
            anchorBeat = currentBeat;
            anchorTimeMs = Math.max(lastTickMs, hit.timestampMs);
          }
          return evaluation;
        }

        // 2. Check Hi-Hat open/closed mismatch in waiting group
        const oppositeHiHat = waitingNotes.find((n) =>
          isOppositeHiHat(n.voice, hit.voice),
        );
        if (oppositeHiHat) {
          const tip = getHiHatCoachingTip(oppositeHiHat.voice, hit.voice);
          if (relaxedHiHatScoring) {
            const rawDelta = effectiveHitMs - waitEnteredMs;
            const grade =
              Math.abs(rawDelta) <= MAX_TIMING_WINDOW_MS
                ? gradeFromDeltaMs(rawDelta)
                : 'late';
            const evaluation = applyJudgment(
              oppositeHiHat,
              grade,
              rawDelta,
              tip,
              hit.velocity,
            );
            waitingNoteIds = waitingNoteIds.filter((id) => id !== oppositeHiHat.id);
            refreshWaitingState();

            if (waitingNoteIds.length === 0) {
              phase = 'playing';
              anchorBeat = currentBeat;
              anchorTimeMs = Math.max(lastTickMs, hit.timestampMs);
            }
            return evaluation;
          }

          stats.extraHits += 1;
          lastCoachTip = tip ?? null;
          lastEvaluation = null;
          return null;
        }

        // 3. Unmatched extra hit while waiting
        stats.extraHits += 1;
        return null;
      }

      // Active playing or late count-in window
      const { minBeat, maxBeat } = getActiveBeatBounds();
      const effectiveAnchorBeat =
        phase === 'count_in' ? anchorBeat + minBeat : anchorBeat;
      let bestExact: { note: LessonNote; deltaMs: number; absDelta: number } | null =
        null;
      let bestOppositeHiHat: {
        note: LessonNote;
        deltaMs: number;
        absDelta: number;
      } | null = null;

      for (const note of sortedNotes) {
        if (note.beat < minBeat || note.beat >= maxBeat) continue;
        if (judgedNoteGrades[note.id] !== undefined) continue;
        if (isNoteMuted(note)) continue;

        const noteTargetMs =
          anchorTimeMs + (note.beat - effectiveAnchorBeat) * beatMs;
        const deltaMs = effectiveHitMs - noteTargetMs;
        const absDelta = Math.abs(deltaMs);

        if (absDelta > MAX_TIMING_WINDOW_MS) continue;

        if (note.voice === hit.voice) {
          if (!bestExact || absDelta < bestExact.absDelta) {
            bestExact = { note, deltaMs, absDelta };
          }
        } else if (isOppositeHiHat(note.voice, hit.voice)) {
          if (!bestOppositeHiHat || absDelta < bestOppositeHiHat.absDelta) {
            bestOppositeHiHat = { note, deltaMs, absDelta };
          }
        }
      }

      if (bestExact) {
        const grade = gradeFromDeltaMs(bestExact.deltaMs);
        return applyJudgment(
          bestExact.note,
          grade,
          bestExact.deltaMs,
          undefined,
          hit.velocity,
        );
      }

      if (bestOppositeHiHat) {
        const tip = getHiHatCoachingTip(bestOppositeHiHat.note.voice, hit.voice);
        if (relaxedHiHatScoring) {
          const grade = gradeFromDeltaMs(bestOppositeHiHat.deltaMs);
          return applyJudgment(
            bestOppositeHiHat.note,
            grade,
            bestOppositeHiHat.deltaMs,
            tip,
            hit.velocity,
          );
        }

        stats.extraHits += 1;
        lastCoachTip = tip ?? null;
        lastEvaluation = null;
        return null;
      }

      stats.extraHits += 1;
      return null;
    },
  };
}
