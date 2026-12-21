import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { BleClient } from '@capacitor-community/bluetooth-le';
import * as audioTrackPlayerModule from '../../src/audio/audioTrackPlayer';
import * as backingTrackSynthModule from '../../src/audio/backingTrackSynth';
import * as drumSynthModule from '../../src/audio/drumSynth';
import { LESSON_SECTIONS, useDrumTrainer } from '../../src/hooks/useDrumTrainer';
import { useWakeLock } from '../../src/hooks/useWakeLock';
import { BUILT_IN_LESSONS } from '../../src/lessons/builtInLessons';
import { BUILT_IN_SONGS } from '../../src/lessons/builtInSongs';
import { STORAGE_KEYS } from '../../src/storage/persistence';
import type { Lesson } from '../../src/types/drum';

const mockAudioResume = vi.fn().mockResolvedValue(undefined);

function installMockAudioContext(initialState: AudioContextState = 'running') {
  mockAudioResume.mockClear();
  class MockAudioContext {
    currentTime = 0;
    sampleRate = 44100;
    state: AudioContextState = initialState;
    destination = {} as AudioDestinationNode;
    resume = mockAudioResume;
    close = vi.fn().mockResolvedValue(undefined);
    createGain = vi.fn(() => ({
      gain: {
        value: 0.5,
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        cancelScheduledValues: vi.fn(),
      },
      connect: vi.fn(),
    }));
    createOscillator = vi.fn(() => ({
      type: 'sine' as OscillatorType,
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }));
    createBiquadFilter = vi.fn(() => ({
      type: 'lowpass' as BiquadFilterType,
      frequency: { setValueAtTime: vi.fn() },
      Q: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
    }));
    createBuffer = vi.fn((_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    }));
    createBufferSource = vi.fn(() => ({
      buffer: null,
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }));
  }

  vi.stubGlobal('AudioContext', MockAudioContext);
}

describe('useWakeLock', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('requests wake lock when active, re-acquires on visibilitychange, and releases when deactivated', async () => {
    const releaseMock = vi.fn().mockResolvedValue(undefined);
    const sentinel = {
      released: false,
      type: 'screen' as WakeLockType,
      release: releaseMock,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onrelease: null,
    };
    const requestMock = vi.fn().mockResolvedValue(sentinel);
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request: requestMock },
    });

    const { rerender, unmount } = renderHook(
      ({ active }: { active: boolean }) => useWakeLock(active),
      { initialProps: { active: true } },
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(requestMock).toHaveBeenCalledWith('screen');

    // Simulate sentinel released by OS, then tab becomes visible again
    sentinel.released = true;
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(requestMock).toHaveBeenCalledTimes(2);

    // Deactivating releases wake lock
    sentinel.released = false;
    rerender({ active: false });
    await act(async () => {
      await Promise.resolve();
    });
    expect(releaseMock).toHaveBeenCalled();

    unmount();
  });
});

describe('useDrumTrainer', () => {
  beforeEach(() => {
    localStorage.clear();
    installMockAudioContext();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('initializes with 27 built-in lessons and 6 built-in songs, triggers virtual pad glows, and chokes open hi-hat on pedal', () => {
    const { result, unmount } = renderHook(() => useDrumTrainer());

    expect(result.current.lessons).toHaveLength(33);
    expect(result.current.lessons.filter((l) => l.isSong)).toHaveLength(6);
    expect(result.current.activeLesson.id).toBe('lesson-01-snare-ikilik');

    // Open Hi-Hat sets isOpenHiHat=true on hihat pad
    act(() => {
      result.current.triggerVirtualPad('hihat_open', 120, 'touch');
    });
    expect(result.current.padGlows.hihat.intensity).toBeGreaterThan(0.5);
    expect(result.current.padGlows.hihat.isOpenHiHat).toBe(true);

    // Pedal chick immediately chokes open hi-hat glow and sets isPedalChick
    act(() => {
      result.current.triggerVirtualPad('hihat_pedal', 110, 'touch');
    });
    expect(result.current.padGlows.hihat.intensity).toBe(0);
    expect(result.current.padGlows.hihat.isOpenHiHat).toBe(false);
    expect(result.current.padGlows.hihat_pedal.intensity).toBeGreaterThan(0.5);
    expect(result.current.padGlows.hihat_pedal.isPedalChick).toBe(true);

    unmount();
  });

  it('handles keyboard shortcuts while ignoring key repeat and editable inputs', () => {
    const { result, unmount } = renderHook(() => useDrumTrainer());

    // Normal keypress 'f' -> snare
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', repeat: false }));
    });
    expect(result.current.padGlows.snare.intensity).toBeGreaterThan(0.5);

    // Repeat keypress 'g' -> ignored
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', repeat: true }));
    });
    expect(result.current.padGlows.tom1.intensity).toBe(0);

    // Keypress inside an INPUT element -> ignored
    const input = document.createElement('input');
    document.body.appendChild(input);
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'g', bubbles: true }),
      );
    });
    expect(result.current.padGlows.tom1.intensity).toBe(0);
    document.body.removeChild(input);

    unmount();
  });

  it('persists preferences, MIDI config updates, and lesson selection', () => {
    const { result, unmount } = renderHook(() => useDrumTrainer());

    act(() => {
      result.current.setVisualMode('staff');
      result.current.setTempoScale(0.8);
      result.current.setWaitMode(true);
      result.current.updateMidiConfig({ latencyOffsetMs: -25, relaxedHiHatScoring: true });
      result.current.selectLesson('lesson-16-hihat-acik-kapali');
    });

    expect(result.current.visualMode).toBe('staff');
    expect(result.current.snapshot.tempoScale).toBe(0.8);
    expect(result.current.snapshot.waitMode).toBe(true);
    expect(result.current.midiConfig.latencyOffsetMs).toBe(-25);
    expect(result.current.midiConfig.relaxedHiHatScoring).toBe(true);
    expect(result.current.activeLesson.id).toBe('lesson-16-hihat-acik-kapali');

    act(() => {
      result.current.resetMidiDefaults();
    });
    expect(result.current.midiConfig.latencyOffsetMs).toBe(0);
    expect(result.current.midiConfig.relaxedHiHatScoring).toBe(false);

    unmount();
  });

  it('keeps updating state and MIDI Learn cleanly when localStorage.setItem throws QuotaExceededError', async () => {
    const mockPort: {
      id: string;
      name: string;
      onmidimessage: ((event: { data: Uint8Array; timeStamp: number }) => void) | null;
    } = {
      id: 'usb-1',
      name: 'Test USB Drum',
      onmidimessage: null,
    };

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: vi.fn().mockResolvedValue({
        inputs: new Map([['usb-1', mockPort]]),
        onstatechange: null,
      }),
    });

    const { result, unmount } = renderHook(() => useDrumTrainer());

    await act(async () => {
      await result.current.connectUsb('usb-1');
    });

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });

    act(() => {
      result.current.setVisualMode('staff');
      result.current.setTempoScale(1.1);
      result.current.updateMidiConfig({ latencyOffsetMs: -25 });
      result.current.startMidiLearn('snare');
    });

    expect(result.current.visualMode).toBe('staff');
    expect(result.current.snapshot.tempoScale).toBe(1.1);
    expect(result.current.midiConfig.latencyOffsetMs).toBe(-25);
    expect(result.current.learningVoice).toBe('snare');

    act(() => {
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 77, 105]),
        timeStamp: performance.now(),
      });
    });

    expect(result.current.midiConfig.noteToVoice[77]).toBe('snare');
    expect(result.current.learningVoice).toBeNull();

    unmount();
  });

  it('calls synth.resume() synchronously at the top of connectBle before awaiting BLE connection', async () => {
    installMockAudioContext('suspended');
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);

    let resolveInit!: () => void;
    const initPromise = new Promise<void>((res) => {
      resolveInit = res;
    });
    vi.spyOn(BleClient, 'initialize').mockReturnValue(initPromise);
    vi.spyOn(BleClient, 'requestDevice').mockResolvedValue({
      deviceId: 'ble-1',
      name: 'Carlsbro CSD15',
    });
    vi.spyOn(BleClient, 'connect').mockResolvedValue(undefined);
    vi.spyOn(BleClient, 'startNotifications').mockResolvedValue(undefined);
    vi.spyOn(BleClient, 'stopNotifications').mockResolvedValue(undefined);
    vi.spyOn(BleClient, 'disconnect').mockResolvedValue(undefined);

    const { result, unmount } = renderHook(() => useDrumTrainer());

    let pendingConnect!: Promise<void>;
    act(() => {
      pendingConnect = result.current.connectBle();
    });

    // AudioContext.resume() must have been invoked synchronously (synth + backingSynth) before BleClient.initialize resolves
    expect(mockAudioResume).toHaveBeenCalledTimes(2);

    resolveInit();
    await act(async () => {
      await pendingConnect;
    });

    unmount();
  });

  it('mutes synth.playVoice only on BLE/USB user hits when muteUserHitSynthOnMidi is true', async () => {
    vi.useFakeTimers();
    const playVoiceSpy = vi.fn();
    const playMetronomeClickSpy = vi.fn();
    const mockSynth: drumSynthModule.DrumSynth = {
      getAudioContext: vi.fn(() => new AudioContext()),
      resume: vi.fn().mockResolvedValue(undefined),
      setVolume: vi.fn(),
      playVoice: playVoiceSpy,
      playMetronomeClick: playMetronomeClickSpy,
      chokeOpenHiHat: vi.fn(),
      getActiveOpenHiHatCount: vi.fn(() => 0),
      dispose: vi.fn(),
    };
    vi.spyOn(drumSynthModule, 'createDrumSynth').mockReturnValue(mockSynth);

    const mockPort: {
      id: string;
      name: string;
      onmidimessage: ((event: { data: Uint8Array; timeStamp: number }) => void) | null;
    } = {
      id: 'usb-mute-test',
      name: 'Test USB Drum',
      onmidimessage: null,
    };

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: vi.fn().mockResolvedValue({
        inputs: new Map([['usb-mute-test', mockPort]]),
        onstatechange: null,
      }),
    });

    const { result, unmount } = renderHook(() => useDrumTrainer());
    expect(result.current.muteUserHitSynthOnMidi).toBe(true);
    expect(result.current.visualMode).toBe('grid');

    await act(async () => {
      await result.current.connectUsb('usb-mute-test');
    });

    // Skip intro to reach active play/watch without intro routing consuming sound assertions
    act(() => {
      result.current.startYourTurn();
    });

    // 1. USB MIDI snare hit while muteUserHitSynthOnMidi=true -> glow triggers, synth.playVoice NOT called
    act(() => {
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 38, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.padGlows.snare.intensity).toBeGreaterThan(0.5);
    expect(playVoiceSpy).not.toHaveBeenCalled();

    // 2. Virtual touch pad STILL plays synth even while muteUserHitSynthOnMidi=true
    act(() => {
      result.current.triggerVirtualPad('kick', 110, 'touch');
    });
    expect(playVoiceSpy).toHaveBeenCalledTimes(1);
    expect(playVoiceSpy).toHaveBeenCalledWith('kick', 110);

    // 3. Watch & Listen demo STILL plays synth even while muteUserHitSynthOnMidi=true
    playVoiceSpy.mockClear();
    act(() => {
      result.current.startWatchAndListen();
    });
    // Advance past 4-beat count-in + first note at beat 0 (at 55 BPM: 4 * 1091ms = ~4364ms)
    act(() => {
      vi.advanceTimersByTime(4500);
    });
    expect(playVoiceSpy).toHaveBeenCalled();

    // 4. Disable muteUserHitSynthOnMidi -> USB MIDI hit DOES call synth.playVoice
    act(() => {
      result.current.startYourTurn();
      result.current.setMuteUserHitSynthOnMidi(false);
    });
    playVoiceSpy.mockClear();
    act(() => {
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 38, 105]),
        timeStamp: performance.now(),
      });
    });
    expect(playVoiceSpy).toHaveBeenCalledTimes(1);
    expect(playVoiceSpy).toHaveBeenCalledWith('snare', 105);

    unmount();
  });

  it('runs the 4-stage guided flow (intro -> watch -> play -> summary) with timers, A-B loop preservation, pause semantics, and debounced hands-free controls', async () => {
    vi.useFakeTimers();

    const mockPort: {
      id: string;
      name: string;
      onmidimessage: ((event: { data: Uint8Array; timeStamp: number }) => void) | null;
    } = {
      id: 'usb-guided-test',
      name: 'Test USB Drum',
      onmidimessage: null,
    };

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: vi.fn().mockResolvedValue({
        inputs: new Map([['usb-guided-test', mockPort]]),
        onstatechange: null,
      }),
    });

    const { result, unmount } = renderHook(() => useDrumTrainer());

    await act(async () => {
      await result.current.connectUsb('usb-guided-test');
    });

    // Canonical intro order for Lesson 1: ['snare']
    expect(result.current.guidedFlowEnabled).toBe(true);
    expect(result.current.guidedStage).toBe('intro');
    expect(result.current.activeLessonPadIds).toEqual(['snare']);
    expect(result.current.introStepIndex).toBe(0);
    expect(result.current.introTotalSteps).toBe(1);
    expect(result.current.introTargetPad).toBe('snare');
    expect(result.current.introConfirmedPad).toBeNull();

    // Pause menu opened during intro does NOT start engine
    act(() => {
      result.current.setPauseMenuOpen(true);
    });
    expect(result.current.pauseMenuOpen).toBe(true);
    expect(result.current.snapshot.phase).toBe('idle');
    act(() => {
      result.current.setPauseMenuOpen(false);
    });
    expect(result.current.snapshot.phase).toBe('idle');

    // Wrong pad ('kick') does NOT advance step 0 ('snare')
    act(() => {
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 36, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.introStepIndex).toBe(0);
    expect(result.current.introConfirmedPad).toBeNull();

    // Hit 'snare' -> confirms 'snare', starts 550ms timer
    act(() => {
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 38, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.introConfirmedPad).toBe('snare');
    expect(result.current.introTargetPad).toBe('snare');

    // Hitting 'snare' again while 550ms timer is pending does NOT fall through to continue
    act(() => {
      vi.advanceTimersByTime(150);
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 38, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.guidedStage).toBe('intro');
    expect(result.current.introStepIndex).toBe(0);

    // Finish 550ms timer -> intro ready (introTargetPad=null)
    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(result.current.introStepIndex).toBe(1);
    expect(result.current.introTargetPad).toBeNull();
    expect(result.current.introConfirmedPad).toBeNull();

    // Set A-B loop BEFORE watch starts; watch must temporarily disable it and restore after
    act(() => {
      result.current.setLoopRange(1, 2, true);
    });
    expect(result.current.snapshot.loopRange).toEqual({
      enabled: true,
      startMeasure: 1,
      endMeasure: 2,
    });

    // Hit 'snare' in intro ready -> starts Watch & Listen
    act(() => {
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 38, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.guidedStage).toBe('watch');
    expect(result.current.snapshot.isDemo).toBe(true);
    expect(result.current.snapshot.loopRange.enabled).toBe(false);

    // Pause menu during active phase pauses and resumes engine cleanly
    act(() => {
      result.current.setPauseMenuOpen(true);
    });
    expect(result.current.snapshot.phase).toBe('paused');
    act(() => {
      result.current.setPauseMenuOpen(false);
    });
    expect(result.current.snapshot.phase).toBe('count_in');

    // Advance through full Lesson 1 demo (20 beats @ 55 BPM ≈ 21,818ms)
    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    // Demo completed -> A-B loop restored & auto-transitioned to 'play'
    expect(result.current.guidedStage).toBe('play');
    expect(result.current.snapshot.isDemo).toBe(false);
    expect(result.current.snapshot.loopRange).toEqual({
      enabled: true,
      startMeasure: 1,
      endMeasure: 2,
    });

    // Turn off A-B loop so 'play' completes cleanly to 'summary'
    act(() => {
      result.current.setLoopRange(1, 4, false);
      vi.advanceTimersByTime(25_000);
    });
    expect(result.current.snapshot.phase).toBe('completed');
    expect(result.current.guidedStage).toBe('summary');

    // Suppress hands-free while overlayModalOpen === true
    act(() => {
      result.current.setOverlayModalOpen(true);
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 38, 100]),
        timeStamp: performance.now(),
      });
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 36, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.guidedStage).toBe('summary');
    expect(result.current.activeLesson.id).toBe('lesson-01-snare-ikilik');

    // Unmask modal, test 350ms debounce + 'kick' replay -> 'play'
    act(() => {
      result.current.setOverlayModalOpen(false);
      vi.advanceTimersByTime(400);
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 36, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.guidedStage).toBe('play');
    expect(result.current.snapshot.phase).toBe('count_in');

    // Finish 'play' again to reach 'summary', then test 'snare' hands-free continue to Lesson 2
    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    expect(result.current.guidedStage).toBe('summary');

    // Trigger 'continue' after >350ms -> advances to Lesson 2
    act(() => {
      vi.advanceTimersByTime(400);
      result.current.triggerHandsFreeAction('continue');
    });
    expect(result.current.activeLesson.id).toBe('lesson-02-snare-dortluk');
    expect(result.current.guidedStage).toBe('intro');
    expect(result.current.activeLessonPadIds).toEqual(['snare']);

    // Verify 350ms hands-free debounce on pauseMenuOpen
    act(() => {
      result.current.skipIntro();
    });
    expect(result.current.guidedStage).toBe('watch');

    act(() => {
      result.current.setPauseMenuOpen(true);
      vi.advanceTimersByTime(400);
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 38, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.pauseMenuOpen).toBe(false);

    // Reopen pauseMenuOpen and hit snare within 100ms -> debounced (stays open)
    act(() => {
      result.current.setPauseMenuOpen(true);
      vi.advanceTimersByTime(100);
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 38, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.pauseMenuOpen).toBe(true);

    // After another 300ms (total 400ms >= 350ms), snare closes pauseMenuOpen
    act(() => {
      vi.advanceTimersByTime(300);
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 38, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.pauseMenuOpen).toBe(false);

    // Disabling guidedFlowEnabled stops engine and enters 'free'
    act(() => {
      result.current.setGuidedFlowEnabled(false);
    });
    expect(result.current.guidedFlowEnabled).toBe(false);
    expect(result.current.guidedStage).toBe('free');
    expect(result.current.snapshot.phase).toBe('idle');

    unmount();
  });

  it('runs 8-beat BLE latency calibration at 90 BPM, applies median offset, and supports cancel', async () => {
    vi.useFakeTimers();

    const mockBacking: backingTrackSynthModule.BackingTrackSynth = {
      resume: vi.fn().mockResolvedValue(undefined),
      setVolume: vi.fn(),
      setEnabled: vi.fn(),
      scheduleBeat: vi.fn(),
      stopAll: vi.fn(),
      dispose: vi.fn(),
    };
    vi.spyOn(backingTrackSynthModule, 'createBackingTrackSynth').mockReturnValue(
      mockBacking,
    );

    const mockPort: {
      id: string;
      name: string;
      onmidimessage: ((event: { data: Uint8Array; timeStamp: number }) => void) | null;
    } = {
      id: 'usb-cal-test',
      name: 'Test USB Drum',
      onmidimessage: null,
    };
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: vi.fn().mockResolvedValue({
        inputs: new Map([['usb-cal-test', mockPort]]),
        onstatechange: null,
      }),
    });

    const { result, unmount } = renderHook(() => useDrumTrainer());
    await act(async () => {
      await result.current.connectUsb('usb-cal-test');
    });

    // Start an active session so we verify calibration pauses it & stops backing track
    act(() => {
      result.current.startYourTurn();
    });
    expect(result.current.snapshot.phase).toBe('count_in');

    vi.mocked(mockBacking.stopAll).mockClear();

    act(() => {
      result.current.startLatencyCalibration();
    });

    expect(result.current.calibrationState.active).toBe(true);
    expect(result.current.calibrationState.totalBeats).toBe(8);
    expect(result.current.snapshot.phase).toBe('paused');
    expect(mockBacking.stopAll).toHaveBeenCalled();

    // Schedule: beat i fires at Math.round(i * 666.67) ms.
    // Simulate 8 hits (warmup 0..1 + valid 2..7), each +40ms after its beat.
    for (let i = 0; i < 8; i += 1) {
      const beatTime = Math.round(i * 666.67);
      const hitTarget = beatTime + 40;
      const stepMs = hitTarget - performance.now();
      act(() => {
        if (stepMs > 0) {
          vi.advanceTimersByTime(stepMs);
        }
        mockPort.onmidimessage?.({
          data: new Uint8Array([0x99, 38, 100]),
          timeStamp: performance.now(),
        });
      });
    }

    expect(result.current.calibrationState.hitsCount).toBe(8);
    // Calibration hits must NOT be forwarded to engine stats
    expect(result.current.snapshot.stats.extraHits).toBe(0);

    // Advance past 8th beat + 250ms finalize window
    const finalizeAt = Math.round(7 * 666.67) + 250;
    const remaining = finalizeAt - performance.now() + 10;
    act(() => {
      vi.advanceTimersByTime(remaining);
    });

    expect(result.current.calibrationState.active).toBe(false);
    expect(result.current.calibrationState.measuredOffsetMs).toBe(-40);
    expect(result.current.midiConfig.latencyOffsetMs).toBe(-40);
    expect(result.current.calibrationState.statusText).toContain('-40 ms');

    // Insufficient hits (< 3 valid after discarding 2 warmup) keeps offset unchanged
    act(() => {
      result.current.startLatencyCalibration();
      vi.advanceTimersByTime(50);
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 38, 100]),
        timeStamp: performance.now(),
      });
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.calibrationState.active).toBe(false);
    expect(result.current.calibrationState.measuredOffsetMs).toBeNull();
    expect(result.current.midiConfig.latencyOffsetMs).toBe(-40);

    // Cancel clears pending timers and leaves offset untouched
    act(() => {
      result.current.startLatencyCalibration();
      vi.advanceTimersByTime(500);
      result.current.cancelLatencyCalibration();
    });
    expect(result.current.calibrationState.active).toBe(false);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.midiConfig.latencyOffsetMs).toBe(-40);

    unmount();
  });

  it('auto-speeds up by +5% after 2 consecutive >=90% completions and resets streak & badge', async () => {
    vi.useFakeTimers();

    const mockPort: {
      id: string;
      name: string;
      onmidimessage: ((event: { data: Uint8Array; timeStamp: number }) => void) | null;
    } = {
      id: 'usb-speedup-test',
      name: 'Test USB Drum',
      onmidimessage: null,
    };
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: vi.fn().mockResolvedValue({
        inputs: new Map([['usb-speedup-test', mockPort]]),
        onstatechange: null,
      }),
    });

    const { result, unmount } = renderHook(() => useDrumTrainer());
    await act(async () => {
      await result.current.connectUsb('usb-speedup-test');
    });

    act(() => {
      result.current.setGuidedFlowEnabled(false);
      result.current.setAutoSpeedUpEnabled(true);
    });

    const playLesson1To100Pct = () => {
      const notes = [...result.current.activeLesson.notes].sort(
        (a, b) => a.beat - b.beat,
      );
      const scale = result.current.snapshot.tempoScale;
      const beatMs = 60_000 / (result.current.activeLesson.bpm * scale);
      act(() => {
        result.current.startYourTurn();
      });
      const startMs = performance.now();
      for (const note of notes) {
        const targetMs = startMs + (4 + note.beat) * beatMs;
        const delta = Math.max(0, Math.round(targetMs - performance.now()));
        act(() => {
          vi.advanceTimersByTime(delta);
          mockPort.onmidimessage?.({
            data: new Uint8Array([0x99, 38, 100]),
            timeStamp: performance.now(),
          });
        });
      }
      // Advance past totalBeats (16) so engine enters completed
      act(() => {
        vi.advanceTimersByTime(Math.round(4 * beatMs));
      });
    };

    // 1st completion >= 90%: streak becomes 1, no speed-up yet
    playLesson1To100Pct();
    expect(result.current.snapshot.phase).toBe('completed');
    expect(result.current.snapshot.stats.accuracy).toBe(100);
    expect(result.current.snapshot.tempoScale).toBe(1);
    expect(result.current.lastAutoSpeedUpPct).toBeNull();
    expect(result.current.records['lesson-01-snare-ikilik'].consecutiveHighAccuracy).toBe(
      1,
    );

    // 2nd completion >= 90%: bumps tempoScale to 1.05, sets badge 105, resets streak to 0
    playLesson1To100Pct();
    expect(result.current.snapshot.phase).toBe('completed');
    expect(result.current.snapshot.tempoScale).toBe(1.05);
    expect(result.current.lastAutoSpeedUpPct).toBe(105);
    expect(result.current.records['lesson-01-snare-ikilik'].consecutiveHighAccuracy).toBe(
      0,
    );

    // Starting next session clears lastAutoSpeedUpPct
    act(() => {
      result.current.startYourTurn();
    });
    expect(result.current.lastAutoSpeedUpPct).toBeNull();

    unmount();
  });

  it('toggles muted pads, clears on lesson switch, updates gapClickMode, and controls backing track', () => {
    vi.useFakeTimers();
    const mockBacking: backingTrackSynthModule.BackingTrackSynth = {
      resume: vi.fn().mockResolvedValue(undefined),
      setVolume: vi.fn(),
      setEnabled: vi.fn(),
      scheduleBeat: vi.fn(),
      stopAll: vi.fn(),
      dispose: vi.fn(),
    };
    vi.spyOn(backingTrackSynthModule, 'createBackingTrackSynth').mockReturnValue(
      mockBacking,
    );

    const { result, unmount } = renderHook(() => useDrumTrainer());

    expect(result.current.mutedPads).toEqual([]);
    expect(result.current.gapClickMode).toBe('off');
    expect(result.current.backingTrackEnabled).toBe(true);
    expect(result.current.backingTrackVolume).toBe(0.85);

    const customNoAudioLesson: Lesson = {
      id: 'custom-midi-backing-test',
      title: 'MIDI Backing Test',
      description: 'Lesson without audioTrack',
      category: 'Rock',
      difficulty: 1,
      bpm: 100,
      beatsPerMeasure: 4,
      beatUnit: 4,
      totalMeasures: 2,
      notes: [{ id: 'n1', beat: 0, voice: 'kick' }],
    };

    act(() => {
      result.current.createCustomLesson(customNoAudioLesson);
      result.current.toggleMutePad('snare');
      result.current.toggleMutePad('kick');
      result.current.setGapClickMode('3+1');
      result.current.setBackingTrackEnabled(false);
      result.current.setBackingTrackEnabled(true);
      result.current.setBackingTrackVolume(0.8);
    });

    expect(result.current.mutedPads).toEqual(['snare', 'kick']);
    expect(result.current.snapshot.mutedPads).toEqual(['snare', 'kick']);
    expect(result.current.gapClickMode).toBe('3+1');
    expect(result.current.snapshot.gapClickMode).toBe('3+1');
    expect(result.current.backingTrackEnabled).toBe(true);
    expect(result.current.backingTrackVolume).toBe(0.8);
    expect(mockBacking.setEnabled).toHaveBeenCalledWith(true);
    expect(mockBacking.resume).toHaveBeenCalled();
    expect(mockBacking.scheduleBeat).toHaveBeenCalled();
    expect(mockBacking.setVolume).toHaveBeenCalledWith(0.8);

    // Start practice & verify backing resume + scheduleBeat are called on non-count-in beats
    vi.mocked(mockBacking.resume).mockClear();
    vi.mocked(mockBacking.scheduleBeat).mockClear();
    act(() => {
      result.current.startYourTurn();
    });
    expect(mockBacking.resume).toHaveBeenCalled();

    // Advance past 4-beat count-in @ 100 BPM (2400ms) into beat 0
    act(() => {
      vi.advanceTimersByTime(2700);
    });
    expect(mockBacking.scheduleBeat).toHaveBeenCalled();

    // Pause stops backing track
    vi.mocked(mockBacking.stopAll).mockClear();
    act(() => {
      result.current.setPauseMenuOpen(true);
    });
    expect(mockBacking.stopAll).toHaveBeenCalled();

    // Clear muted pads manually
    act(() => {
      result.current.clearMutedPads();
    });
    expect(result.current.mutedPads).toEqual([]);
    expect(result.current.snapshot.mutedPads).toEqual([]);

    // Switching lesson resets mutedPads automatically
    act(() => {
      result.current.toggleMutePad('hihat');
      result.current.selectLesson('lesson-02-snare-dortluk');
    });
    expect(result.current.mutedPads).toEqual([]);
    expect(result.current.snapshot.mutedPads).toEqual([]);

    unmount();
    expect(mockBacking.dispose).toHaveBeenCalled();
  });

  it('creates custom sequencer lessons and tracks/resets practice analytics', () => {
    vi.useFakeTimers();

    const { result, unmount } = renderHook(() => useDrumTrainer());

    const customLesson: Lesson = {
      id: 'custom-seq-1',
      title: 'Benim Grooveum',
      description: '16 adımlık özel ritim',
      category: 'Rock',
      difficulty: 1,
      bpm: 100,
      beatsPerMeasure: 4,
      beatUnit: 4,
      totalMeasures: 1,
      notes: [
        { id: 'n1', beat: 0, voice: 'kick' },
        { id: 'n2', beat: 1, voice: 'snare' },
      ],
    };

    act(() => {
      result.current.createCustomLesson(customLesson);
    });

    expect(result.current.lessons).toHaveLength(34);
    expect(result.current.activeLesson.id).toBe('custom-seq-1');
    expect(result.current.activeLesson.isImported).toBe(true);

    // Run custom lesson to completion to record analytics
    act(() => {
      result.current.setGuidedFlowEnabled(false);
      result.current.startYourTurn();
      // 4-beat count-in + 4 beats @ 100 BPM = 8 * 600ms = 4800ms
      vi.advanceTimersByTime(5200);
    });

    expect(result.current.snapshot.phase).toBe('completed');
    expect(result.current.analytics.totalSessions).toBe(1);
    expect(result.current.analytics.streakDays).toBe(1);
    expect(result.current.analytics.totalPracticeSeconds).toBeGreaterThanOrEqual(1);
    expect(result.current.analytics.perPadStats.kick.miss).toBe(1);
    expect(result.current.analytics.perPadStats.snare.miss).toBe(1);

    act(() => {
      result.current.resetAnalytics();
    });
    expect(result.current.analytics.totalSessions).toBe(0);
    expect(result.current.analytics.streakDays).toBe(0);
    expect(result.current.analytics.totalPracticeSeconds).toBe(0);

    unmount();
  });

  it('supports extended hands-free pause controls (tom1/tom2/tom3/crash) and suppresses all when disabled', async () => {
    vi.useFakeTimers();

    const mockPort: {
      id: string;
      name: string;
      onmidimessage: ((event: { data: Uint8Array; timeStamp: number }) => void) | null;
    } = {
      id: 'usb-hf-pause',
      name: 'Test USB Drum',
      onmidimessage: null,
    };
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: vi.fn().mockResolvedValue({
        inputs: new Map([['usb-hf-pause', mockPort]]),
        onstatechange: null,
      }),
    });

    const { result, unmount } = renderHook(() => useDrumTrainer());
    await act(async () => {
      await result.current.connectUsb('usb-hf-pause');
    });

    expect(result.current.handsFreePauseEnabled).toBe(true);

    act(() => {
      result.current.startYourTurn();
      result.current.setPauseMenuOpen(true);
      vi.advanceTimersByTime(400);
    });
    expect(result.current.pauseMenuOpen).toBe(true);

    // tom1 (note 48) -> -5% tempo
    act(() => {
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 48, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.snapshot.tempoScale).toBe(0.95);
    expect(result.current.pauseMenuOpen).toBe(true);

    // tom2 (note 45) after >=350ms -> +5% tempo
    act(() => {
      vi.advanceTimersByTime(400);
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 45, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.snapshot.tempoScale).toBe(1);
    expect(result.current.pauseMenuOpen).toBe(true);

    // crash (note 49) after >=350ms -> resumes & closes pause menu
    act(() => {
      vi.advanceTimersByTime(400);
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 49, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.pauseMenuOpen).toBe(false);

    // tom3 (note 43) -> advances to next lesson and closes pause menu
    act(() => {
      result.current.setPauseMenuOpen(true);
      vi.advanceTimersByTime(400);
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 43, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.activeLesson.id).toBe('lesson-02-snare-dortluk');
    expect(result.current.pauseMenuOpen).toBe(false);

    // Disable handsFreePauseEnabled -> all pause shortcuts AND direct triggerHandsFreeAction suppressed
    act(() => {
      result.current.setHandsFreePauseEnabled(false);
      result.current.startYourTurn();
      result.current.setPauseMenuOpen(true);
      vi.advanceTimersByTime(400);
      for (const note of [38, 36, 48, 45, 43, 49]) {
        mockPort.onmidimessage?.({
          data: new Uint8Array([0x99, note, 100]),
          timeStamp: performance.now(),
        });
        vi.advanceTimersByTime(400);
      }
      result.current.triggerHandsFreeAction('continue');
      result.current.triggerHandsFreeAction('replay');
    });
    expect(result.current.handsFreePauseEnabled).toBe(false);
    expect(result.current.pauseMenuOpen).toBe(true);
    expect(result.current.snapshot.phase).toBe('paused');
    expect(result.current.snapshot.tempoScale).toBe(1);
    expect(result.current.activeLesson.id).toBe('lesson-02-snare-dortluk');

    unmount();
  });

  it('cancels active latency calibration on selectLesson, startPractice, setGuidedFlowEnabled, resetMidiDefaults, and pause resume', async () => {
    vi.useFakeTimers();

    const mockPort: {
      id: string;
      name: string;
      onmidimessage: ((event: { data: Uint8Array; timeStamp: number }) => void) | null;
    } = {
      id: 'usb-cal-cancel',
      name: 'Test USB Drum',
      onmidimessage: null,
    };
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: vi.fn().mockResolvedValue({
        inputs: new Map([['usb-cal-cancel', mockPort]]),
        onstatechange: null,
      }),
    });

    const { result, unmount } = renderHook(() => useDrumTrainer());
    await act(async () => {
      await result.current.connectUsb('usb-cal-cancel');
    });

    // 1. selectLesson cancels active calibration & timers
    act(() => {
      result.current.startLatencyCalibration();
    });
    expect(result.current.calibrationState.active).toBe(true);
    act(() => {
      result.current.selectLesson('lesson-02-snare-dortluk');
      vi.advanceTimersByTime(5500);
    });
    expect(result.current.calibrationState.active).toBe(false);
    expect(result.current.midiConfig.latencyOffsetMs).toBe(0);

    // 2. startPractice cancels active calibration so user hits reach PracticeEngine
    act(() => {
      result.current.startLatencyCalibration();
    });
    expect(result.current.calibrationState.active).toBe(true);
    act(() => {
      result.current.startPractice(false);
    });
    expect(result.current.calibrationState.active).toBe(false);
    act(() => {
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 36, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.snapshot.stats.extraHits).toBe(1);

    // 3. setGuidedFlowEnabled, resetMidiDefaults, and setPauseMenuOpen(false) cancel active calibration
    act(() => {
      result.current.startLatencyCalibration();
      result.current.setGuidedFlowEnabled(false);
    });
    expect(result.current.calibrationState.active).toBe(false);

    act(() => {
      result.current.startLatencyCalibration();
      result.current.resetMidiDefaults();
    });
    expect(result.current.calibrationState.active).toBe(false);

    act(() => {
      result.current.startYourTurn();
      result.current.startLatencyCalibration();
      result.current.setPauseMenuOpen(false);
    });
    expect(result.current.calibrationState.active).toBe(false);

    unmount();
  });

  it('auto-pauses active playback when overlay modal opens, blocks Space/keyboard shortcuts, and excludes paused idle time from analytics', () => {
    vi.useFakeTimers();
    const mockBacking: backingTrackSynthModule.BackingTrackSynth = {
      resume: vi.fn().mockResolvedValue(undefined),
      setVolume: vi.fn(),
      setEnabled: vi.fn(),
      scheduleBeat: vi.fn(),
      stopAll: vi.fn(),
      dispose: vi.fn(),
    };
    vi.spyOn(backingTrackSynthModule, 'createBackingTrackSynth').mockReturnValue(
      mockBacking,
    );

    const { result, unmount } = renderHook(() => useDrumTrainer());

    const shortLesson: Lesson = {
      id: 'custom-pause-clock',
      title: 'Kısa Test',
      description: 'Clock exclusion test',
      category: 'Rock',
      difficulty: 1,
      bpm: 100,
      beatsPerMeasure: 4,
      beatUnit: 4,
      totalMeasures: 1,
      notes: [{ id: 'n1', beat: 0, voice: 'kick' }],
    };

    act(() => {
      result.current.setGuidedFlowEnabled(false);
      result.current.createCustomLesson(shortLesson);
      result.current.startYourTurn();
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.snapshot.phase).toBe('count_in');

    // Opening overlay modal pauses playback and stops backing track
    vi.mocked(mockBacking.stopAll).mockClear();
    act(() => {
      result.current.setOverlayModalOpen(true);
    });
    expect(result.current.snapshot.phase).toBe('paused');
    expect(mockBacking.stopAll).toHaveBeenCalled();

    // Keyboard Space while overlay is open does NOT call preventDefault or trigger kick
    const spaceEvt = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
    act(() => {
      window.dispatchEvent(spaceEvt);
    });
    expect(spaceEvt.defaultPrevented).toBe(false);
    expect(result.current.padGlows.kick.intensity).toBe(0);

    // Stay paused for 120 seconds, then close overlay and resume via togglePause
    act(() => {
      vi.advanceTimersByTime(120_000);
      result.current.setOverlayModalOpen(false);
      result.current.togglePause();
    });
    expect(result.current.snapshot.phase).toBe('count_in');

    // Also verify Space inside pauseMenuOpen does not fire kick or preventDefault
    act(() => {
      result.current.setPauseMenuOpen(true);
    });
    const pauseSpaceEvt = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
    act(() => {
      window.dispatchEvent(pauseSpaceEvt);
    });
    expect(pauseSpaceEvt.defaultPrevented).toBe(false);
    expect(result.current.padGlows.kick.intensity).toBe(0);

    // Pause another 60s, then resume and finish remaining ~2.8s of the 4.8s song
    act(() => {
      vi.advanceTimersByTime(60_000);
      result.current.setPauseMenuOpen(false);
      vi.advanceTimersByTime(3200);
    });

    expect(result.current.snapshot.phase).toBe('completed');
    expect(result.current.analytics.totalSessions).toBe(1);
    // Active play was ~5.2s (2.0s + 3.2s), NOT 185s (which includes 180s paused time)
    expect(result.current.analytics.totalPracticeSeconds).toBeLessThan(15);
    expect(result.current.analytics.totalPracticeSeconds).toBeGreaterThanOrEqual(4);

    unmount();
  });

  it('shares one AudioContext between drumSynth and backingTrackSynth without double-closing on unmount', () => {
    const createBackingSpy = vi.spyOn(backingTrackSynthModule, 'createBackingTrackSynth');
    const createdContexts: Array<{ close: ReturnType<typeof vi.fn> }> = [];
    const BaseAudioContext = globalThis.AudioContext;
    class TrackingAudioContext extends BaseAudioContext {
      constructor() {
        super();
        createdContexts.push(this as unknown as { close: ReturnType<typeof vi.fn> });
      }
    }
    vi.stubGlobal('AudioContext', TrackingAudioContext);

    const { result, unmount } = renderHook(() => useDrumTrainer());

    expect(createBackingSpy).toHaveBeenCalledWith(expect.any(Function), {
      ownsContext: false,
    });

    // Trigger both drum and backing audio; both must share the single created AudioContext
    act(() => {
      result.current.triggerVirtualPad('snare', 100, 'touch');
      result.current.setBackingTrackEnabled(true);
    });

    expect(createdContexts).toHaveLength(1);

    unmount();
    expect(createdContexts[0].close).toHaveBeenCalledTimes(1);
  });

  it('supports LESSON_SECTIONS, selectSection, advanceToNextSection, skipToPlay, and persists completedSections', () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() => useDrumTrainer());

    expect(LESSON_SECTIONS.map((s) => s.id)).toEqual([
      'watch_try',
      'groove_grid',
      'read_play',
      'perform',
    ]);
    expect(result.current.activeSection).toBe('watch_try');
    expect(result.current.completedSections).toEqual([]);

    // 1. skipToPlay from intro transitions straight to play
    act(() => {
      result.current.skipToPlay();
    });
    expect(result.current.guidedStage).toBe('play');
    expect(result.current.snapshot.isDemo).toBe(false);
    expect(result.current.snapshot.phase).toBe('count_in');

    // 2. selectSection('watch_try', { autoStart: false }) sets 0.85 tempoScale & 2-measure loop
    act(() => {
      result.current.selectSection('watch_try', { autoStart: false });
    });
    expect(result.current.activeSection).toBe('watch_try');
    expect(result.current.visualMode).toBe('grid');
    expect(result.current.snapshot.tempoScale).toBe(0.85);
    expect(result.current.snapshot.loopRange).toEqual({
      enabled: true,
      startMeasure: 1,
      endMeasure: 2,
    });

    // 3. selectSection('watch_try') starts watch demo, and skipToPlay skips watch -> play
    act(() => {
      result.current.selectSection('watch_try');
    });
    expect(result.current.guidedStage).toBe('watch');
    expect(result.current.snapshot.isDemo).toBe(true);

    act(() => {
      result.current.skipToPlay();
    });
    expect(result.current.guidedStage).toBe('play');
    expect(result.current.snapshot.isDemo).toBe(false);

    // 4. selectSection('read_play') switches visualMode to 'staff', tempoScale to 1.0, clears loop
    act(() => {
      result.current.selectSection('read_play');
    });
    expect(result.current.activeSection).toBe('read_play');
    expect(result.current.visualMode).toBe('staff');
    expect(result.current.snapshot.tempoScale).toBe(1.0);
    expect(result.current.snapshot.loopRange.enabled).toBe(false);
    expect(result.current.snapshot.isDemo).toBe(false);

    // Completing play records 'read_play' in completedSections
    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    expect(result.current.snapshot.phase).toBe('completed');
    expect(result.current.completedSections).toEqual(['read_play']);
    expect(result.current.records[result.current.activeLesson.id].completedSections).toEqual([
      'read_play',
    ]);

    // 5. advanceToNextSection steps watch_try -> groove_grid -> read_play -> perform -> false
    act(() => {
      result.current.selectSection('watch_try', { autoStart: false });
    });
    let stepped = false;
    act(() => {
      stepped = result.current.advanceToNextSection();
    });
    expect(stepped).toBe(true);
    expect(result.current.activeSection).toBe('groove_grid');
    expect(result.current.visualMode).toBe('grid');
    expect(result.current.snapshot.tempoScale).toBe(0.9);

    act(() => {
      stepped = result.current.advanceToNextSection();
    });
    expect(stepped).toBe(true);
    expect(result.current.activeSection).toBe('read_play');
    expect(result.current.visualMode).toBe('staff');
    expect(result.current.snapshot.tempoScale).toBe(1.0);

    act(() => {
      stepped = result.current.advanceToNextSection();
    });
    expect(stepped).toBe(true);
    expect(result.current.activeSection).toBe('perform');
    expect(result.current.visualMode).toBe('grid');
    expect(result.current.snapshot.tempoScale).toBe(1.0);

    act(() => {
      stepped = result.current.advanceToNextSection();
    });
    expect(stepped).toBe(false);
    expect(result.current.activeSection).toBe('perform');

    unmount();
  });

  it('attaches real ./music/*.mp3 audioTracks to all 27 lessons and 6 songs, suppresses synthetic backing, and syncs AudioTrackPlayer', () => {
    vi.useFakeTimers();

    expect(BUILT_IN_LESSONS).toHaveLength(27);
    expect(BUILT_IN_SONGS).toHaveLength(6);
    for (const lesson of [...BUILT_IN_LESSONS, ...BUILT_IN_SONGS]) {
      expect(lesson.audioTrack).toBeDefined();
      expect(lesson.audioTrack?.url).toMatch(/^\.\/music\/.+\.mp3$/);
      expect(lesson.audioTrack?.trackBpm).toBeGreaterThan(0);
    }

    const mockBacking: backingTrackSynthModule.BackingTrackSynth = {
      resume: vi.fn().mockResolvedValue(undefined),
      setVolume: vi.fn(),
      setEnabled: vi.fn(),
      scheduleBeat: vi.fn(),
      stopAll: vi.fn(),
      dispose: vi.fn(),
    };
    vi.spyOn(backingTrackSynthModule, 'createBackingTrackSynth').mockReturnValue(
      mockBacking,
    );

    let playingState = false;
    const mockTrackPlayer: audioTrackPlayerModule.AudioTrackPlayer = {
      load: vi.fn(),
      unlock: vi.fn(),
      setVolume: vi.fn(),
      setEnabled: vi.fn(),
      setPlaybackRate: vi.fn(),
      playFromBeat: vi.fn(() => {
        playingState = true;
      }),
      syncToBeat: vi.fn(),
      pause: vi.fn(() => {
        playingState = false;
      }),
      stop: vi.fn(() => {
        playingState = false;
      }),
      isPlaying: vi.fn(() => playingState),
      dispose: vi.fn(),
    };
    vi.spyOn(audioTrackPlayerModule, 'createAudioTrackPlayer').mockReturnValue(
      mockTrackPlayer,
    );

    const { result, unmount } = renderHook(() => useDrumTrainer());

    expect(mockTrackPlayer.load).toHaveBeenCalledWith(
      BUILT_IN_LESSONS[0].audioTrack!.url,
    );

    // Toggling backingTrackEnabled on an audioTrack lesson must NOT fire synthetic backing
    act(() => {
      result.current.setBackingTrackEnabled(true);
    });
    expect(mockBacking.scheduleBeat).not.toHaveBeenCalled();

    // Select a song with audioTrack and start practice
    act(() => {
      result.current.selectLesson('song-01-garage-drive');
      result.current.startYourTurn();
    });

    // Advance past 4-beat count-in @ 120 BPM (2000ms) into playing
    act(() => {
      vi.advanceTimersByTime(2200);
    });
    expect(result.current.snapshot.phase).toBe('playing');
    expect(mockTrackPlayer.playFromBeat).toHaveBeenCalledWith(
      expect.objectContaining({
        url: './music/big-rock.mp3',
        lessonBpm: 120,
        trackBpm: 130,
      }),
    );
    expect(mockBacking.scheduleBeat).not.toHaveBeenCalled();

    // Pause pauses AudioTrackPlayer
    vi.mocked(mockTrackPlayer.pause).mockClear();
    act(() => {
      result.current.setPauseMenuOpen(true);
    });
    expect(result.current.snapshot.phase).toBe('paused');
    expect(mockTrackPlayer.pause).toHaveBeenCalled();

    // Resume resumes AudioTrackPlayer
    vi.mocked(mockTrackPlayer.playFromBeat).mockClear();
    act(() => {
      result.current.setPauseMenuOpen(false);
    });
    expect(result.current.snapshot.phase).toBe('playing');
    expect(mockTrackPlayer.playFromBeat).toHaveBeenCalled();

    // Wait Mode pause pauses AudioTrackPlayer
    vi.mocked(mockTrackPlayer.pause).mockClear();
    act(() => {
      result.current.setWaitMode(true);
      vi.advanceTimersByTime(600);
    });
    if (result.current.snapshot.phase === 'waiting') {
      expect(mockTrackPlayer.pause).toHaveBeenCalled();
    }

    unmount();
    expect(mockTrackPlayer.dispose).toHaveBeenCalled();
  });

  it('imports custom MP3 via importAudioTrack as ephemeral 16-measure song and revokes blob URL cleanly', () => {
    const origCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const origRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const createObjectURLSpy = vi
      .fn()
      .mockReturnValue('blob:http://localhost/custom-track-1');
    const revokeObjectURLSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURLSpy,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURLSpy,
    });

    try {
      const { result, unmount } = renderHook(() => useDrumTrainer());

      const file = new File([new Uint8Array([0x49, 0x44, 0x33])], 'My_Rock-Track.mp3', {
        type: 'audio/mpeg',
      });

      let imported!: Lesson;
      act(() => {
        imported = result.current.importAudioTrack(file, 118);
      });

      expect(createObjectURLSpy).toHaveBeenCalledWith(file);
      expect(imported.isSong).toBe(true);
      expect(imported.isImported).toBe(true);
      expect(imported.genre).toBe('Özel MP3');
      expect(imported.bpm).toBe(118);
      expect(imported.totalMeasures).toBe(16);
      expect(imported.audioTrack).toEqual({
        url: 'blob:http://localhost/custom-track-1',
        trackBpm: 118,
        title: 'My Rock Track',
        artist: 'Kendi MP3 Dosyan',
        isCustomUpload: true,
      });
      expect(result.current.activeLesson.id).toBe(imported.id);
      expect(result.current.lessons.some((l) => l.id === imported.id)).toBe(true);

      // Ephemeral blob URL must NOT be persisted to localStorage
      expect(localStorage.getItem(STORAGE_KEYS.IMPORTED_LESSONS)).toBeNull();

      // Removing the custom audio song revokes its blob URL and restores Lesson 1
      act(() => {
        result.current.removeImportedLesson(imported.id);
      });
      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:http://localhost/custom-track-1');
      expect(result.current.activeLesson.id).toBe(BUILT_IN_LESSONS[0].id);
      expect(result.current.lessons.some((l) => l.id === imported.id)).toBe(false);

      unmount();
    } finally {
      if (origCreateObjectURL) {
        Object.defineProperty(URL, 'createObjectURL', origCreateObjectURL);
      } else {
        delete (URL as unknown as Record<string, unknown>).createObjectURL;
      }
      if (origRevokeObjectURL) {
        Object.defineProperty(URL, 'revokeObjectURL', origRevokeObjectURL);
      } else {
        delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
      }
    }
  });

  it('calls playFromBeat only once on phase entry when audio.play() rejects and does not retry at 60fps', async () => {
    vi.useFakeTimers();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const rejectAudio = {
      src: '',
      preload: 'auto',
      loop: true,
      volume: 0.85,
      playbackRate: 1,
      preservesPitch: true,
      muted: false,
      currentTime: 0,
      duration: 120,
      paused: true,
      play: vi.fn(() => Promise.reject(new Error('NotAllowedError'))),
      pause: vi.fn(),
      removeAttribute: vi.fn(),
    } as unknown as HTMLAudioElement;

    const realRejectPlayer = audioTrackPlayerModule.createAudioTrackPlayer(
      () => rejectAudio,
    );
    const playFromBeatSpy = vi.spyOn(realRejectPlayer, 'playFromBeat');
    const syncToBeatSpy = vi.spyOn(realRejectPlayer, 'syncToBeat');
    vi.spyOn(audioTrackPlayerModule, 'createAudioTrackPlayer').mockReturnValue(
      realRejectPlayer,
    );

    const { result, unmount } = renderHook(() => useDrumTrainer());
    try {
      act(() => {
        result.current.selectLesson('song-01-garage-drive');
        result.current.startYourTurn();
      });

      // Advance past 4-beat count-in @ 120 BPM (2000ms) and run ~30 RAF frames (~500ms) in 'playing'
      await act(async () => {
        vi.advanceTimersByTime(2500);
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(result.current.snapshot.phase).toBe('playing');
      expect(realRejectPlayer.isPlaying()).toBe(false);
      expect(playFromBeatSpy).toHaveBeenCalledTimes(1);
      expect(syncToBeatSpy).toHaveBeenCalled();
      const playerWarnings = warnSpy.mock.calls.filter(
        ([msg]) => typeof msg === 'string' && msg.includes('AudioTrackPlayer'),
      );
      expect(playerWarnings).toHaveLength(1);
    } finally {
      unmount();
      warnSpy.mockRestore();
    }
  });
});
