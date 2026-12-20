import type {
  BackingInstrumentId,
  BackingNoteEvent,
  Lesson,
} from '../types/drum';
import type {
  BackingTrackBeatParams,
  BackingTrackSynth,
} from './backingTrackSynth';

export interface RealBandSynth extends BackingTrackSynth {
  preload(instruments?: BackingInstrumentId[]): Promise<void>;
  isLoaded(instrument: BackingInstrumentId): boolean;
  playNoteEvent(event: BackingNoteEvent, bpm: number, tempoScale: number): void;
}

export interface RealBandSynthOptions {
  ownsContext?: boolean;
  baseUrl?: string;
  fallbackSynth?: BackingTrackSynth;
}

interface ActiveVoiceNode {
  stoppable: { stop: (when?: number) => void };
  gain: GainNode;
  expiresAt: number;
}

interface OptionalDisconnectable {
  disconnect?: () => void;
}

interface ChordProgressionStep {
  bassMidi: number;
  chordMidi: readonly number[];
}

const DEFAULT_VOLUME = 0.75;
const DEFAULT_BASE_URL = './soundfonts';
const ALL_INSTRUMENTS: readonly BackingInstrumentId[] = [
  'bass',
  'guitar_rock',
  'guitar_clean',
  'epiano',
];

const INSTRUMENT_MIX_LEVEL: Record<BackingInstrumentId, number> = {
  bass: 0.95,
  guitar_rock: 0.68,
  guitar_clean: 0.72,
  epiano: 0.75,
};

const STYLE_PRIMARY_INSTRUMENTS: Record<
  Lesson['category'],
  { bass: BackingInstrumentId; chord: BackingInstrumentId }
> = {
  Rock: { bass: 'bass', chord: 'guitar_rock' },
  Pop: { bass: 'bass', chord: 'guitar_clean' },
  Funk: { bass: 'bass', chord: 'guitar_clean' },
  Temel: { bass: 'bass', chord: 'epiano' },
  Teknik: { bass: 'bass', chord: 'epiano' },
  'İçe Aktarılan': { bass: 'bass', chord: 'epiano' },
};

const STYLE_PROGRESSIONS: Record<Lesson['category'], readonly ChordProgressionStep[]> = {
  Temel: [
    { bassMidi: 36, chordMidi: [60, 64, 67] },
    { bassMidi: 43, chordMidi: [59, 62, 67] },
    { bassMidi: 45, chordMidi: [57, 60, 64] },
    { bassMidi: 41, chordMidi: [57, 60, 65] },
  ],
  Rock: [
    { bassMidi: 40, chordMidi: [52, 59, 64] },
    { bassMidi: 36, chordMidi: [48, 55, 60] },
    { bassMidi: 43, chordMidi: [55, 62, 67] },
    { bassMidi: 38, chordMidi: [50, 57, 62] },
  ],
  Pop: [
    { bassMidi: 43, chordMidi: [59, 62, 67] },
    { bassMidi: 38, chordMidi: [57, 62, 66] },
    { bassMidi: 40, chordMidi: [59, 64, 67] },
    { bassMidi: 36, chordMidi: [60, 64, 67] },
  ],
  Funk: [
    { bassMidi: 38, chordMidi: [60, 65, 69] },
    { bassMidi: 43, chordMidi: [59, 65, 67] },
    { bassMidi: 38, chordMidi: [60, 65, 69] },
    { bassMidi: 43, chordMidi: [59, 65, 69] },
  ],
  Teknik: [
    { bassMidi: 45, chordMidi: [60, 64, 69] },
    { bassMidi: 41, chordMidi: [60, 65, 69] },
    { bassMidi: 43, chordMidi: [59, 62, 67] },
    { bassMidi: 40, chordMidi: [59, 64, 67] },
  ],
  'İçe Aktarılan': [
    { bassMidi: 41, chordMidi: [60, 64, 69] },
    { bassMidi: 43, chordMidi: [59, 64, 67] },
    { bassMidi: 45, chordMidi: [60, 64, 67] },
    { bassMidi: 40, chordMidi: [59, 62, 67] },
  ],
};

function defaultAudioContextFactory(): AudioContext {
  const Ctx =
    globalThis.AudioContext ??
    (globalThis as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) {
    throw new Error('Bu ortamda Web Audio API (AudioContext) desteklenmiyor.');
  }
  return new Ctx();
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function safeDisconnect(node: unknown): void {
  const candidate = node as OptionalDisconnectable | null | undefined;
  if (candidate && typeof candidate.disconnect === 'function') {
    try {
      candidate.disconnect();
    } catch (err) {
      console.warn('RealBandSynth node disconnect error:', err);
    }
  }
}

function decodeBase64DataUri(dataUri: string): ArrayBuffer | null {
  const commaIdx = dataUri.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
  if (!base64 || typeof globalThis.atob !== 'function') {
    return null;
  }
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function findNearestBuffer(
  buffers: Map<number, AudioBuffer>,
  targetMidi: number,
): { nearestMidi: number; buffer: AudioBuffer } | null {
  let bestMidi = -1;
  let bestDist = Infinity;
  let bestBuffer: AudioBuffer | null = null;
  for (const [midi, buffer] of buffers.entries()) {
    const dist = Math.abs(midi - targetMidi);
    if (dist < bestDist) {
      bestDist = dist;
      bestMidi = midi;
      bestBuffer = buffer;
    }
  }
  if (!bestBuffer) return null;
  return { nearestMidi: bestMidi, buffer: bestBuffer };
}

export function createRealBandSynth(
  audioCtxFactory: () => AudioContext = defaultAudioContextFactory,
  options?: RealBandSynthOptions,
): RealBandSynth {
  const ownsContext = options?.ownsContext ?? true;
  const baseUrl = (options?.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const fallbackSynth = options?.fallbackSynth;

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let masterVolume = DEFAULT_VOLUME;
  let enabled = true;

  const instrumentBuffers = new Map<BackingInstrumentId, Map<number, AudioBuffer>>();
  const inflightPreloads = new Map<BackingInstrumentId, Promise<void>>();
  const autoPreloadAttempted = new Set<BackingInstrumentId>();
  const activeNodes = new Set<ActiveVoiceNode>();

  const ensureContext = (): { audioCtx: AudioContext; out: GainNode } => {
    if (!ctx) {
      ctx = audioCtxFactory();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(masterVolume, ctx.currentTime);
      masterGain.connect(ctx.destination);
    }
    return { audioCtx: ctx, out: masterGain! };
  };

  const resumeContextIfNeeded = (audioCtx: AudioContext): void => {
    if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      Promise.resolve(audioCtx.resume()).catch((err) => {
        console.warn('RealBandSynth AudioContext resume deferred:', err);
      });
    }
  };

  const pruneExpiredNodes = (now: number): void => {
    for (const node of activeNodes) {
      if (node.expiresAt <= now) {
        activeNodes.delete(node);
      }
    }
  };

  const isLoaded = (instrument: BackingInstrumentId): boolean => {
    const map = instrumentBuffers.get(instrument);
    return Boolean(map && map.size > 0);
  };

  const loadSingleInstrument = async (
    instrument: BackingInstrumentId,
  ): Promise<void> => {
    if (isLoaded(instrument)) return;

    const existing = inflightPreloads.get(instrument);
    if (existing) {
      return existing;
    }

    const job = (async () => {
      if (typeof globalThis.fetch !== 'function') {
        console.warn(`RealBandSynth: fetch unavailable, skipping preload for ${instrument}`);
        return;
      }

      let audioCtx: AudioContext;
      try {
        audioCtx = ensureContext().audioCtx;
      } catch (err) {
        console.warn(`RealBandSynth: AudioContext unavailable for ${instrument}:`, err);
        return;
      }

      if (typeof audioCtx.decodeAudioData !== 'function') {
        console.warn(`RealBandSynth: decodeAudioData unavailable, skipping preload for ${instrument}`);
        return;
      }

      try {
        const response = await globalThis.fetch(`${baseUrl}/${instrument}.json`);
        if (!response.ok) {
          console.warn(`RealBandSynth: HTTP ${response.status} loading ${instrument}.json`);
          return;
        }
        const rawJson = (await response.json()) as Record<string, unknown>;
        if (!rawJson || typeof rawJson !== 'object') {
          return;
        }

        const decodedMap = new Map<number, AudioBuffer>();
        const entries = Object.entries(rawJson);
        await Promise.all(
          entries.map(async ([midiKey, dataUri]) => {
            const midi = Number(midiKey);
            if (!Number.isFinite(midi) || typeof dataUri !== 'string') return;
            const arrayBuf = decodeBase64DataUri(dataUri);
            if (!arrayBuf) return;
            try {
              const audioBuffer = await audioCtx.decodeAudioData(arrayBuf);
              if (audioBuffer) {
                decodedMap.set(midi, audioBuffer);
              }
            } catch (decodeErr) {
              console.warn(`RealBandSynth: decode error for ${instrument} MIDI ${midi}:`, decodeErr);
            }
          }),
        );

        if (decodedMap.size > 0) {
          instrumentBuffers.set(instrument, decodedMap);
        }
      } catch (err) {
        console.warn(`RealBandSynth: preload failed for ${instrument}:`, err);
      }
    })().finally(() => {
      inflightPreloads.delete(instrument);
    });

    inflightPreloads.set(instrument, job);
    return job;
  };

  const preload = async (
    instruments: BackingInstrumentId[] = [...ALL_INSTRUMENTS],
  ): Promise<void> => {
    const unique = Array.from(new Set(instruments));
    await Promise.all(unique.map((inst) => loadSingleInstrument(inst)));
  };

  const triggerWarmOscillator = (
    audioCtx: AudioContext,
    out: GainNode,
    event: BackingNoteEvent,
    startTime: number,
    safeDur: number,
    peakGain: number,
  ): void => {
    const osc = audioCtx.createOscillator();
    osc.type =
      event.instrument === 'guitar_rock'
        ? 'sawtooth'
        : event.instrument === 'bass'
          ? 'triangle'
          : event.instrument === 'epiano'
            ? 'sine'
            : 'triangle';
    osc.frequency.setValueAtTime(Math.max(25, midiToFreq(event.midi)), startTime);

    const attackSec = Math.min(0.012, safeDur * 0.35);
    const envGain = audioCtx.createGain();
    envGain.gain.setValueAtTime(0.0005, startTime);
    envGain.gain.exponentialRampToValueAtTime(peakGain, startTime + attackSec);
    envGain.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur);

    if (typeof audioCtx.createBiquadFilter === 'function') {
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      const cutoff =
        event.instrument === 'bass'
          ? 1100
          : event.instrument === 'guitar_rock'
            ? 2400
            : 2000;
      filter.frequency.setValueAtTime(cutoff, startTime);
      filter.Q.setValueAtTime(0.7, startTime);
      osc.connect(filter);
      filter.connect(envGain);
    } else {
      osc.connect(envGain);
    }

    envGain.connect(out);
    osc.start(startTime);
    osc.stop(startTime + safeDur + 0.02);

    activeNodes.add({
      stoppable: osc,
      gain: envGain,
      expiresAt: startTime + safeDur + 0.025,
    });
  };

  const scheduleNoteAt = (
    event: BackingNoteEvent,
    bpm: number,
    tempoScale: number,
    delaySec = 0,
  ): void => {
    if (!enabled) return;

    const { audioCtx, out } = ensureContext();
    resumeContextIfNeeded(audioCtx);

    const now = audioCtx.currentTime;
    pruneExpiredNodes(now);

    const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 90;
    const safeScale = Number.isFinite(tempoScale) && tempoScale > 0 ? tempoScale : 1;
    const effectiveBpm = clamp(safeBpm * safeScale, 30, 300);
    const beatDur = 60 / effectiveBpm;
    const durBeats =
      Number.isFinite(event.durationBeats) && event.durationBeats > 0
        ? event.durationBeats
        : 0.5;
    const safeDur = Math.max(0.05, durBeats * beatDur);
    const startTime = now + Math.max(0, delaySec);

    const velocityScale = clamp((event.velocity ?? 96) / 127, 0.1, 1.0);
    const mixLevel = INSTRUMENT_MIX_LEVEL[event.instrument] ?? 0.72;
    const peakGain = Math.max(0.001, mixLevel * velocityScale);

    const buffers = instrumentBuffers.get(event.instrument);
    if (
      buffers &&
      buffers.size > 0 &&
      typeof audioCtx.createBufferSource === 'function'
    ) {
      const match = findNearestBuffer(buffers, event.midi);
      if (match) {
        const source = audioCtx.createBufferSource();
        source.buffer = match.buffer;
        const playbackRate = Math.pow(2, (event.midi - match.nearestMidi) / 12);
        if (source.playbackRate && typeof source.playbackRate.setValueAtTime === 'function') {
          source.playbackRate.setValueAtTime(playbackRate, startTime);
        }

        const attackSec = Math.min(0.006, safeDur * 0.25);
        const releaseSec = Math.min(0.035, safeDur * 0.35);
        const sustainEnd = Math.max(
          startTime + attackSec,
          startTime + safeDur - releaseSec,
        );

        const envGain = audioCtx.createGain();
        envGain.gain.setValueAtTime(0.0005, startTime);
        envGain.gain.exponentialRampToValueAtTime(peakGain, startTime + attackSec);
        if (sustainEnd > startTime + attackSec) {
          envGain.gain.setValueAtTime(peakGain, sustainEnd);
        }
        envGain.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur);

        source.connect(envGain);
        envGain.connect(out);
        source.start(startTime);
        source.stop(startTime + safeDur + 0.03);

        activeNodes.add({
          stoppable: source,
          gain: envGain,
          expiresAt: startTime + safeDur + 0.035,
        });
        return;
      }
    }

    if (!autoPreloadAttempted.has(event.instrument)) {
      autoPreloadAttempted.add(event.instrument);
      void preload([event.instrument]);
    }

    triggerWarmOscillator(
      audioCtx,
      out,
      event,
      startTime,
      safeDur,
      Math.min(0.55, peakGain * 0.65),
    );
  };

  const stopAll = (): void => {
    fallbackSynth?.stopAll();
    if (!ctx) {
      activeNodes.clear();
      return;
    }
    const now = ctx.currentTime;
    pruneExpiredNodes(now);
    for (const node of activeNodes) {
      node.gain.gain.cancelScheduledValues(now);
      const currentValue = Math.max(node.gain.gain.value || 0.0005, 0.0005);
      node.gain.gain.setValueAtTime(currentValue, now);
      node.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);
      try {
        node.stoppable.stop(now + 0.02);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'InvalidStateError')) {
          console.warn('RealBandSynth node stop error:', err);
        }
      }
      safeDisconnect(node.stoppable);
      safeDisconnect(node.gain);
    }
    activeNodes.clear();
  };

  return {
    preload,
    isLoaded,

    playNoteEvent(event, bpm, tempoScale) {
      scheduleNoteAt(event, bpm, tempoScale, 0);
    },

    async resume() {
      if (fallbackSynth) {
        await fallbackSynth.resume();
        return;
      }
      const { audioCtx } = ensureContext();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        await audioCtx.resume();
      }
    },

    setVolume(volume) {
      const safeVolume = Number.isFinite(volume) ? volume : DEFAULT_VOLUME;
      masterVolume = clamp(safeVolume, 0, 1);
      if (ctx && masterGain) {
        masterGain.gain.setValueAtTime(masterVolume, ctx.currentTime);
      }
      fallbackSynth?.setVolume(masterVolume);
    },

    setEnabled(nextEnabled) {
      enabled = Boolean(nextEnabled);
      fallbackSynth?.setEnabled(enabled);
      if (!enabled) {
        stopAll();
      }
    },

    scheduleBeat(params: BackingTrackBeatParams) {
      if (!enabled) return;

      const primary =
        STYLE_PRIMARY_INSTRUMENTS[params.category] ?? STYLE_PRIMARY_INSTRUMENTS.Temel;
      const buffersReady = isLoaded(primary.bass) && isLoaded(primary.chord);

      if (!buffersReady) {
        if (fallbackSynth) {
          fallbackSynth.scheduleBeat(params);
          return;
        }
      }

      const safeMeasure = Math.max(0, Math.floor(params.measureIndex));
      const safeBeat = Math.max(0, Math.floor(params.beatInMeasure));
      const progression =
        STYLE_PROGRESSIONS[params.category] ?? STYLE_PROGRESSIONS.Temel;
      const step = progression[safeMeasure % progression.length];

      const safeBpm = Number.isFinite(params.bpm) && params.bpm > 0 ? params.bpm : 90;
      const safeScale =
        Number.isFinite(params.tempoScale) && params.tempoScale > 0
          ? params.tempoScale
          : 1;
      const effectiveBpm = clamp(safeBpm * safeScale, 30, 300);
      const eighthSec = 30 / effectiveBpm;

      if (safeBeat === 0) {
        scheduleNoteAt(
          {
            id: `sb-bass-${safeMeasure}-${safeBeat}`,
            beat: 0,
            durationBeats: 0.9,
            midi: step.bassMidi,
            instrument: primary.bass,
            velocity: 108,
          },
          params.bpm,
          params.tempoScale,
          0,
        );
        for (let i = 0; i < step.chordMidi.length; i += 1) {
          scheduleNoteAt(
            {
              id: `sb-ch-${safeMeasure}-${safeBeat}-${i}`,
              beat: 0,
              durationBeats: 1.5,
              midi: step.chordMidi[i],
              instrument: primary.chord,
              velocity: 92,
            },
            params.bpm,
            params.tempoScale,
            0,
          );
        }
      } else if (safeBeat === 2) {
        scheduleNoteAt(
          {
            id: `sb-bass-${safeMeasure}-${safeBeat}`,
            beat: 0,
            durationBeats: 0.85,
            midi: step.bassMidi + 7,
            instrument: primary.bass,
            velocity: 96,
          },
          params.bpm,
          params.tempoScale,
          0,
        );
        for (let i = 0; i < step.chordMidi.length; i += 1) {
          scheduleNoteAt(
            {
              id: `sb-ch-${safeMeasure}-${safeBeat}-${i}`,
              beat: 0,
              durationBeats: 1.25,
              midi: step.chordMidi[i],
              instrument: primary.chord,
              velocity: 84,
            },
            params.bpm,
            params.tempoScale,
            0,
          );
        }
      } else {
        scheduleNoteAt(
          {
            id: `sb-bass-${safeMeasure}-${safeBeat}`,
            beat: 0,
            durationBeats: 0.5,
            midi: step.bassMidi + 12,
            instrument: primary.bass,
            velocity: 78,
          },
          params.bpm,
          params.tempoScale,
          0,
        );
        for (let i = 0; i < step.chordMidi.length; i += 1) {
          scheduleNoteAt(
            {
              id: `sb-ch-${safeMeasure}-${safeBeat}-off-${i}`,
              beat: 0,
              durationBeats: 0.45,
              midi: step.chordMidi[i],
              instrument: primary.chord,
              velocity: safeBeat === 3 ? 78 : 72,
            },
            params.bpm,
            params.tempoScale,
            eighthSec,
          );
        }
      }
    },

    stopAll,

    dispose() {
      stopAll();
      fallbackSynth?.dispose();
      if (ownsContext && ctx && ctx.state !== 'closed' && typeof ctx.close === 'function') {
        Promise.resolve(ctx.close()).catch((err) => {
          console.warn('RealBandSynth AudioContext close error:', err);
        });
      }
      ctx = null;
      masterGain = null;
      instrumentBuffers.clear();
      inflightPreloads.clear();
    },
  };
}
