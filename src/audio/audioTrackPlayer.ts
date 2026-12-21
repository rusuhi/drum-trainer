export interface AudioTrackPlayParams {
  url: string;
  beat: number;
  lessonBpm: number;
  trackBpm: number;
  tempoScale: number;
  offsetSec?: number;
  loop?: boolean;
}

export interface AudioTrackSyncParams {
  beat: number;
  lessonBpm: number;
  trackBpm: number;
  tempoScale: number;
  offsetSec?: number;
}

export interface AudioTrackPlayer {
  load(url: string): void;
  unlock(): void;
  setVolume(volume: number): void;
  setEnabled(enabled: boolean): void;
  setPlaybackRate(rate: number): void;
  playFromBeat(params: AudioTrackPlayParams): void;
  syncToBeat(params: AudioTrackSyncParams): void;
  pause(): void;
  stop(): void;
  isPlaying(): boolean;
  dispose(): void;
}

type PitchPreservingAudioElement = HTMLAudioElement & {
  webkitPreservesPitch?: boolean;
  mozPreservesPitch?: boolean;
};

const DEFAULT_VOLUME = 0.85;
const MIN_RATE = 0.5;
const MAX_RATE = 1.5;
const DRIFT_CORRECTION_THRESHOLD_SEC = 0.16;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function defaultAudioFactory(): HTMLAudioElement {
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    const stub = {
      src: '',
      preload: 'auto',
      loop: true,
      volume: DEFAULT_VOLUME,
      playbackRate: 1,
      preservesPitch: true,
      muted: false,
      currentTime: 0,
      duration: Number.NaN,
      paused: true,
      play() {
        this.paused = false;
        return Promise.resolve();
      },
      pause() {
        this.paused = true;
      },
      removeAttribute(name: string) {
        if (name === 'src') {
          this.src = '';
        }
      },
    };
    return stub as unknown as HTMLAudioElement;
  }
  if (typeof Audio !== 'undefined') {
    return new Audio();
  }
  if (typeof document !== 'undefined') {
    return document.createElement('audio');
  }
  throw new Error('HTMLAudioElement is not supported in this environment.');
}

function enablePitchPreservation(el: PitchPreservingAudioElement): void {
  try {
    if ('preservesPitch' in el) {
      el.preservesPitch = true;
    }
    if ('webkitPreservesPitch' in el) {
      el.webkitPreservesPitch = true;
    }
    if ('mozPreservesPitch' in el) {
      el.mozPreservesPitch = true;
    }
  } catch {
    // Ignore read-only property errors in restricted environments
  }
}

function computeRate(lessonBpm: number, tempoScale: number, trackBpm: number): number {
  const safeLessonBpm = Number.isFinite(lessonBpm) && lessonBpm > 0 ? lessonBpm : 120;
  const safeTempoScale = Number.isFinite(tempoScale) && tempoScale > 0 ? tempoScale : 1;
  const safeTrackBpm = Number.isFinite(trackBpm) && trackBpm > 0 ? trackBpm : 120;
  return clamp((safeLessonBpm * safeTempoScale) / safeTrackBpm, MIN_RATE, MAX_RATE);
}

function computeTargetSec(
  beat: number,
  trackBpm: number,
  offsetSec: number | undefined,
  duration: number,
): number {
  const safeTrackBpm = Number.isFinite(trackBpm) && trackBpm > 0 ? trackBpm : 120;
  const safeOffset = typeof offsetSec === 'number' && Number.isFinite(offsetSec) ? offsetSec : 0;
  const safeBeat = Number.isFinite(beat) ? Math.max(0, beat) : 0;
  const rawSec = Math.max(0, safeOffset + (safeBeat / safeTrackBpm) * 60);
  if (Number.isFinite(duration) && duration > 0.5) {
    return rawSec % duration;
  }
  return rawSec;
}

export function createAudioTrackPlayer(
  audioFactory: () => HTMLAudioElement = defaultAudioFactory,
): AudioTrackPlayer {
  let audio: PitchPreservingAudioElement | null = null;
  let currentUrl: string | null = null;
  let volume = DEFAULT_VOLUME;
  let enabled = true;
  let playbackRate = 1;
  let unlocked = false;
  let unlockInFlight = false;
  let wantPlaying = false;
  let playBlocked = false;

  const ensureAudio = (): PitchPreservingAudioElement | null => {
    if (audio) return audio;
    try {
      audio = audioFactory() as PitchPreservingAudioElement;
      audio.preload = 'auto';
      audio.loop = true;
      audio.volume = volume;
      audio.playbackRate = playbackRate;
      enablePitchPreservation(audio);
      return audio;
    } catch (err) {
      console.warn('AudioTrackPlayer could not create HTMLAudioElement:', err);
      return null;
    }
  };

  const applyPlaybackRate = (rate: number): void => {
    const safeRate = Number.isFinite(rate) ? clamp(rate, MIN_RATE, MAX_RATE) : 1;
    playbackRate = safeRate;
    if (!audio) return;
    try {
      audio.playbackRate = safeRate;
    } catch {
      // Ignore playbackRate errors in mock/stub audio elements
    }
    enablePitchPreservation(audio);
  };

  const load = (url: string): void => {
    const el = ensureAudio();
    if (!el) return;
    playBlocked = false;
    if (currentUrl !== url) {
      currentUrl = url;
      el.src = url;
    }
    el.preload = 'auto';
    el.loop = true;
    el.volume = volume;
    applyPlaybackRate(playbackRate);
  };

  const unlock = (): void => {
    const el = ensureAudio();
    if (!el) return;
    playBlocked = false;
    if (!unlocked && !unlockInFlight && el.paused && currentUrl) {
      unlockInFlight = true;
      const wasMuted = Boolean(el.muted);
      el.muted = true;
      try {
        Promise.resolve(el.play?.())
          .then(() => {
            unlockInFlight = false;
            if (!wantPlaying) {
              try {
                el.pause?.();
              } catch {
                // Ignore pause errors
              }
            }
            el.muted = wasMuted;
            unlocked = true;
            playBlocked = false;
          })
          .catch(() => {
            unlockInFlight = false;
            el.muted = wasMuted;
          });
      } catch {
        unlockInFlight = false;
        el.muted = wasMuted;
      }
    }
  };

  const pause = (): void => {
    wantPlaying = false;
    if (!audio || audio.paused) return;
    try {
      audio.pause?.();
    } catch {
      // Ignore pause errors in jsdom
    }
  };

  return {
    load,
    unlock,

    setVolume(nextVolume: number): void {
      const clamped = Number.isFinite(nextVolume)
        ? clamp(nextVolume, 0, 1)
        : DEFAULT_VOLUME;
      volume = clamped;
      if (audio) {
        audio.volume = clamped;
      }
    },

    setEnabled(nextEnabled: boolean): void {
      enabled = Boolean(nextEnabled);
      if (enabled) {
        playBlocked = false;
      } else {
        wantPlaying = false;
        pause();
      }
    },

    setPlaybackRate(rate: number): void {
      applyPlaybackRate(rate);
    },

    playFromBeat(params: AudioTrackPlayParams): void {
      if (!enabled) return;
      load(params.url);
      const el = ensureAudio();
      if (!el) return;

      el.loop = params.loop ?? true;
      applyPlaybackRate(computeRate(params.lessonBpm, params.tempoScale, params.trackBpm));

      const targetSec = computeTargetSec(
        params.beat,
        params.trackBpm,
        params.offsetSec,
        el.duration,
      );
      try {
        el.currentTime = targetSec;
      } catch {
        // Ignore seek errors before metadata is loaded or in jsdom
      }

      wantPlaying = true;
      playBlocked = false;
      try {
        const playResult = el.play?.();
        Promise.resolve(playResult)
          .then(() => {
            unlocked = true;
            playBlocked = false;
          })
          .catch((err) => {
            if (!playBlocked) {
              playBlocked = true;
              console.warn('AudioTrackPlayer play deferred:', err);
            }
          });
      } catch (err) {
        if (!playBlocked) {
          playBlocked = true;
          console.warn('AudioTrackPlayer play deferred:', err);
        }
      }
    },

    syncToBeat(params: AudioTrackSyncParams): void {
      if (!enabled || !audio) return;
      applyPlaybackRate(computeRate(params.lessonBpm, params.tempoScale, params.trackBpm));

      if (audio.paused) return;
      const expectedSec = computeTargetSec(
        params.beat,
        params.trackBpm,
        params.offsetSec,
        audio.duration,
      );
      const currentSec = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      if (Math.abs(currentSec - expectedSec) > DRIFT_CORRECTION_THRESHOLD_SEC) {
        try {
          audio.currentTime = expectedSec;
        } catch {
          // Ignore seek errors in jsdom / unloaded media
        }
      }
    },

    pause,

    stop(): void {
      wantPlaying = false;
      playBlocked = false;
      if (!audio) return;
      pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek errors in jsdom
      }
    },

    isPlaying(): boolean {
      return Boolean(audio && !audio.paused);
    },

    dispose(): void {
      wantPlaying = false;
      playBlocked = false;
      unlocked = false;
      unlockInFlight = false;
      if (!audio) return;
      pause();
      try {
        audio.removeAttribute?.('src');
        audio.src = '';
      } catch {
        // Ignore cleanup errors
      }
      audio = null;
      currentUrl = null;
    },
  };
}
