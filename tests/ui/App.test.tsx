import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Capacitor } from '@capacitor/core';
import { App } from '../../src/App';
import { MidiSetupModal } from '../../src/components/MidiSetupModal';
import { SessionSummaryModal } from '../../src/components/SessionSummaryModal';
import { BUILT_IN_LESSONS } from '../../src/lessons/builtInLessons';
import { createDefaultMidiConfig } from '../../src/midi/midiMapper';
import type { PracticeStats } from '../../src/types/drum';

class StubAudioContext {
  currentTime = 0;
  sampleRate = 44100;
  state: AudioContextState = 'running';
  destination = {} as AudioDestinationNode;

  resume = vi.fn().mockResolvedValue(undefined);
  close = vi.fn().mockResolvedValue(undefined);

  createGain = vi.fn(() => ({
    gain: {
      value: 0.8,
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

  createBuffer = vi.fn((channels: number, length: number) => ({
    numberOfChannels: channels,
    length,
    getChannelData: () => new Float32Array(length),
  }));

  createBufferSource = vi.fn(() => ({
    buffer: null as AudioBuffer | null,
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }));
}

describe('CSD15 Drum Trainer UI', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'AudioContext', {
      writable: true,
      configurable: true,
      value: StubAudioContext,
    });

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => null,
    );
  });

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders TopHud, WaterfallCanvas by default, and all 9 CSD15 drum pads', () => {
    render(<App />);

    expect(screen.getByTestId('midi-setup-btn')).toHaveTextContent(/BLE \/ USB \/ Sanal Kit/i);
    expect(screen.getByTestId('lesson-library-btn')).toHaveTextContent(
      BUILT_IN_LESSONS[0].title,
    );
    expect(screen.getByTestId('hud-accuracy')).toHaveTextContent('100%');
    expect(screen.getByTestId('hud-combo')).toHaveTextContent('x0');

    expect(screen.getByTestId('waterfall-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('staff-canvas')).not.toBeInTheDocument();

    const padIds = [
      'hihat',
      'hihat_pedal',
      'crash',
      'snare',
      'tom1',
      'kick',
      'tom2',
      'tom3',
      'ride',
    ] as const;

    for (const padId of padIds) {
      const padEl = screen.getByTestId(`pad-${padId}`);
      expect(padEl).toBeInTheDocument();
      expect(padEl).toHaveAttribute('data-active', 'false');
    }
  });

  it('switches cleanly between Şelale (Waterfall) and Nota (Staff) modes', () => {
    render(<App />);

    expect(screen.getByTestId('waterfall-canvas')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('mode-staff'));
    expect(screen.getByTestId('staff-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('waterfall-canvas')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('mode-waterfall'));
    expect(screen.getByTestId('waterfall-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('staff-canvas')).not.toBeInTheDocument();
  });

  it('lights up virtual pads when tapped via pointerDown', () => {
    render(<App />);

    const snarePad = screen.getByTestId('pad-snare');
    expect(snarePad).toHaveAttribute('data-active', 'false');

    fireEvent.pointerDown(snarePad);
    expect(screen.getByTestId('pad-snare')).toHaveAttribute('data-active', 'true');

    const hihatOpenZone = screen.getByTestId('pad-hihat-open');
    fireEvent.pointerDown(hihatOpenZone);
    expect(screen.getByTestId('pad-hihat')).toHaveAttribute('data-active', 'true');
  });

  it('opens LessonLibraryModal with all 10 built-in lessons, .mid input, and lesson selection', () => {
    render(<App />);

    fireEvent.click(screen.getByTestId('lesson-library-btn'));
    const modal = screen.getByTestId('lesson-library-modal');
    expect(modal).toBeInTheDocument();

    for (const lesson of BUILT_IN_LESSONS) {
      expect(screen.getByTestId(`lesson-card-${lesson.id}`)).toBeInTheDocument();
    }

    const fileInput = screen.getByTestId('midi-file-input');
    expect(fileInput).toHaveAttribute('accept', '.mid,.midi');

    fireEvent.click(screen.getByTestId(`lesson-card-${BUILT_IN_LESSONS[1].id}`));
    expect(screen.queryByTestId('lesson-library-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('lesson-library-btn')).toHaveTextContent(
      BUILT_IN_LESSONS[1].title,
    );
  });

  it('opens MidiSetupModal with BLE/USB controls, MIDI Learn, CC #4, Latency, and 15-row Raw Monitor', () => {
    render(<App />);

    fireEvent.click(screen.getByTestId('midi-setup-btn'));
    expect(screen.getByTestId('midi-setup-modal')).toBeInTheDocument();

    expect(screen.getByText('BLE-MIDI Bağlan')).toBeInTheDocument();
    expect(screen.getByText('Tüm Bluetooth Cihazlarını Tara')).toBeInTheDocument();
    expect(screen.getByLabelText('USB MIDI Port Seçici')).toBeInTheDocument();
    expect(screen.getByTestId('midi-unsupported-banner')).toBeInTheDocument();

    const voices = [
      'hihat_closed',
      'hihat_open',
      'hihat_pedal',
      'snare',
      'snare_rim',
      'kick',
      'tom1',
      'tom2',
      'tom3',
      'crash',
      'ride',
    ];
    for (const v of voices) {
      expect(screen.getByTestId(`midi-learn-${v}`)).toBeInTheDocument();
    }

    fireEvent.click(screen.getByTestId('midi-learn-snare'));
    expect(screen.getByTestId('midi-learn-snare')).toHaveTextContent(
      /Pede vurun/i,
    );

    expect(screen.getByLabelText('Hi-Hat CC4 Eşiği')).toBeInTheDocument();
    expect(screen.getByLabelText('Gecikme Telafisi ms')).toBeInTheDocument();
    expect(screen.getByTestId('raw-midi-monitor')).toBeInTheDocument();
  });

  it('renders SessionSummaryModal with accuracy, breakdown, per-pad bars, and replay/next buttons', () => {
    const onReplay = vi.fn();
    const onNextLesson = vi.fn();
    const onClose = vi.fn();

    const stats: PracticeStats = {
      score: 1450,
      combo: 0,
      maxCombo: 18,
      accuracy: 92,
      counts: {
        perfect: 14,
        good: 4,
        early: 1,
        late: 1,
        miss: 0,
      },
      extraHits: 1,
      perPad: {
        hihat: { hit: 10, total: 10 },
        hihat_pedal: { hit: 0, total: 0 },
        crash: { hit: 0, total: 0 },
        snare: { hit: 5, total: 5 },
        tom1: { hit: 0, total: 0 },
        kick: { hit: 5, total: 5 },
        tom2: { hit: 0, total: 0 },
        tom3: { hit: 0, total: 0 },
        ride: { hit: 0, total: 0 },
      },
    };

    render(
      <SessionSummaryModal
        open={true}
        onClose={onClose}
        lesson={BUILT_IN_LESSONS[0]}
        stats={stats}
        hasNextLesson={true}
        onReplay={onReplay}
        onNextLesson={onNextLesson}
      />,
    );

    expect(screen.getByTestId('session-summary-modal')).toBeInTheDocument();
    expect(screen.getByText('%92')).toBeInTheDocument();
    expect(screen.getByText('1450')).toBeInTheDocument();
    expect(screen.getByText('x18')).toBeInTheDocument();
    expect(screen.getByText('Mükemmel')).toBeInTheDocument();
    expect(screen.getByText('Kaçtı')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Tekrar Çal'));
    expect(onReplay).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Sonraki Ders'));
    expect(onNextLesson).toHaveBeenCalledTimes(1);
  });

  it('displays "—" in SessionSummaryModal when 0 notes were judged', () => {
    const emptyStats: PracticeStats = {
      score: 0,
      combo: 0,
      maxCombo: 0,
      accuracy: 100,
      counts: {
        perfect: 0,
        good: 0,
        early: 0,
        late: 0,
        miss: 0,
      },
      extraHits: 0,
      perPad: {
        hihat: { hit: 0, total: 0 },
        hihat_pedal: { hit: 0, total: 0 },
        crash: { hit: 0, total: 0 },
        snare: { hit: 0, total: 0 },
        tom1: { hit: 0, total: 0 },
        kick: { hit: 0, total: 0 },
        tom2: { hit: 0, total: 0 },
        tom3: { hit: 0, total: 0 },
        ride: { hit: 0, total: 0 },
      },
    };

    render(
      <SessionSummaryModal
        open={true}
        onClose={vi.fn()}
        lesson={BUILT_IN_LESSONS[0]}
        stats={emptyStats}
        hasNextLesson={false}
        onReplay={vi.fn()}
        onNextLesson={vi.fn()}
      />,
    );

    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText('%100')).not.toBeInTheDocument();
  });

  it('handles rejected connectBle promise in MidiSetupModal without unhandled rejection', async () => {
    const onConnectBle = vi
      .fn()
      .mockRejectedValue(new Error('Kullanıcı seçimi iptal etti'));
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(
      <MidiSetupModal
        open={true}
        onClose={vi.fn()}
        midiConfig={createDefaultMidiConfig()}
        bleStatus={{
          kind: 'ble',
          state: 'disconnected',
          deviceName: null,
          error: null,
          supported: true,
        }}
        usbStatus={{
          kind: 'usb',
          state: 'disconnected',
          deviceName: null,
          error: null,
          supported: true,
        }}
        usbPorts={[]}
        rawMonitor={[]}
        learningVoice={null}
        onConnectBle={onConnectBle}
        onDisconnectBle={vi.fn().mockResolvedValue(undefined)}
        onConnectUsb={vi.fn().mockResolvedValue(undefined)}
        onDisconnectUsb={vi.fn().mockResolvedValue(undefined)}
        onStartMidiLearn={vi.fn()}
        onCancelMidiLearn={vi.fn()}
        onUpdateConfig={vi.fn()}
        onResetDefaults={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByText('BLE-MIDI Bağlan'));
    expect(onConnectBle).toHaveBeenCalledTimes(1);

    await Promise.resolve();
    await Promise.resolve();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('hides unsupported browser banner and shows Android Native BLE-MIDI badge on native Capacitor platform', () => {
    const nativeSpy = vi
      .spyOn(Capacitor, 'isNativePlatform')
      .mockReturnValue(true);

    render(
      <MidiSetupModal
        open={true}
        onClose={vi.fn()}
        midiConfig={createDefaultMidiConfig()}
        bleStatus={{
          kind: 'ble',
          state: 'disconnected',
          deviceName: null,
          error: null,
          supported: true,
        }}
        usbStatus={{
          kind: 'usb',
          state: 'disconnected',
          deviceName: null,
          error: null,
          supported: false,
        }}
        usbPorts={[]}
        rawMonitor={[]}
        learningVoice={null}
        onConnectBle={vi.fn().mockResolvedValue(undefined)}
        onDisconnectBle={vi.fn().mockResolvedValue(undefined)}
        onConnectUsb={vi.fn().mockResolvedValue(undefined)}
        onDisconnectUsb={vi.fn().mockResolvedValue(undefined)}
        onStartMidiLearn={vi.fn()}
        onCancelMidiLearn={vi.fn()}
        onUpdateConfig={vi.fn()}
        onResetDefaults={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('midi-unsupported-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('android-native-ble-badge')).toHaveTextContent(
      'Android Native BLE-MIDI',
    );
    expect(screen.getByTestId('android-native-ble-hint')).toBeInTheDocument();

    nativeSpy.mockRestore();
  });
});
