import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRealBandSynth } from '../../src/audio/realBandSynth';
import type { BackingTrackSynth } from '../../src/audio/backingTrackSynth';

function createRealBandAudioHarness(options?: {
  initialState?: AudioContextState;
  withDecodeAudioData?: boolean;
}) {
  const gainNodes: Array<{
    gain: {
      value: number;
      setValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
      cancelScheduledValues: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  const bufferSources: Array<{
    buffer: AudioBuffer | null;
    playbackRate: { setValueAtTime: ReturnType<typeof vi.fn> };
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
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
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  const mockCtx = {
    currentTime: 1.5,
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
          value: 0.75,
          setValueAtTime: vi.fn((val: number) => {
            node.gain.value = val;
          }),
          exponentialRampToValueAtTime: vi.fn(),
          cancelScheduledValues: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      gainNodes.push(node);
      return node;
    }),
    createBufferSource: vi.fn(() => {
      const src: (typeof bufferSources)[number] = {
        buffer: null,
        playbackRate: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        disconnect: vi.fn(),
      };
      bufferSources.push(src);
      return src;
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
        disconnect: vi.fn(),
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
    ...(options?.withDecodeAudioData !== false
      ? {
          decodeAudioData: vi.fn(async (_buf: ArrayBuffer) => ({
            duration: 1.0,
            length: 44100,
            numberOfChannels: 1,
            sampleRate: 44100,
          }) as unknown as AudioBuffer),
        }
      : {}),
  };

  return {
    ctx: mockCtx as unknown as AudioContext,
    mockCtx,
    gainNodes,
    bufferSources,
    oscillators,
  };
}

describe('realBandSynth', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent preload calls, selects nearest MIDI buffer, and sets exact playbackRate', async () => {
    const harness = createRealBandAudioHarness();
    const fakeDataUri = `data:audio/mp3;base64,${btoa('fake-mp3-bytes')}`;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        '28': fakeDataUri,
        '31': fakeDataUri,
        '40': fakeDataUri,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const synth = createRealBandSynth(() => harness.ctx, { baseUrl: './soundfonts' });

    // Concurrent preload calls for the same instrument share a single fetch
    await Promise.all([synth.preload(['bass']), synth.preload(['bass'])]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('./soundfonts/bass.json');
    expect(synth.isLoaded('bass')).toBe(true);
    expect(synth.isLoaded('guitar_rock')).toBe(false);

    // Calling preload again once loaded does not re-fetch
    await synth.preload(['bass']);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Play MIDI 33 -> nearest key is 31 (+2 semitones => 2^(2/12))
    synth.playNoteEvent(
      {
        id: 'ev-1',
        beat: 0,
        durationBeats: 1,
        midi: 33,
        instrument: 'bass',
        velocity: 110,
      },
      120,
      1,
    );

    expect(harness.bufferSources).toHaveLength(1);
    expect(harness.oscillators).toHaveLength(0);
    const expectedRate = Math.pow(2, (33 - 31) / 12);
    expect(harness.bufferSources[0].playbackRate.setValueAtTime).toHaveBeenCalledWith(
      expectedRate,
      1.5,
    );
    expect(harness.bufferSources[0].start).toHaveBeenCalledWith(1.5);
    expect(harness.bufferSources[0].stop).toHaveBeenCalledWith(2.03);
  });

  it('plays warm oscillator fallback when buffers are not loaded and delegates scheduleBeat to fallbackSynth', () => {
    const harness = createRealBandAudioHarness({ withDecodeAudioData: false });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fallbackSynth: BackingTrackSynth = {
      resume: vi.fn().mockResolvedValue(undefined),
      setVolume: vi.fn(),
      setEnabled: vi.fn(),
      scheduleBeat: vi.fn(),
      stopAll: vi.fn(),
      dispose: vi.fn(),
    };

    const synth = createRealBandSynth(() => harness.ctx, {
      ownsContext: false,
      fallbackSynth,
    });

    // playNoteEvent before buffers load must play warm oscillator instead of silence
    synth.playNoteEvent(
      {
        id: 'ev-fallback',
        beat: 0,
        durationBeats: 0.5,
        midi: 60,
        instrument: 'epiano',
        velocity: 90,
      },
      120,
      1,
    );
    expect(harness.oscillators).toHaveLength(1);
    expect(harness.oscillators[0].start).toHaveBeenCalledWith(1.5);

    // scheduleBeat delegates to fallbackSynth when primary buffers aren't loaded
    synth.scheduleBeat({
      category: 'Rock',
      measureIndex: 0,
      beatInMeasure: 0,
      bpm: 110,
      tempoScale: 1,
    });
    expect(fallbackSynth.scheduleBeat).toHaveBeenCalledTimes(1);

    // stopAll stops active fallback oscillators and delegates to fallbackSynth.stopAll
    harness.mockCtx.currentTime = 1.6;
    synth.stopAll();
    expect(harness.oscillators[0].stop).toHaveBeenCalledWith(1.62);
    expect(fallbackSynth.stopAll).toHaveBeenCalledTimes(1);

    // ownsContext: false never calls ctx.close() on dispose
    synth.dispose();
    expect(harness.mockCtx.close).not.toHaveBeenCalled();
    expect(fallbackSynth.dispose).toHaveBeenCalledTimes(1);

    warnSpy.mockRestore();
  });

  it('closes AudioContext on dispose when ownsContext is true and stopAll cancels active buffer sources', async () => {
    const harness = createRealBandAudioHarness();
    const fakeDataUri = `data:audio/mp3;base64,${btoa('fake-mp3-bytes')}`;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ '60': fakeDataUri }),
      }),
    );

    const synth = createRealBandSynth(() => harness.ctx, { ownsContext: true });
    await synth.preload(['epiano']);

    synth.playNoteEvent(
      {
        id: 'ev-stop',
        beat: 0,
        durationBeats: 2,
        midi: 60,
        instrument: 'epiano',
      },
      120,
      1,
    );

    harness.mockCtx.currentTime = 1.65;
    synth.stopAll();
    expect(harness.bufferSources[0].stop).toHaveBeenCalledWith(1.67);
    expect(harness.gainNodes[1].gain.cancelScheduledValues).toHaveBeenCalledWith(1.65);

    synth.dispose();
    expect(harness.mockCtx.close).toHaveBeenCalledTimes(1);
  });
});
