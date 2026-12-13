import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { BleClient } from '@capacitor-community/bluetooth-le';
import * as drumSynthModule from '../../src/audio/drumSynth';
import { useDrumTrainer } from '../../src/hooks/useDrumTrainer';
import { useWakeLock } from '../../src/hooks/useWakeLock';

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

  it('initializes with 10 built-in lessons, triggers virtual pad glows, and chokes open hi-hat on pedal', () => {
    const { result, unmount } = renderHook(() => useDrumTrainer());

    expect(result.current.lessons).toHaveLength(10);
    expect(result.current.activeLesson.id).toBe('lesson-01-temel-koordinasyon');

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
      result.current.selectLesson('lesson-03-hihat-acik-kapali');
    });

    expect(result.current.visualMode).toBe('staff');
    expect(result.current.snapshot.tempoScale).toBe(0.8);
    expect(result.current.snapshot.waitMode).toBe(true);
    expect(result.current.midiConfig.latencyOffsetMs).toBe(-25);
    expect(result.current.midiConfig.relaxedHiHatScoring).toBe(true);
    expect(result.current.activeLesson.id).toBe('lesson-03-hihat-acik-kapali');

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

    // AudioContext.resume() must have been invoked synchronously before BleClient.initialize resolves
    expect(mockAudioResume).toHaveBeenCalledTimes(1);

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
    // Advance past 4-beat count-in + first note at beat 0 (at 65 BPM: 4 * 923ms = ~3700ms)
    act(() => {
      vi.advanceTimersByTime(4200);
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

    // Canonical intro order for Lesson 1: ['snare', 'kick']
    expect(result.current.guidedFlowEnabled).toBe(true);
    expect(result.current.guidedStage).toBe('intro');
    expect(result.current.activeLessonPadIds).toEqual(['snare', 'kick']);
    expect(result.current.introStepIndex).toBe(0);
    expect(result.current.introTotalSteps).toBe(2);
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

    // Finish 550ms timer -> advances to 'kick'
    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(result.current.introStepIndex).toBe(1);
    expect(result.current.introTargetPad).toBe('kick');
    expect(result.current.introConfirmedPad).toBeNull();

    // Confirm 'kick' -> 550ms -> intro ready (introTargetPad=null)
    act(() => {
      mockPort.onmidimessage?.({
        data: new Uint8Array([0x99, 36, 100]),
        timeStamp: performance.now(),
      });
    });
    expect(result.current.introConfirmedPad).toBe('kick');
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.introStepIndex).toBe(2);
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

    // Advance through full Lesson 1 demo (20 beats @ 65 BPM ≈ 18,462ms)
    act(() => {
      vi.advanceTimersByTime(20_000);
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
      vi.advanceTimersByTime(20_000);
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
    expect(result.current.activeLesson.id).toBe('lesson-01-temel-koordinasyon');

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
      vi.advanceTimersByTime(20_000);
    });
    expect(result.current.guidedStage).toBe('summary');

    // Trigger 'continue' after >350ms -> advances to Lesson 2
    act(() => {
      vi.advanceTimersByTime(400);
      result.current.triggerHandsFreeAction('continue');
    });
    expect(result.current.activeLesson.id).toBe('lesson-02-ilk-rock-groove');
    expect(result.current.guidedStage).toBe('intro');
    expect(result.current.activeLessonPadIds).toEqual(['snare', 'kick', 'hihat']);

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
});
