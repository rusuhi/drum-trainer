import type { Lesson } from '../types/drum';

export interface BackingTrackBeatParams {
  category: Lesson['category'];
  measureIndex: number;
  beatInMeasure: number;
  bpm: number;
  tempoScale: number;
}

export interface BackingTrackSynth {
  resume(): Promise<void>;
  setVolume(volume: number): void;
  setEnabled(enabled: boolean): void;
  scheduleBeat(params: BackingTrackBeatParams): void;
  stopAll(): void;
  dispose(): void;
}

interface ChordSpec {
  bassMidi: number;
  chordMidi: readonly number[];
}

interface StyleConfig {
  progression: readonly ChordSpec[];
  bassType: OscillatorType;
  padType: OscillatorType;
  bassFilterHz: number;
  padFilterHz: number;
  bassLevel: number;
  padLevel: number;
  groove: 'temel' | 'rock' | 'pop' | 'funk' | 'teknik' | 'imported';
}

interface ActiveVoiceNode {
  osc: OscillatorNode;
  gain: GainNode;
  expiresAt: number;
}

interface OptionalDisconnectable {
  disconnect?: () => void;
}

const DEFAULT_VOLUME = 0.72;

const STYLE_CONFIGS: Record<Lesson['category'], StyleConfig> = {
  // I - V - vi - IV in C major
  Temel: {
    progression: [
      { bassMidi: 48, chordMidi: [60, 64, 67] }, // C
      { bassMidi: 55, chordMidi: [59, 62, 67] }, // G
      { bassMidi: 57, chordMidi: [57, 60, 64] }, // Am
      { bassMidi: 53, chordMidi: [57, 60, 65] }, // F
    ],
    bassType: 'triangle',
    padType: 'triangle',
    bassFilterHz: 1250,
    padFilterHz: 2100,
    bassLevel: 0.62,
    padLevel: 0.44,
    groove: 'temel',
  },
  // vi - IV - I - V in G/Em rock
  Rock: {
    progression: [
      { bassMidi: 52, chordMidi: [59, 64, 67] }, // Em
      { bassMidi: 48, chordMidi: [60, 64, 67] }, // C
      { bassMidi: 55, chordMidi: [59, 62, 67] }, // G
      { bassMidi: 50, chordMidi: [57, 62, 66] }, // D
    ],
    bassType: 'sawtooth',
    padType: 'triangle',
    bassFilterHz: 1500,
    padFilterHz: 2500,
    bassLevel: 0.64,
    padLevel: 0.46,
    groove: 'rock',
  },
  // I - V - vi - IV in G major
  Pop: {
    progression: [
      { bassMidi: 55, chordMidi: [59, 62, 67] }, // G
      { bassMidi: 50, chordMidi: [57, 62, 66] }, // D
      { bassMidi: 52, chordMidi: [59, 64, 67] }, // Em
      { bassMidi: 48, chordMidi: [60, 64, 67] }, // C
    ],
    bassType: 'triangle',
    padType: 'triangle',
    bassFilterHz: 1350,
    padFilterHz: 2450,
    bassLevel: 0.62,
    padLevel: 0.45,
    groove: 'pop',
  },
  // Dorian funk vamp: Dm7 - G7 - Dm7 - G7
  Funk: {
    progression: [
      { bassMidi: 50, chordMidi: [60, 65, 69] }, // Dm7
      { bassMidi: 55, chordMidi: [59, 65, 67] }, // G7
      { bassMidi: 50, chordMidi: [60, 65, 69] }, // Dm7
      { bassMidi: 55, chordMidi: [59, 65, 69] }, // G13
    ],
    bassType: 'sawtooth',
    padType: 'triangle',
    bassFilterHz: 1600,
    padFilterHz: 2600,
    bassLevel: 0.64,
    padLevel: 0.46,
    groove: 'funk',
  },
  // Clean practice harmonic vamp: Am - F - G - Em
  Teknik: {
    progression: [
      { bassMidi: 57, chordMidi: [60, 64, 69] }, // Am
      { bassMidi: 53, chordMidi: [60, 65, 69] }, // F
      { bassMidi: 55, chordMidi: [59, 62, 67] }, // G
      { bassMidi: 52, chordMidi: [59, 64, 67] }, // Em
    ],
    bassType: 'triangle',
    padType: 'sine',
    bassFilterHz: 1100,
    padFilterHz: 1850,
    bassLevel: 0.58,
    padLevel: 0.42,
    groove: 'teknik',
  },
  // Contemporary smooth vamp: Fmaj7 - G6 - Am7 - Em7
  'İçe Aktarılan': {
    progression: [
      { bassMidi: 53, chordMidi: [60, 64, 69] }, // Fmaj7
      { bassMidi: 55, chordMidi: [59, 64, 67] }, // G6
      { bassMidi: 57, chordMidi: [60, 64, 67] }, // Am7
      { bassMidi: 52, chordMidi: [59, 62, 67] }, // Em7
    ],
    bassType: 'triangle',
    padType: 'triangle',
    bassFilterHz: 1300,
    padFilterHz: 2300,
    bassLevel: 0.60,
    padLevel: 0.44,
    groove: 'imported',
  },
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
      console.warn('BackingTrack node disconnect error:', err);
    }
  }
}

export function createBackingTrackSynth(
  audioCtxFactory: () => AudioContext = defaultAudioContextFactory,
  options?: { ownsContext?: boolean },
): BackingTrackSynth {
  const ownsContext = options?.ownsContext ?? true;
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let masterVolume = DEFAULT_VOLUME;
  let enabled = true;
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

  const pruneExpiredNodes = (now: number): void => {
    for (const node of activeNodes) {
      if (node.expiresAt <= now) {
        activeNodes.delete(node);
      }
    }
  };

  const triggerTone = (
    audioCtx: AudioContext,
    out: GainNode,
    startTime: number,
    durationSec: number,
    freqHz: number,
    oscType: OscillatorType,
    peakGain: number,
    filterHz: number,
    attackSec = 0.012,
  ): void => {
    const safeDuration = Math.max(0.04, durationSec);
    const safeAttack = Math.min(attackSec, safeDuration * 0.35);
    const safePeak = Math.max(0.001, peakGain);
    const endTime = startTime + safeDuration;

    const osc = audioCtx.createOscillator();
    osc.type = oscType;
    osc.frequency.setValueAtTime(Math.max(25, freqHz), startTime);

    const envGain = audioCtx.createGain();
    envGain.gain.setValueAtTime(0.0005, startTime);
    envGain.gain.exponentialRampToValueAtTime(safePeak, startTime + safeAttack);
    envGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    if (typeof audioCtx.createBiquadFilter === 'function') {
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterHz, startTime);
      filter.Q.setValueAtTime(0.7, startTime);
      osc.connect(filter);
      filter.connect(envGain);
    } else {
      osc.connect(envGain);
    }

    envGain.connect(out);
    osc.start(startTime);
    osc.stop(endTime + 0.01);

    activeNodes.add({
      osc,
      gain: envGain,
      expiresAt: endTime + 0.015,
    });
  };

  const triggerChord = (
    audioCtx: AudioContext,
    out: GainNode,
    startTime: number,
    durationSec: number,
    midiNotes: readonly number[],
    style: StyleConfig,
    intensity = 1,
    attackSec = 0.025,
  ): void => {
    const perNoteLevel = (style.padLevel * intensity) / Math.max(1, Math.sqrt(midiNotes.length));
    for (const midi of midiNotes) {
      triggerTone(
        audioCtx,
        out,
        startTime,
        durationSec,
        midiToFreq(midi),
        style.padType,
        perNoteLevel,
        style.padFilterHz,
        attackSec,
      );
    }
  };

  const triggerBass = (
    audioCtx: AudioContext,
    out: GainNode,
    startTime: number,
    durationSec: number,
    midi: number,
    style: StyleConfig,
    intensity = 1,
  ): void => {
    triggerTone(
      audioCtx,
      out,
      startTime,
      durationSec,
      midiToFreq(midi),
      style.bassType,
      style.bassLevel * intensity,
      style.bassFilterHz,
      0.008,
    );
  };

  const stopAll = (): void => {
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
        node.osc.stop(now + 0.02);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'InvalidStateError')) {
          console.warn('BackingTrack oscillator stop error:', err);
        }
      }
      safeDisconnect(node.osc);
      safeDisconnect(node.gain);
    }
    activeNodes.clear();
  };

  return {
    async resume() {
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
    },

    setEnabled(nextEnabled) {
      enabled = Boolean(nextEnabled);
      if (!enabled) {
        stopAll();
      }
    },

    scheduleBeat({ category, measureIndex, beatInMeasure, bpm, tempoScale }) {
      if (!enabled) return;

      const { audioCtx, out } = ensureContext();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        Promise.resolve(audioCtx.resume()).catch((err) => {
          console.warn('BackingTrack AudioContext resume deferred until user gesture:', err);
        });
      }

      const now = audioCtx.currentTime;
      pruneExpiredNodes(now);

      const style = STYLE_CONFIGS[category] ?? STYLE_CONFIGS.Temel;
      const safeMeasure = Math.max(0, Math.floor(measureIndex));
      const safeBeat = Math.max(0, Math.floor(beatInMeasure));
      const chord = style.progression[safeMeasure % style.progression.length];

      const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 90;
      const safeScale = Number.isFinite(tempoScale) && tempoScale > 0 ? tempoScale : 1;
      const effectiveBpm = clamp(safeBpm * safeScale, 30, 300);
      const beatDur = 60 / effectiveBpm;

      const eighth = beatDur * 0.5;
      switch (style.groove) {
        case 'temel': {
          if (safeBeat === 0) {
            triggerBass(audioCtx, out, now, beatDur * 0.85, chord.bassMidi, style, 1.0);
            triggerChord(audioCtx, out, now, beatDur * 1.4, chord.chordMidi, style, 1.0, 0.022);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.85, chord.chordMidi, style, 0.62, 0.012);
          } else if (safeBeat === 2) {
            triggerBass(audioCtx, out, now, beatDur * 0.8, chord.bassMidi + 7, style, 0.9);
            triggerChord(audioCtx, out, now, beatDur * 1.35, chord.chordMidi, style, 0.85, 0.02);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.85, chord.chordMidi, style, 0.62, 0.012);
          } else {
            triggerBass(audioCtx, out, now, beatDur * 0.55, chord.bassMidi + 12, style, 0.6);
            triggerChord(
              audioCtx,
              out,
              now + eighth,
              eighth * 0.85,
              chord.chordMidi,
              style,
              safeBeat === 3 ? 0.72 : 0.66,
              0.012,
            );
          }
          break;
        }
        case 'rock': {
          const bassNote = safeBeat === 2 ? chord.bassMidi + 7 : chord.bassMidi;
          // Driving 8th-note bass pulse + offbeat chord chugs
          triggerBass(audioCtx, out, now, eighth * 0.9, bassNote, style, safeBeat === 0 ? 1.0 : 0.88);
          triggerBass(audioCtx, out, now + eighth, eighth * 0.85, bassNote, style, 0.72);
          if (safeBeat === 0 || safeBeat === 2) {
            triggerChord(
              audioCtx,
              out,
              now,
              beatDur * 1.45,
              chord.chordMidi,
              style,
              safeBeat === 0 ? 1.0 : 0.86,
              0.016,
            );
          }
          triggerChord(
            audioCtx,
            out,
            now + eighth,
            eighth * 0.82,
            chord.chordMidi,
            style,
            safeBeat === 1 || safeBeat === 3 ? 0.76 : 0.64,
            0.01,
          );
          break;
        }
        case 'pop': {
          if (safeBeat === 0) {
            triggerBass(audioCtx, out, now, beatDur * 0.9, chord.bassMidi, style, 1.0);
            triggerChord(audioCtx, out, now, beatDur * 1.5, chord.chordMidi, style, 1.0, 0.02);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.85, chord.chordMidi, style, 0.65, 0.012);
          } else if (safeBeat === 1) {
            // Syncopated pop push on the "and" of 2
            triggerBass(audioCtx, out, now + eighth, eighth * 0.9, chord.bassMidi + 12, style, 0.78);
            triggerChord(audioCtx, out, now + eighth, beatDur * 0.7, chord.chordMidi, style, 0.74, 0.012);
          } else if (safeBeat === 2) {
            triggerBass(audioCtx, out, now, beatDur * 0.85, chord.bassMidi + 7, style, 0.9);
            triggerChord(audioCtx, out, now, beatDur * 1.4, chord.chordMidi, style, 0.85, 0.02);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.85, chord.chordMidi, style, 0.66, 0.012);
          } else {
            triggerBass(audioCtx, out, now, beatDur * 0.65, chord.bassMidi, style, 0.7);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.85, chord.chordMidi, style, 0.72, 0.012);
          }
          break;
        }
        case 'funk': {
          const sixteenth = beatDur * 0.25;
          if (safeBeat === 0) {
            triggerBass(audioCtx, out, now, beatDur * 0.42, chord.bassMidi, style, 1.0);
            triggerBass(audioCtx, out, now + sixteenth * 3, sixteenth * 1.2, chord.bassMidi + 12, style, 0.76);
            triggerChord(audioCtx, out, now, sixteenth * 2.1, chord.chordMidi, style, 0.92, 0.008);
            triggerChord(audioCtx, out, now + eighth, sixteenth * 1.5, chord.chordMidi, style, 0.72, 0.006);
          } else if (safeBeat === 1) {
            triggerBass(audioCtx, out, now + eighth, sixteenth * 1.4, chord.bassMidi + 10, style, 0.8);
            triggerChord(audioCtx, out, now + eighth, sixteenth * 1.6, chord.chordMidi, style, 0.88, 0.006);
          } else if (safeBeat === 2) {
            triggerBass(audioCtx, out, now, sixteenth * 1.8, chord.bassMidi + 7, style, 0.9);
            triggerChord(audioCtx, out, now + eighth, sixteenth * 1.6, chord.chordMidi, style, 0.76, 0.006);
          } else {
            triggerBass(audioCtx, out, now + eighth, sixteenth * 1.5, chord.bassMidi + 12, style, 0.82);
            triggerChord(audioCtx, out, now + eighth, sixteenth * 1.5, chord.chordMidi, style, 0.82, 0.006);
          }
          break;
        }
        case 'teknik': {
          if (safeBeat === 0) {
            triggerBass(audioCtx, out, now, beatDur * 0.75, chord.bassMidi, style, 1.0);
            triggerChord(audioCtx, out, now, beatDur * 1.5, chord.chordMidi, style, 0.92, 0.02);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.8, chord.chordMidi, style, 0.56, 0.012);
          } else if (safeBeat === 2) {
            triggerBass(audioCtx, out, now, beatDur * 0.7, chord.bassMidi + 7, style, 0.84);
            triggerChord(audioCtx, out, now, beatDur * 1.25, chord.chordMidi, style, 0.74, 0.02);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.8, chord.chordMidi, style, 0.56, 0.012);
          } else {
            triggerBass(audioCtx, out, now, beatDur * 0.45, chord.bassMidi + 12, style, 0.54);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.8, chord.chordMidi, style, 0.6, 0.012);
          }
          break;
        }
        case 'imported': {
          if (safeBeat === 0) {
            triggerBass(audioCtx, out, now, beatDur * 0.9, chord.bassMidi, style, 1.0);
            triggerChord(audioCtx, out, now, beatDur * 1.5, chord.chordMidi, style, 0.96, 0.022);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.85, chord.chordMidi, style, 0.64, 0.012);
          } else if (safeBeat === 2) {
            triggerBass(audioCtx, out, now, beatDur * 0.85, chord.bassMidi + 7, style, 0.88);
            triggerChord(audioCtx, out, now, beatDur * 1.4, chord.chordMidi, style, 0.82, 0.02);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.85, chord.chordMidi, style, 0.64, 0.012);
          } else {
            triggerBass(audioCtx, out, now, beatDur * 0.55, chord.bassMidi + 12, style, 0.58);
            triggerChord(audioCtx, out, now + eighth, eighth * 0.85, chord.chordMidi, style, 0.66, 0.012);
          }
          break;
        }
      }
    },

    stopAll,

    dispose() {
      stopAll();
      if (ownsContext && ctx && ctx.state !== 'closed' && typeof ctx.close === 'function') {
        Promise.resolve(ctx.close()).catch((err) => {
          console.warn('BackingTrack AudioContext close error:', err);
        });
      }
      ctx = null;
      masterGain = null;
    },
  };
}
