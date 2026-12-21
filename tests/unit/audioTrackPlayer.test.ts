import { describe, expect, it, vi } from 'vitest';
import { createAudioTrackPlayer } from '../../src/audio/audioTrackPlayer';

interface MockAudioElement extends HTMLAudioElement {
  webkitPreservesPitch?: boolean;
  mozPreservesPitch?: boolean;
  _paused: boolean;
  _currentTime: number;
  _duration: number;
  _src: string;
}

function createMockAudio(options?: {
  duration?: number;
  playImpl?: () => Promise<void> | undefined;
}): MockAudioElement {
  const state = {
    paused: true,
    currentTime: 0,
    duration: options?.duration ?? Number.NaN,
    src: '',
    volume: 1,
    playbackRate: 1,
    loop: false,
    preload: '',
    preservesPitch: false,
    webkitPreservesPitch: false,
    mozPreservesPitch: false,
  };

  const el = {
    get paused() {
      return state.paused;
    },
    set paused(v: boolean) {
      state.paused = v;
    },
    get currentTime() {
      return state.currentTime;
    },
    set currentTime(v: number) {
      state.currentTime = v;
    },
    get duration() {
      return state.duration;
    },
    set duration(v: number) {
      state.duration = v;
    },
    get src() {
      return state.src;
    },
    set src(v: string) {
      state.src = v;
    },
    get volume() {
      return state.volume;
    },
    set volume(v: number) {
      state.volume = v;
    },
    get playbackRate() {
      return state.playbackRate;
    },
    set playbackRate(v: number) {
      state.playbackRate = v;
    },
    get loop() {
      return state.loop;
    },
    set loop(v: boolean) {
      state.loop = v;
    },
    get preload() {
      return state.preload;
    },
    set preload(v: string) {
      state.preload = v;
    },
    get preservesPitch() {
      return state.preservesPitch;
    },
    set preservesPitch(v: boolean) {
      state.preservesPitch = v;
    },
    get webkitPreservesPitch() {
      return state.webkitPreservesPitch;
    },
    set webkitPreservesPitch(v: boolean) {
      state.webkitPreservesPitch = v;
    },
    get mozPreservesPitch() {
      return state.mozPreservesPitch;
    },
    set mozPreservesPitch(v: boolean) {
      state.mozPreservesPitch = v;
    },
    play: vi.fn(() => {
      state.paused = false;
      if (options?.playImpl) {
        return options.playImpl();
      }
      return Promise.resolve();
    }),
    pause: vi.fn(() => {
      state.paused = true;
    }),
    removeAttribute: vi.fn((attr: string) => {
      if (attr === 'src') {
        state.src = '';
      }
    }),
  };

  return el as unknown as MockAudioElement;
}

describe('createAudioTrackPlayer', () => {
  it('loads url once, enables pitch preservation, and clamps volume & playbackRate', () => {
    const mockEl = createMockAudio();
    const factory = vi.fn(() => mockEl);
    const player = createAudioTrackPlayer(factory);

    player.load('./music/big-rock.mp3');
    expect(factory).toHaveBeenCalledTimes(1);
    expect(mockEl.src).toBe('./music/big-rock.mp3');
    expect(mockEl.preload).toBe('auto');
    expect(mockEl.loop).toBe(true);
    expect(mockEl.volume).toBe(0.85);
    expect(mockEl.preservesPitch).toBe(true);
    expect(mockEl.webkitPreservesPitch).toBe(true);
    expect(mockEl.mozPreservesPitch).toBe(true);

    // Calling load with same URL reuses element without reassigning src
    const srcSetter = vi.spyOn(mockEl, 'src', 'set');
    player.load('./music/big-rock.mp3');
    expect(srcSetter).not.toHaveBeenCalled();

    player.setVolume(1.5);
    expect(mockEl.volume).toBe(1);
    player.setVolume(-0.2);
    expect(mockEl.volume).toBe(0);

    player.setPlaybackRate(0.2);
    expect(mockEl.playbackRate).toBe(0.5);
    player.setPlaybackRate(2.4);
    expect(mockEl.playbackRate).toBe(1.5);

    player.dispose();
  });

  it('computes rate = clamp((lessonBpm * tempoScale) / trackBpm, 0.5, 1.5) and seeks in playFromBeat', () => {
    const mockEl = createMockAudio({ duration: 100 });
    const player = createAudioTrackPlayer(() => mockEl);

    player.playFromBeat({
      url: './music/funk-game.mp3',
      beat: 20,
      lessonBpm: 114,
      trackBpm: 120,
      tempoScale: 1,
      offsetSec: 1.5,
      loop: false,
    });

    // (114 * 1) / 120 = 0.95
    expect(mockEl.playbackRate).toBeCloseTo(0.95, 4);
    expect(mockEl.preservesPitch).toBe(true);
    expect(mockEl.loop).toBe(false);
    // 1.5 + (20 / 120) * 60 = 11.5s
    expect(mockEl.currentTime).toBeCloseTo(11.5, 4);
    expect(mockEl.play).toHaveBeenCalledTimes(1);
    expect(player.isPlaying()).toBe(true);

    // Wraps modulo finite duration > 0.5
    player.playFromBeat({
      url: './music/funk-game.mp3',
      beat: 240, // (240 / 120) * 60 = 120s -> 120 % 100 = 20s
      lessonBpm: 300,
      trackBpm: 120,
      tempoScale: 1,
    });
    expect(mockEl.playbackRate).toBe(1.5);
    expect(mockEl.currentTime).toBeCloseTo(20, 4);

    // Low rate clamps to 0.5
    player.playFromBeat({
      url: './music/big-rock.mp3',
      beat: 0,
      lessonBpm: 50,
      trackBpm: 130,
      tempoScale: 0.5,
    });
    expect(mockEl.playbackRate).toBe(0.5);
  });

  it('corrects drift > 0.16s and leaves drift <= 0.16s untouched in syncToBeat', () => {
    const mockEl = createMockAudio({ duration: 120 });
    const player = createAudioTrackPlayer(() => mockEl);

    player.playFromBeat({
      url: './music/dirt-rhodes.mp3',
      beat: 0,
      lessonBpm: 90,
      trackBpm: 90,
      tempoScale: 1,
    });

    // At beat 15 with trackBpm 90 -> expectedSec = (15 / 90) * 60 = 10.0s
    mockEl.currentTime = 10.1; // drift 0.10s <= 0.16s
    player.syncToBeat({
      beat: 15,
      lessonBpm: 90,
      trackBpm: 90,
      tempoScale: 1,
    });
    expect(mockEl.currentTime).toBeCloseTo(10.1, 4);

    // Drift 0.25s > 0.16s -> corrects to 10.0s
    mockEl.currentTime = 10.25;
    player.syncToBeat({
      beat: 15,
      lessonBpm: 90,
      trackBpm: 90,
      tempoScale: 0.8,
    });
    expect(mockEl.playbackRate).toBeCloseTo(0.8, 4);
    expect(mockEl.currentTime).toBeCloseTo(10.0, 4);
  });

  it('pauses, stops, disables, disposes, and handles jsdom undefined/rejected play() safely', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const mockEl = createMockAudio({
      playImpl: () => undefined,
    });
    const player = createAudioTrackPlayer(() => mockEl);

    // Safe when play() returns undefined (like jsdom)
    expect(() =>
      player.playFromBeat({
        url: './music/porch-blues.mp3',
        beat: 4,
        lessonBpm: 60,
        trackBpm: 80,
        tempoScale: 1,
      }),
    ).not.toThrow();
    expect(player.isPlaying()).toBe(true);

    // pause() keeps src, sets paused
    player.pause();
    expect(player.isPlaying()).toBe(false);
    expect(mockEl.src).toBe('./music/porch-blues.mp3');

    // stop() pauses and resets currentTime = 0
    mockEl.currentTime = 14;
    player.stop();
    expect(mockEl.currentTime).toBe(0);

    // setEnabled(false) pauses immediately and prevents playFromBeat
    player.playFromBeat({
      url: './music/porch-blues.mp3',
      beat: 0,
      lessonBpm: 60,
      trackBpm: 80,
      tempoScale: 1,
    });
    expect(player.isPlaying()).toBe(true);
    player.setEnabled(false);
    expect(player.isPlaying()).toBe(false);

    vi.mocked(mockEl.play).mockClear();
    player.playFromBeat({
      url: './music/porch-blues.mp3',
      beat: 2,
      lessonBpm: 60,
      trackBpm: 80,
      tempoScale: 1,
    });
    expect(mockEl.play).not.toHaveBeenCalled();

    // Rejected play() promise is caught cleanly
    const rejectEl = createMockAudio({
      playImpl: () => Promise.reject(new Error('NotAllowedError')),
    });
    const rejectPlayer = createAudioTrackPlayer(() => rejectEl);
    rejectPlayer.playFromBeat({
      url: './music/wah-rock.mp3',
      beat: 0,
      lessonBpm: 120,
      trackBpm: 120,
      tempoScale: 1,
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(warnSpy).toHaveBeenCalled();

    player.dispose();
    expect(mockEl.src).toBe('');
    expect(player.isPlaying()).toBe(false);
    rejectPlayer.dispose();
    warnSpy.mockRestore();
  });

  it('uses lightweight jsdom stub in defaultAudioFactory without Not implemented stderr noise', async () => {
    const stderrChunks: string[] = [];
    const stderrSpy = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(((chunk: string | Uint8Array) => {
        stderrChunks.push(typeof chunk === 'string' ? chunk : chunk.toString());
        return true;
      }) as typeof process.stderr.write);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const player = createAudioTrackPlayer();
      expect(player.isPlaying()).toBe(false);

      player.load('./music/big-rock.mp3');
      player.unlock();
      await Promise.resolve();
      await Promise.resolve();
      expect(player.isPlaying()).toBe(false);

      player.playFromBeat({
        url: './music/big-rock.mp3',
        beat: 0,
        lessonBpm: 120,
        trackBpm: 130,
        tempoScale: 1,
      });
      expect(player.isPlaying()).toBe(true);

      player.syncToBeat({
        beat: 4,
        lessonBpm: 120,
        trackBpm: 130,
        tempoScale: 1,
      });
      expect(player.isPlaying()).toBe(true);

      player.pause();
      expect(player.isPlaying()).toBe(false);

      player.playFromBeat({
        url: './music/big-rock.mp3',
        beat: 8,
        lessonBpm: 120,
        trackBpm: 130,
        tempoScale: 1,
      });
      expect(player.isPlaying()).toBe(true);

      player.stop();
      expect(player.isPlaying()).toBe(false);

      player.dispose();

      const stderrOutput = stderrChunks.join('');
      expect(stderrOutput).not.toContain('Not implemented');
      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      stderrSpy.mockRestore();
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it('unlocks muted element inside gesture without pausing if wantPlaying is active', async () => {
    const mockEl = createMockAudio() as MockAudioElement & { muted: boolean };
    mockEl.muted = false;
    const player = createAudioTrackPlayer(() => mockEl);

    player.load('./music/porch-blues.mp3');
    player.unlock();
    expect(mockEl.muted).toBe(true);
    expect(mockEl.play).toHaveBeenCalledTimes(1);

    await Promise.resolve();
    await Promise.resolve();

    // Since wantPlaying was false, unlock pauses and restores muted=false
    expect(mockEl.pause).toHaveBeenCalledTimes(1);
    expect(mockEl.muted).toBe(false);
    expect(player.isPlaying()).toBe(false);

    // Calling unlock() again after already unlocked is a no-op
    vi.mocked(mockEl.play).mockClear();
    player.unlock();
    expect(mockEl.play).not.toHaveBeenCalled();

    player.dispose();
  });
});
