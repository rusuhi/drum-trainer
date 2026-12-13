import { describe, expect, it, vi } from 'vitest';
import { createBackingTrackSynth } from '../../src/audio/backingTrackSynth';
import type { Lesson } from '../../src/types/drum';

const ALL_CATEGORIES: Lesson['category'][] = [
  'Temel',
  'Rock',
  'Pop',
  'Funk',
  'Teknik',
  'İçe Aktarılan',
];

/**
 * Matches StubAudioContext / MockAudioContext constraints:
 * GainNode.gain only implements setValueAtTime, exponentialRampToValueAtTime, cancelScheduledValues.
 * OscillatorNode.frequency only implements setValueAtTime, exponentialRampToValueAtTime.
 * No detune, linearRampToValueAtTime, setTargetAtTime, or disconnect methods by default.
 */
function createStubAudioHarness(options?: {
  initialState?: AudioContextState;
  withDisconnect?: boolean;
}) {
  const gainNodes: Array<{
    gain: {
      value: number;
      setValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
      cancelScheduledValues: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect?: ReturnType<typeof vi.fn>;
  }> = [];

  const oscillators: Array<{
    type: OscillatorType;
    frequency: {
      setValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    disconnect?: ReturnType<typeof vi.fn>;
  }> = [];

  const mockCtx = {
    currentTime: 2.0,
    sampleRate: 44100,
    state: (options?.initialState ?? 'running') as AudioContextState,
    destination: {} as AudioDestinationNode,
    resume: vi.fn(async () => {
      mockCtx.state = 'running';
    }),
    close: vi.fn(async () => {
      mockCtx.state = 'closed';
    }),
    createGain: vi.fn(() => {
      const node: (typeof gainNodes)[number] = {
        gain: {
          value: 0.5,
          setValueAtTime: vi.fn((val: number) => {
            node.gain.value = val;
          }),
          exponentialRampToValueAtTime: vi.fn(),
          cancelScheduledValues: vi.fn(),
        },
        connect: vi.fn(),
        ...(options?.withDisconnect ? { disconnect: vi.fn() } : {}),
      };
      gainNodes.push(node);
      return node;
    }),
    createOscillator: vi.fn(() => {
      const osc: (typeof oscillators)[number] = {
        type: 'sine' as OscillatorType,
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        ...(options?.withDisconnect ? { disconnect: vi.fn() } : {}),
      };
      oscillators.push(osc);
      return osc;
    }),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass' as BiquadFilterType,
      frequency: { setValueAtTime: vi.fn() },
      Q: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
    })),
  };

  return {
    ctx: mockCtx as unknown as AudioContext,
    mockCtx,
    gainNodes,
    oscillators,
  };
}

describe('backingTrackSynth', () => {
  it('initializes with default volume 0.72 and resumes suspended AudioContext', async () => {
    const harness = createStubAudioHarness({ initialState: 'suspended' });
    const synth = createBackingTrackSynth(() => harness.ctx);

    await synth.resume();

    expect(harness.mockCtx.resume).toHaveBeenCalledTimes(1);
    expect(harness.gainNodes).toHaveLength(1);
    expect(harness.gainNodes[0].gain.setValueAtTime).toHaveBeenCalledWith(0.72, 2.0);
  });

  it('clamps and updates master volume via setVolume', async () => {
    const harness = createStubAudioHarness();
    const synth = createBackingTrackSynth(() => harness.ctx);

    synth.setVolume(1.5);
    await synth.resume();
    expect(harness.gainNodes[0].gain.setValueAtTime).toHaveBeenCalledWith(1, 2.0);

    synth.setVolume(-0.3);
    expect(harness.gainNodes[0].gain.setValueAtTime).toHaveBeenLastCalledWith(0, 2.0);

    synth.setVolume(0.42);
    expect(harness.gainNodes[0].gain.setValueAtTime).toHaveBeenLastCalledWith(0.42, 2.0);
  });

  it('schedules bass and chord nodes across all 6 categories and cycles progressions by measure', () => {
    for (const category of ALL_CATEGORIES) {
      const harness = createStubAudioHarness();
      const synth = createBackingTrackSynth(() => harness.ctx);

      for (let measureIndex = 0; measureIndex < 5; measureIndex += 1) {
        for (let beatInMeasure = 0; beatInMeasure < 4; beatInMeasure += 1) {
          synth.scheduleBeat({
            category,
            measureIndex,
            beatInMeasure,
            bpm: 100,
            tempoScale: 1,
          });
        }
      }

      // Every category must schedule multiple bass + chord oscillators across 5 measures
      expect(harness.oscillators.length).toBeGreaterThanOrEqual(16);
      for (const osc of harness.oscillators) {
        expect(osc.frequency.setValueAtTime).toHaveBeenCalledTimes(1);
        expect(osc.start).toHaveBeenCalledTimes(1);
        expect(osc.stop).toHaveBeenCalledTimes(1);
      }

      // Measure 0 and measure 4 wrap around a 4-bar progression (identical chord frequencies)
      const measure0Freqs = (() => {
        const h = createStubAudioHarness();
        const s = createBackingTrackSynth(() => h.ctx);
        s.scheduleBeat({ category, measureIndex: 0, beatInMeasure: 0, bpm: 100, tempoScale: 1 });
        return h.oscillators.map((o) => o.frequency.setValueAtTime.mock.calls[0][0]);
      })();

      const measure4Freqs = (() => {
        const h = createStubAudioHarness();
        const s = createBackingTrackSynth(() => h.ctx);
        s.scheduleBeat({ category, measureIndex: 4, beatInMeasure: 0, bpm: 100, tempoScale: 1 });
        return h.oscillators.map((o) => o.frequency.setValueAtTime.mock.calls[0][0]);
      })();

      const measure1Freqs = (() => {
        const h = createStubAudioHarness();
        const s = createBackingTrackSynth(() => h.ctx);
        s.scheduleBeat({ category, measureIndex: 1, beatInMeasure: 0, bpm: 100, tempoScale: 1 });
        return h.oscillators.map((o) => o.frequency.setValueAtTime.mock.calls[0][0]);
      })();

      expect(measure4Freqs).toEqual(measure0Freqs);
      expect(measure1Freqs).not.toEqual(measure0Freqs);
    }
  });

  it('scales scheduled note durations using bpm * tempoScale', () => {
    const slowHarness = createStubAudioHarness();
    const slowSynth = createBackingTrackSynth(() => slowHarness.ctx);
    slowSynth.scheduleBeat({
      category: 'Temel',
      measureIndex: 0,
      beatInMeasure: 0,
      bpm: 120,
      tempoScale: 0.5, // effective 60 BPM => 1.0s per beat
    });

    const fastHarness = createStubAudioHarness();
    const fastSynth = createBackingTrackSynth(() => fastHarness.ctx);
    fastSynth.scheduleBeat({
      category: 'Temel',
      measureIndex: 0,
      beatInMeasure: 0,
      bpm: 120,
      tempoScale: 1.0, // effective 120 BPM => 0.5s per beat
    });

    const slowStopTime = slowHarness.oscillators[0].stop.mock.calls[0][0] as number;
    const fastStopTime = fastHarness.oscillators[0].stop.mock.calls[0][0] as number;
    expect(slowStopTime).toBeGreaterThan(fastStopTime);
  });

  it('ignores scheduleBeat and silences active notes when setEnabled(false) is called', () => {
    const harness = createStubAudioHarness();
    const synth = createBackingTrackSynth(() => harness.ctx);

    synth.setEnabled(false);
    synth.scheduleBeat({
      category: 'Rock',
      measureIndex: 0,
      beatInMeasure: 0,
      bpm: 100,
      tempoScale: 1,
    });
    expect(harness.oscillators).toHaveLength(0);

    synth.setEnabled(true);
    synth.scheduleBeat({
      category: 'Rock',
      measureIndex: 0,
      beatInMeasure: 0,
      bpm: 100,
      tempoScale: 1,
    });
    const activeOscCount = harness.oscillators.length;
    expect(activeOscCount).toBeGreaterThan(0);

    // Disabling while playing must stop active notes immediately
    harness.mockCtx.currentTime = 2.1;
    synth.setEnabled(false);

    for (const osc of harness.oscillators) {
      expect(osc.stop).toHaveBeenCalledWith(2.12);
    }
    // Voice gains (excluding masterGain at index 0) should have cancelScheduledValues called
    for (const g of harness.gainNodes.slice(1)) {
      expect(g.gain.cancelScheduledValues).toHaveBeenCalledWith(2.1);
    }
  });

  it('stopAll cancels active nodes cleanly with or without disconnect, and dispose closes context safely', async () => {
    const harness = createStubAudioHarness({ withDisconnect: true });
    const synth = createBackingTrackSynth(() => harness.ctx);

    synth.scheduleBeat({
      category: 'Funk',
      measureIndex: 0,
      beatInMeasure: 0,
      bpm: 95,
      tempoScale: 1,
    });
    expect(harness.oscillators.length).toBeGreaterThan(0);

    harness.mockCtx.currentTime = 2.05;
    synth.stopAll();

    for (const osc of harness.oscillators) {
      expect(osc.stop).toHaveBeenCalledWith(2.07);
      expect(osc.disconnect).toHaveBeenCalledTimes(1);
    }
    for (const g of harness.gainNodes.slice(1)) {
      expect(g.gain.cancelScheduledValues).toHaveBeenCalledWith(2.05);
      expect(g.disconnect).toHaveBeenCalledTimes(1);
    }

    // Calling stopAll again is a safe no-op
    synth.stopAll();

    // Dispose closes the AudioContext once; second dispose is safe no-op
    synth.dispose();
    expect(harness.mockCtx.close).toHaveBeenCalledTimes(1);
    synth.dispose();
    expect(harness.mockCtx.close).toHaveBeenCalledTimes(1);
  });

  it('dispose before context creation does not throw or instantiate AudioContext', () => {
    const factory = vi.fn(() => createStubAudioHarness().ctx);
    const synth = createBackingTrackSynth(factory);

    expect(() => synth.stopAll()).not.toThrow();
    expect(() => synth.dispose()).not.toThrow();
    expect(factory).not.toHaveBeenCalled();
  });

  it('stopAll prunes expired nodes and logs unexpected stop/disconnect errors while tolerating InvalidStateError', () => {
    const harness = createStubAudioHarness({ withDisconnect: true });
    const synth = createBackingTrackSynth(() => harness.ctx);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    synth.scheduleBeat({
      category: 'Temel',
      measureIndex: 0,
      beatInMeasure: 0,
      bpm: 120,
      tempoScale: 1,
    });

    // Advance currentTime far past scheduled node expiration -> stopAll must prune them cleanly
    harness.mockCtx.currentTime = 10.0;
    synth.stopAll();
    for (const g of harness.gainNodes.slice(1)) {
      expect(g.gain.cancelScheduledValues).not.toHaveBeenCalled();
    }

    // Schedule active notes and simulate InvalidStateError (silent) vs unexpected error (warn)
    const prevCount = harness.oscillators.length;
    synth.scheduleBeat({
      category: 'Temel',
      measureIndex: 1,
      beatInMeasure: 0,
      bpm: 120,
      tempoScale: 1,
    });
    const newOscs = harness.oscillators.slice(prevCount);
    newOscs[0].stop.mockImplementation(() => {
      throw new DOMException('already stopped', 'InvalidStateError');
    });
    newOscs[1].stop.mockImplementation(() => {
      throw new Error('unexpected stop failure');
    });
    newOscs[0].disconnect!.mockImplementation(() => {
      throw new Error('unexpected disconnect failure');
    });

    synth.stopAll();
    expect(warnSpy).toHaveBeenCalledTimes(2);
    warnSpy.mockRestore();
  });

  it('does not close shared AudioContext on dispose when ownsContext is false and schedules offbeat comping stabs', () => {
    const harness = createStubAudioHarness({ withDisconnect: true });
    const synth = createBackingTrackSynth(() => harness.ctx, { ownsContext: false });

    // At 120 BPM (tempoScale 1), beatDur = 0.5s, offbeat stab = now + 0.25s = 2.25s
    for (const category of ALL_CATEGORIES) {
      const catHarness = createStubAudioHarness();
      const catSynth = createBackingTrackSynth(() => catHarness.ctx, { ownsContext: false });
      catSynth.scheduleBeat({
        category,
        measureIndex: 0,
        beatInMeasure: 0,
        bpm: 120,
        tempoScale: 1,
      });

      const startTimes = catHarness.oscillators.map((o) => o.start.mock.calls[0][0] as number);
      expect(startTimes).toContain(2.0);
      expect(startTimes.some((t) => Math.abs(t - 2.25) < 0.001)).toBe(true);

      const filterFreqs = catHarness.mockCtx.createBiquadFilter.mock.results.map(
        (res) =>
          (res.value as { frequency: { setValueAtTime: ReturnType<typeof vi.fn> } }).frequency
            .setValueAtTime.mock.calls[0][0] as number,
      );
      expect(Math.min(...filterFreqs)).toBeGreaterThanOrEqual(1100);
      expect(Math.max(...filterFreqs)).toBeLessThanOrEqual(2600);

      catSynth.dispose();
      expect(catHarness.mockCtx.close).not.toHaveBeenCalled();
    }

    synth.scheduleBeat({
      category: 'Rock',
      measureIndex: 0,
      beatInMeasure: 0,
      bpm: 100,
      tempoScale: 1,
    });
    harness.mockCtx.currentTime = 2.05;
    synth.dispose();

    expect(harness.mockCtx.close).not.toHaveBeenCalled();
    for (const osc of harness.oscillators) {
      expect(osc.stop).toHaveBeenCalledWith(2.07);
    }
  });
});
