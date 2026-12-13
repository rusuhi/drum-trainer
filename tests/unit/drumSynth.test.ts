import { describe, expect, it, vi } from 'vitest';
import { createDrumSynth } from '../../src/audio/drumSynth';

function createMockAudioContext() {
  const gainNodes: Array<{
    gain: {
      value: number;
      setValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
      cancelScheduledValues: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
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
  }> = [];

  const bufferSources: Array<{
    buffer: AudioBuffer | null;
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }> = [];

  const mockCtx = {
    currentTime: 1.0,
    sampleRate: 44100,
    state: 'running' as AudioContextState,
    destination: {} as AudioDestinationNode,
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    createGain: vi.fn(() => {
      const node = {
        gain: {
          value: 0.5,
          setValueAtTime: vi.fn((val: number) => {
            node.gain.value = val;
          }),
          exponentialRampToValueAtTime: vi.fn(),
          cancelScheduledValues: vi.fn(),
        },
        connect: vi.fn(),
      };
      gainNodes.push(node);
      return node;
    }),
    createOscillator: vi.fn(() => {
      const osc = {
        type: 'sine' as OscillatorType,
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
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
    createBuffer: vi.fn((channels: number, length: number) => ({
      numberOfChannels: channels,
      length,
      getChannelData: () => new Float32Array(length),
    })),
    createBufferSource: vi.fn(() => {
      const src = {
        buffer: null as AudioBuffer | null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      bufferSources.push(src);
      return src;
    }),
  };

  return {
    ctx: mockCtx as unknown as AudioContext,
    mockCtx,
    gainNodes,
    oscillators,
    bufferSources,
  };
}

describe('drumSynth', () => {
  it('synthesizes kick, snare, and metronome clicks using Web Audio nodes', () => {
    const harness = createMockAudioContext();
    const synth = createDrumSynth(() => harness.ctx);

    synth.playVoice('kick', 110, 1.0);
    synth.playVoice('snare', 100, 1.1);
    synth.playMetronomeClick(true, 1.2);
    synth.playMetronomeClick(false, 1.7);

    expect(harness.oscillators.length).toBeGreaterThanOrEqual(5);
    expect(harness.bufferSources.length).toBeGreaterThanOrEqual(2);
    // Accented metronome uses 1050Hz, non-accented uses 780Hz
    const freqCalls = harness.oscillators.flatMap((o) =>
      o.frequency.setValueAtTime.mock.calls.map((c) => c[0]),
    );
    expect(freqCalls).toContain(1050);
    expect(freqCalls).toContain(780);
  });

  it('registers active hihat_open nodes and chokes them in 15ms on hihat_closed and hihat_pedal', () => {
    const harness = createMockAudioContext();
    const synth = createDrumSynth(() => harness.ctx);

    synth.playVoice('hihat_open', 115, 1.0);
    expect(synth.getActiveOpenHiHatCount()).toBe(1);

    // Triggering hihat_closed must choke active hihat_open nodes to 0.0001 in 15ms
    synth.playVoice('hihat_closed', 100, 1.15);
    expect(synth.getActiveOpenHiHatCount()).toBe(0);

    const has15msChokeRamp = harness.gainNodes.some((g) =>
      g.gain.exponentialRampToValueAtTime.mock.calls.some(
        ([val, when]) => val === 0.0001 && Math.abs(when - 1.165) < 1e-6,
      ),
    );
    expect(has15msChokeRamp).toBe(true);

    // Open again, then choke with hihat_pedal
    synth.playVoice('hihat_open', 110, 1.3);
    expect(synth.getActiveOpenHiHatCount()).toBe(1);
    synth.playVoice('hihat_pedal', 95, 1.4);
    expect(synth.getActiveOpenHiHatCount()).toBe(0);

    const hasPedalChokeRamp = harness.gainNodes.some((g) =>
      g.gain.exponentialRampToValueAtTime.mock.calls.some(
        ([val, when]) => val === 0.0001 && Math.abs(when - 1.415) < 1e-6,
      ),
    );
    expect(hasPedalChokeRamp).toBe(true);
  });
});
