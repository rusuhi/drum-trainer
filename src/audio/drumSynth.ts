import type { DrumVoice } from '../types/drum';

export interface DrumSynth {
  getAudioContext(): AudioContext;
  resume(): Promise<void>;
  setVolume(volume: number): void;
  playVoice(voice: DrumVoice, velocity?: number, whenSeconds?: number): void;
  playMetronomeClick(accent: boolean, whenSeconds?: number): void;
  chokeOpenHiHat(whenSeconds?: number): void;
  getActiveOpenHiHatCount(): number;
  dispose(): void;
}

interface StoppableSource {
  stop(when?: number): void;
}

interface ActiveOpenHiHatNode {
  gain: GainNode;
  sources: StoppableSource[];
  expiresAt: number;
}

const HIHAT_FREQS = [318, 474, 592, 811, 1043, 1347] as const;
const CYMBAL_FREQS = [263, 389, 512, 687, 811, 1024] as const;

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

export function createDrumSynth(
  audioCtxFactory: () => AudioContext = defaultAudioContextFactory,
): DrumSynth {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let masterVolume = 0.85;
  const activeOpenHiHats = new Set<ActiveOpenHiHatNode>();

  const ensureNoiseBuffer = (audioCtx: AudioContext): AudioBuffer => {
    if (noiseBuffer) return noiseBuffer;
    const sampleRate = audioCtx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * 1.0));
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const channelData = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      channelData[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
    return buffer;
  };

  const ensureContext = (): { audioCtx: AudioContext; out: GainNode } => {
    if (!ctx) {
      ctx = audioCtxFactory();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(masterVolume, ctx.currentTime);
      masterGain.connect(ctx.destination);
      ensureNoiseBuffer(ctx);
    }
    return { audioCtx: ctx, out: masterGain! };
  };

  const pruneExpiredOpenHiHats = (now: number) => {
    for (const node of activeOpenHiHats) {
      if (node.expiresAt <= now) {
        activeOpenHiHats.delete(node);
      }
    }
  };

  const playNoiseBurst = (
    audioCtx: AudioContext,
    dest: AudioNode,
    t: number,
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    gainPeak: number,
  ): AudioBufferSourceNode => {
    const src = audioCtx.createBufferSource();
    src.buffer = ensureNoiseBuffer(audioCtx);
    const filter = audioCtx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.setValueAtTime(q, t);

    const g = audioCtx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, gainPeak), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t);
    src.stop(t + duration + 0.01);
    return src;
  };

  const playMembraneTone = (
    audioCtx: AudioContext,
    dest: AudioNode,
    t: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    pitchDecay: number,
    ampDecay: number,
    gainPeak: number,
  ) => {
    const osc = audioCtx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + pitchDecay);

    const g = audioCtx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, gainPeak), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ampDecay);

    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + ampDecay + 0.01);
  };

  const playHiHat = (
    audioCtx: AudioContext,
    out: GainNode,
    t: number,
    vel: number,
    variant: 'closed' | 'open' | 'pedal',
  ) => {
    const decay = variant === 'open' ? 0.52 : variant === 'closed' ? 0.065 : 0.045;
    const voiceGain = audioCtx.createGain();
    const peak = (variant === 'open' ? 0.55 : variant === 'closed' ? 0.45 : 0.38) * vel;
    voiceGain.gain.setValueAtTime(Math.max(0.0001, peak), t);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    voiceGain.connect(out);

    const hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(variant === 'pedal' ? 5200 : 7200, t);
    hp.Q.setValueAtTime(1.1, t);
    hp.connect(voiceGain);

    const sources: StoppableSource[] = [];

    for (const freq of HIHAT_FREQS) {
      const osc = audioCtx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      const oscGain = audioCtx.createGain();
      oscGain.gain.setValueAtTime(0.14, t);
      osc.connect(oscGain);
      oscGain.connect(hp);
      osc.start(t);
      osc.stop(t + decay + 0.01);
      sources.push(osc);
    }

    const noiseSrc = playNoiseBurst(
      audioCtx,
      voiceGain,
      t,
      decay,
      'highpass',
      variant === 'pedal' ? 4800 : 7000,
      0.8,
      0.45 * vel,
    );
    sources.push(noiseSrc);

    if (variant === 'open') {
      activeOpenHiHats.add({
        gain: voiceGain,
        sources,
        expiresAt: t + decay,
      });
    }
  };

  const playCymbal = (
    audioCtx: AudioContext,
    out: GainNode,
    t: number,
    vel: number,
    variant: 'crash' | 'ride',
  ) => {
    const decay = variant === 'crash' ? 0.95 : 0.75;
    const voiceGain = audioCtx.createGain();
    voiceGain.gain.setValueAtTime(Math.max(0.0001, 0.5 * vel), t);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    voiceGain.connect(out);

    const filter = audioCtx.createBiquadFilter();
    filter.type = variant === 'ride' ? 'bandpass' : 'highpass';
    filter.frequency.setValueAtTime(variant === 'ride' ? 2400 : 4500, t);
    filter.Q.setValueAtTime(variant === 'ride' ? 3.2 : 0.8, t);
    filter.connect(voiceGain);

    for (const freq of CYMBAL_FREQS) {
      const osc = audioCtx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(variant === 'ride' ? freq * 1.28 : freq, t);
      const oscGain = audioCtx.createGain();
      oscGain.gain.setValueAtTime(0.12, t);
      osc.connect(oscGain);
      oscGain.connect(filter);
      osc.start(t);
      osc.stop(t + decay + 0.02);
    }

    playNoiseBurst(
      audioCtx,
      voiceGain,
      t,
      decay,
      'highpass',
      variant === 'ride' ? 5500 : 4500,
      0.9,
      variant === 'crash' ? 0.55 * vel : 0.35 * vel,
    );

    if (variant === 'ride') {
      // Ride bell ping around 2.4kHz
      playMembraneTone(audioCtx, out, t, 'triangle', 2400, 2320, 0.08, 0.28, 0.22 * vel);
    }
  };

  const chokeOpenHiHat = (whenSeconds?: number): void => {
    if (!ctx) return;
    const t = whenSeconds ?? ctx.currentTime;
    pruneExpiredOpenHiHats(t);

    for (const node of activeOpenHiHats) {
      node.gain.gain.cancelScheduledValues(t);
      const currentValue = Math.max(node.gain.gain.value || 0.001, 0.001);
      node.gain.gain.setValueAtTime(currentValue, t);
      node.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
      for (const src of node.sources) {
        src.stop(t + 0.02);
      }
    }
    activeOpenHiHats.clear();
  };

  return {
    getAudioContext() {
      return ensureContext().audioCtx;
    },

    async resume() {
      const { audioCtx } = ensureContext();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        await audioCtx.resume();
      }
    },

    setVolume(volume) {
      masterVolume = clamp(volume, 0, 1);
      if (ctx && masterGain) {
        masterGain.gain.setValueAtTime(masterVolume, ctx.currentTime);
      }
    },

    chokeOpenHiHat,

    getActiveOpenHiHatCount() {
      if (!ctx) return 0;
      pruneExpiredOpenHiHats(ctx.currentTime);
      return activeOpenHiHats.size;
    },

    playVoice(voice, velocity = 100, whenSeconds) {
      const { audioCtx, out } = ensureContext();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch((err) => {
          console.warn('AudioContext resume deferred until user gesture:', err);
        });
      }

      const t = whenSeconds ?? audioCtx.currentTime;
      const vel = clamp(velocity, 1, 127) / 127;

      switch (voice) {
        case 'kick': {
          playMembraneTone(audioCtx, out, t, 'sine', 145, 42, 0.11, 0.34, 1.0 * vel);
          playMembraneTone(audioCtx, out, t, 'triangle', 1600, 180, 0.015, 0.025, 0.35 * vel);
          break;
        }
        case 'snare': {
          playNoiseBurst(audioCtx, out, t, 0.19, 'bandpass', 1850, 0.7, 0.65 * vel);
          playNoiseBurst(audioCtx, out, t, 0.12, 'highpass', 3200, 0.8, 0.35 * vel);
          playMembraneTone(audioCtx, out, t, 'triangle', 185, 115, 0.06, 0.12, 0.55 * vel);
          break;
        }
        case 'snare_rim': {
          playNoiseBurst(audioCtx, out, t, 0.09, 'highpass', 3400, 1.2, 0.5 * vel);
          playMembraneTone(audioCtx, out, t, 'square', 460, 240, 0.025, 0.055, 0.42 * vel);
          break;
        }
        case 'tom1': {
          playMembraneTone(audioCtx, out, t, 'sine', 170, 92, 0.12, 0.24, 0.8 * vel);
          break;
        }
        case 'tom2': {
          playMembraneTone(audioCtx, out, t, 'sine', 130, 72, 0.14, 0.28, 0.8 * vel);
          break;
        }
        case 'tom3': {
          playMembraneTone(audioCtx, out, t, 'sine', 92, 52, 0.16, 0.34, 0.85 * vel);
          break;
        }
        case 'hihat_closed': {
          chokeOpenHiHat(t);
          playHiHat(audioCtx, out, t, vel, 'closed');
          break;
        }
        case 'hihat_pedal': {
          chokeOpenHiHat(t);
          playHiHat(audioCtx, out, t, vel, 'pedal');
          break;
        }
        case 'hihat_open': {
          playHiHat(audioCtx, out, t, vel, 'open');
          break;
        }
        case 'crash': {
          playCymbal(audioCtx, out, t, vel, 'crash');
          break;
        }
        case 'ride': {
          playCymbal(audioCtx, out, t, vel, 'ride');
          break;
        }
      }
    },

    playMetronomeClick(accent, whenSeconds) {
      const { audioCtx, out } = ensureContext();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch((err) => {
          console.warn('AudioContext resume deferred until user gesture:', err);
        });
      }
      const t = whenSeconds ?? audioCtx.currentTime;
      const freq = accent ? 1050 : 780;
      playMembraneTone(audioCtx, out, t, 'sine', freq, freq * 0.9, 0.03, 0.045, accent ? 0.55 : 0.38);
    },

    dispose() {
      if (ctx) {
        chokeOpenHiHat(ctx.currentTime);
        if (ctx.state !== 'closed' && typeof ctx.close === 'function') {
          ctx.close().catch((err) => {
            console.warn('AudioContext close error:', err);
          });
        }
      }
      activeOpenHiHats.clear();
      ctx = null;
      masterGain = null;
      noiseBuffer = null;
    },
  };
}
