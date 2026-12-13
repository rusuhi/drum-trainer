import { describe, expect, it, vi } from 'vitest';
import { createPracticeEngine } from '../../src/engine/practiceEngine';
import { VOICE_TO_PAD } from '../../src/midi/midiMapper';
import type { DrumHitEvent, DrumVoice, Lesson, LessonNote } from '../../src/types/drum';

function makeLesson(notes: LessonNote[], overrides?: Partial<Lesson>): Lesson {
  return {
    id: 'test-lesson',
    title: 'Test Lesson',
    description: 'Test',
    category: 'Temel',
    difficulty: 1,
    bpm: 60, // 1000ms per beat for clean math
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 2,
    notes,
    ...overrides,
  };
}

function makeHit(
  voice: DrumVoice,
  timestampMs: number,
  velocity = 100,
): DrumHitEvent {
  return {
    voice,
    padId: VOICE_TO_PAD[voice],
    velocity,
    timestampMs,
    source: 'usb',
  };
}

describe('practiceEngine', () => {
  it('runs 4-beat count-in (-4..0) calling onMetronomeBeat and transitions to playing', () => {
    const notes: LessonNote[] = [{ id: 'n1', beat: 0, voice: 'kick' }];
    const metronomeBeats: Array<{ beatIndex: number; isAccent: boolean }> = [];
    const engine = createPracticeEngine(makeLesson(notes, { totalMeasures: 1 }), {
      onMetronomeBeat: (beatIndex, isAccent) => {
        metronomeBeats.push({ beatIndex, isAccent });
      },
    });

    engine.start(1000);
    expect(engine.getSnapshot().phase).toBe('count_in');
    expect(engine.getSnapshot().currentBeat).toBe(-4);

    // Beat -4 (t=1000), -3 (2000), -2 (3000), -1 (4000)
    expect(engine.tick(1000).currentBeat).toBe(-4);
    expect(engine.tick(2000).currentBeat).toBe(-3);
    expect(engine.tick(3000).currentBeat).toBe(-2);
    expect(engine.tick(4000).currentBeat).toBe(-1);

    // Transition to playing at t=5000 (beat 0)
    const snapAtStart = engine.tick(5000);
    expect(snapAtStart.phase).toBe('playing');
    expect(snapAtStart.currentBeat).toBe(0);

    expect(metronomeBeats).toEqual([
      { beatIndex: -4, isAccent: true },
      { beatIndex: -3, isAccent: false },
      { beatIndex: -2, isAccent: false },
      { beatIndex: -1, isAccent: false },
      { beatIndex: 0, isAccent: true },
    ]);
  });

  it('grades perfect, good, early, late, automatic miss, latencyOffsetMs, and extraHits accurately', () => {
    const notes: LessonNote[] = [
      { id: 'n0', beat: 0, voice: 'kick' },
      { id: 'n1', beat: 1, voice: 'snare' },
      { id: 'n2', beat: 2, voice: 'hihat_closed' },
      { id: 'n3', beat: 3, voice: 'tom1' },
      { id: 'n4', beat: 4, voice: 'kick' },
    ];
    const engine = createPracticeEngine(makeLesson(notes), {
      latencyOffsetMs: 0,
      waitMode: false,
    });

    // Count-in: t=1000 -> playing starts at t=5000 (beat 0 = 5000ms)
    engine.start(1000);
    engine.tick(5000);

    // n0 at 5000ms: hit at 5030ms (+30ms) => perfect (100), combo 1
    const r0 = engine.registerHit(makeHit('kick', 5030));
    expect(r0?.grade).toBe('perfect');
    expect(engine.getSnapshot().stats.combo).toBe(1);
    expect(engine.getSnapshot().stats.score).toBe(100);

    // n1 at 6000ms: hit at 6080ms (+80ms) => good (75), combo 2
    engine.tick(6000);
    const r1 = engine.registerHit(makeHit('snare', 6080));
    expect(r1?.grade).toBe('good');
    expect(engine.getSnapshot().stats.combo).toBe(2);
    expect(engine.getSnapshot().stats.score).toBe(175);

    // Extra unmatched hit does not consume upcoming notes or break combo
    const extra = engine.registerHit(makeHit('crash', 6200));
    expect(extra).toBeNull();
    expect(engine.getSnapshot().stats.extraHits).toBe(1);
    expect(engine.getSnapshot().stats.combo).toBe(2);

    // n2 at 7000ms: hit at 6880ms (-120ms) => early (40), combo preserved at 2
    engine.tick(6880);
    const r2 = engine.registerHit(makeHit('hihat_closed', 6880));
    expect(r2?.grade).toBe('early');
    expect(engine.getSnapshot().stats.combo).toBe(2);
    expect(engine.getSnapshot().stats.score).toBe(215);

    // n3 at 8000ms: test latencyOffsetMs (-30ms pulls hit at 8140ms to 8110ms => late +110ms)
    engine.setMidiOptions({ latencyOffsetMs: -30 });
    engine.tick(8140);
    const r3 = engine.registerHit(makeHit('tom1', 8140));
    expect(r3?.grade).toBe('late');
    expect(r3?.deltaMs).toBe(110);
    expect(engine.getSnapshot().stats.combo).toBe(2);
    expect(engine.getSnapshot().stats.score).toBe(255);

    // n4 at 9000ms: tick past 9150ms => automatic miss, combo resets to 0
    const afterMiss = engine.tick(9160);
    expect(afterMiss.judgedNoteGrades.n4).toBe('miss');
    expect(afterMiss.stats.counts.miss).toBe(1);
    expect(afterMiss.stats.combo).toBe(0);
    expect(afterMiss.stats.maxCombo).toBe(2);

    // Accuracy: (1*1.0 + 1*0.75 + 2*0.4) / 5 = 2.55 / 5 = 51%
    expect(afterMiss.stats.accuracy).toBe(51);
  });

  it('applies combo multiplier tiering at every 10 combo up to 2.0x', () => {
    const notes: LessonNote[] = Array.from({ length: 12 }, (_, idx) => ({
      id: `n${idx}`,
      beat: idx,
      voice: 'snare' as const,
    }));
    const engine = createPracticeEngine(
      makeLesson(notes, { totalMeasures: 3 }),
      { waitMode: false },
    );

    engine.start(0);
    engine.tick(4000); // beat 0 = 4000ms

    // First 9 perfect hits: combo goes 1..9 -> multiplier 1.0 (9 * 100 = 900)
    for (let i = 0; i < 9; i += 1) {
      const t = 4000 + i * 1000;
      engine.tick(t);
      engine.registerHit(makeHit('snare', t));
    }
    expect(engine.getSnapshot().stats.combo).toBe(9);
    expect(engine.getSnapshot().stats.score).toBe(900);

    // 10th perfect hit: combo becomes 10 -> multiplier 1.25 -> +125 points (1025)
    engine.tick(13000);
    engine.registerHit(makeHit('snare', 13000));
    expect(engine.getSnapshot().stats.combo).toBe(10);
    expect(engine.getSnapshot().stats.score).toBe(1025);
  });

  it('provides 3-state Hi-Hat coaching in strict vs relaxed mode', () => {
    const notes: LessonNote[] = [
      { id: 'open-1', beat: 0, voice: 'hihat_open' },
      { id: 'closed-1', beat: 1, voice: 'hihat_closed' },
    ];

    // Strict mode: relaxedHiHatScoring = false
    const strictEngine = createPracticeEngine(makeLesson(notes, { totalMeasures: 1 }), {
      relaxedHiHatScoring: false,
    });
    strictEngine.start(0);
    strictEngine.tick(4000); // beat 0 = 4000ms

    // Hit closed when open expected -> coaching tip, returns null, note NOT consumed
    const wrong1 = strictEngine.registerHit(makeHit('hihat_closed', 4010));
    expect(wrong1).toBeNull();
    expect(strictEngine.getSnapshot().judgedNoteGrades['open-1']).toBeUndefined();
    expect(strictEngine.getSnapshot().lastEvaluation).toBeNull();
    expect(strictEngine.getSnapshot().lastCoachTip).toBe("Hi-Hat'i Aç (Open)");

    // Now hit open properly -> note consumed as perfect
    const right1 = strictEngine.registerHit(makeHit('hihat_open', 4020));
    expect(right1?.grade).toBe('perfect');
    expect(strictEngine.getSnapshot().judgedNoteGrades['open-1']).toBe('perfect');

    // Beat 1 (5000ms): hit open when closed expected -> coaching tip, returns null, not consumed
    strictEngine.tick(5000);
    const wrong2 = strictEngine.registerHit(makeHit('hihat_open', 5010));
    expect(wrong2).toBeNull();
    expect(strictEngine.getSnapshot().judgedNoteGrades['closed-1']).toBeUndefined();
    expect(strictEngine.getSnapshot().lastEvaluation).toBeNull();
    expect(strictEngine.getSnapshot().lastCoachTip).toBe('Pedala Bas (Closed)');

    // Relaxed mode: relaxedHiHatScoring = true
    const relaxedEngine = createPracticeEngine(makeLesson(notes, { totalMeasures: 1 }), {
      relaxedHiHatScoring: true,
    });
    relaxedEngine.start(0);
    relaxedEngine.tick(4000);

    const relaxedHit1 = relaxedEngine.registerHit(makeHit('hihat_closed', 4010));
    expect(relaxedHit1?.grade).toBe('perfect');
    expect(relaxedHit1?.hiHatCoaching).toBe("Hi-Hat'i Aç (Open)");
    expect(relaxedEngine.getSnapshot().judgedNoteGrades['open-1']).toBe('perfect');

    relaxedEngine.tick(5000);
    const relaxedHit2 = relaxedEngine.registerHit(makeHit('hihat_open', 5060));
    expect(relaxedHit2?.grade).toBe('good');
    expect(relaxedHit2?.hiHatCoaching).toBe('Pedala Bas (Closed)');
    expect(relaxedEngine.getSnapshot().judgedNoteGrades['closed-1']).toBe('good');
  });

  it('pauses in Wait Mode for simultaneous chord groups within 0.05 beats and resumes when satisfied', () => {
    const notes: LessonNote[] = [
      { id: 'c1-kick', beat: 1.0, voice: 'kick' },
      { id: 'c1-hh', beat: 1.02, voice: 'hihat_closed' }, // within 0.05 tolerance
      { id: 'next-snare', beat: 2.0, voice: 'snare' },
    ];
    const engine = createPracticeEngine(makeLesson(notes, { totalMeasures: 1 }), {
      waitMode: true,
    });

    engine.start(0);
    // Count-in ends at 4000ms (beat 0). Beat 1.0 is at 5000ms.
    // Tick right onto beat 1.0 (5000ms) -> pauses at groupBeat 1.0
    const waitingSnap = engine.tick(5000);
    expect(waitingSnap.phase).toBe('waiting');
    expect(waitingSnap.currentBeat).toBe(1.0);
    expect(waitingSnap.waitingNoteIds).toEqual(['c1-kick', 'c1-hh']);
    expect(waitingSnap.waitingPadIds).toEqual(['kick', 'hihat']);

    // Hit first note within 45ms of wait entry -> 'perfect' (combo becomes 1)
    const hitKick = engine.registerHit(makeHit('kick', 5030));
    expect(hitKick?.grade).toBe('perfect');
    expect(engine.getSnapshot().stats.combo).toBe(1);
    expect(engine.getSnapshot().phase).toBe('waiting');
    expect(engine.getSnapshot().waitingNoteIds).toEqual(['c1-hh']);
    expect(engine.getSnapshot().waitingPadIds).toEqual(['hihat']);

    // Even after 2 seconds pass, Wait Mode stays paused
    expect(engine.tick(7000).phase).toBe('waiting');

    // Hit second note >150ms after wait entry -> graded 'late' (40 pts, preserves combo at 1)
    const hitHh = engine.registerHit(makeHit('hihat_closed', 7200));
    expect(hitHh?.grade).toBe('late');
    expect(engine.getSnapshot().stats.combo).toBe(1);
    expect(engine.getSnapshot().stats.score).toBe(140);
    const resumed = engine.getSnapshot();
    expect(resumed.phase).toBe('playing');
    expect(resumed.waitingNoteIds).toEqual([]);
    expect(resumed.waitingPadIds).toEqual([]);

    // Next tick advances toward beat 2.0
    const nextSnap = engine.tick(7700);
    expect(nextSnap.currentBeat).toBeCloseTo(1.5, 2);
  });

  it('supports A-B measure loop and clears judged grades across iterations', () => {
    const notes: LessonNote[] = [
      { id: 'm1', beat: 0, voice: 'kick' },
      { id: 'm2', beat: 4, voice: 'snare' },
    ];
    const engine = createPracticeEngine(makeLesson(notes, { totalMeasures: 2 }), {
      waitMode: false,
    });
    engine.setLoopRange(2, 2, true); // Measure 2 = beats [4, 8)

    engine.start(0);
    // At t=4000ms count-in ends and enters measure 2 (beat 4)
    const startLoop = engine.tick(4000);
    expect(startLoop.phase).toBe('playing');
    expect(startLoop.currentBeat).toBe(4);

    // Hit m2 at beat 4 (4000ms)
    const eval1 = engine.registerHit(makeHit('snare', 4010));
    expect(eval1?.grade).toBe('perfect');
    expect(engine.getSnapshot().judgedNoteGrades.m2).toBe('perfect');

    // Advance 4000ms -> wraps back to beat 4, clearing m2 judgment for next pass
    const wrapped = engine.tick(8000);
    expect(wrapped.phase).toBe('playing');
    expect(wrapped.currentBeat).toBeCloseTo(4, 2);
    expect(wrapped.judgedNoteGrades.m2).toBeUndefined();

    // Hit m2 again on second loop pass
    const eval2 = engine.registerHit(makeHit('snare', 8015));
    expect(eval2?.grade).toBe('perfect');
    expect(engine.getSnapshot().stats.counts.perfect).toBe(2);
  });

  it('preserves beat position smoothly when tempoScale changes mid-play', () => {
    const notes: LessonNote[] = [{ id: 'n1', beat: 3, voice: 'kick' }];
    const engine = createPracticeEngine(makeLesson(notes, { totalMeasures: 1 }));

    engine.start(0);
    engine.tick(4000); // beat 0 at 60 BPM

    // Advance 1000ms at 1.0x -> beat 1.0
    expect(engine.tick(5000).currentBeat).toBeCloseTo(1.0, 5);

    // Change tempoScale to 0.5x at t=5000ms (30 BPM -> 2000ms per beat)
    engine.setTempoScale(0.5, 5000);
    expect(engine.getSnapshot().currentBeat).toBeCloseTo(1.0, 5);
    expect(engine.getSnapshot().effectiveBpm).toBe(30);

    // Advance another 1000ms at 0.5x -> beat 1.5
    expect(engine.tick(6000).currentBeat).toBeCloseTo(1.5, 5);
  });

  it('triggers onDemoTrigger once per note in Demo mode and completes cleanly', () => {
    const notes: LessonNote[] = [
      { id: 'd1', beat: 0, voice: 'kick' },
      { id: 'd2', beat: 1, voice: 'snare' },
    ];
    const demoSpy = vi.fn();
    const engine = createPracticeEngine(makeLesson(notes, { totalMeasures: 1 }), {
      onDemoTrigger: demoSpy,
    });

    engine.start(0, { demo: true });
    engine.tick(4000); // beat 0
    expect(demoSpy).toHaveBeenCalledTimes(1);
    expect(demoSpy).toHaveBeenLastCalledWith(notes[0]);

    engine.tick(4500); // beat 0.5 -> should not retrigger d1
    expect(demoSpy).toHaveBeenCalledTimes(1);

    engine.tick(5000); // beat 1.0 -> triggers d2
    expect(demoSpy).toHaveBeenCalledTimes(2);
    expect(demoSpy).toHaveBeenLastCalledWith(notes[1]);

    // Finish song at beat 4 (8000ms) -> demo reports 0 accuracy, not 100
    const endSnap = engine.tick(8000);
    expect(endSnap.phase).toBe('completed');
    expect(endSnap.isDemo).toBe(true);
    expect(endSnap.stats.counts.miss).toBe(0);
    expect(endSnap.stats.accuracy).toBe(0);
  });

  it('reports 0 accuracy on completion when 0 notes were judged and aligns count-in hits to A-B loop start', () => {
    // Empty lesson completes with 0% accuracy (not 100%)
    const emptyEngine = createPracticeEngine(makeLesson([], { totalMeasures: 1 }));
    emptyEngine.start(0);
    const doneEmpty = emptyEngine.tick(8000);
    expect(doneEmpty.phase).toBe('completed');
    expect(doneEmpty.stats.accuracy).toBe(0);

    // Count-in early hit aligned to A-B loop starting at measure 2 (beat 4)
    const notes: LessonNote[] = [{ id: 'm2-kick', beat: 4, voice: 'kick' }];
    const loopEngine = createPracticeEngine(makeLesson(notes, { totalMeasures: 2 }), {
      waitMode: false,
    });
    loopEngine.setLoopRange(2, 2, true);
    loopEngine.start(0);
    loopEngine.tick(3970); // 30ms before count-in ends at 4000ms

    const earlyCountInHit = loopEngine.registerHit(makeHit('kick', 3970));
    expect(earlyCountInHit?.grade).toBe('perfect');
    expect(earlyCountInHit?.deltaMs).toBe(-30);
  });
});
