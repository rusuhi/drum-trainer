import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { BleClient } from '@capacitor-community/bluetooth-le';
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
});
