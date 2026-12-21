import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Capacitor } from '@capacitor/core';
import { App } from '../../src/App';
import { Csd15DrumKit } from '../../src/components/Csd15DrumKit';
import { MidiSetupModal } from '../../src/components/MidiSetupModal';
import { NotationOverlayBadges } from '../../src/components/notationHelpers';
import { SessionSummaryModal } from '../../src/components/SessionSummaryModal';
import { SideDrawer } from '../../src/components/SideDrawer';
import { StepSequencerModal } from '../../src/components/StepSequencerModal';
import { BUILT_IN_LESSONS } from '../../src/lessons/builtInLessons';
import { createDefaultMidiConfig } from '../../src/midi/midiMapper';
import { saveLessonRecord } from '../../src/storage/persistence';
import type {
  KitPadId,
  PadGlowState,
  PracticeSnapshot,
  PracticeStats,
} from '../../src/types/drum';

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

function createEmptyGlows(): Record<KitPadId, PadGlowState> {
  const entry = (): PadGlowState => ({ intensity: 0, lastHitMs: 0 });
  return {
    hihat: entry(),
    hihat_pedal: entry(),
    crash: entry(),
    snare: entry(),
    tom1: entry(),
    kick: entry(),
    tom2: entry(),
    tom3: entry(),
    ride: entry(),
  };
}

describe('CSD15 Drum Trainer v2 UI', () => {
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
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('renders MinimalTopBar, RhythmGridCanvas by default, and all 9 CSD15 drum pads', () => {
    render(<App initialScreen="practice" />);

    expect(screen.getByTestId('pause-menu-btn')).toBeInTheDocument();
    expect(screen.getByTestId('topbar-lesson-title')).toHaveTextContent(
      BUILT_IN_LESSONS[0].title,
    );
    expect(screen.getByTestId('guided-stage-pill')).toHaveTextContent(
      'Enstrümanları Tanı',
    );
    expect(screen.getByTestId('midi-setup-btn')).toHaveTextContent(/Kit \/ MIDI/i);
    expect(screen.getByTestId('topbar-tempo-btn')).toHaveTextContent(/55 BPM/i);
    expect(screen.getByTestId('lesson-library-btn')).toBeInTheDocument();
    expect(screen.getByTestId('hud-accuracy')).toHaveTextContent('100%');
    expect(screen.getByTestId('hud-combo')).toHaveTextContent('x0');

    expect(screen.getByTestId('grid-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('staff-canvas')).not.toBeInTheDocument();
    expect(screen.queryByTestId('waterfall-canvas')).not.toBeInTheDocument();

    const padIds: KitPadId[] = [
      'hihat',
      'hihat_pedal',
      'crash',
      'snare',
      'tom1',
      'kick',
      'tom2',
      'tom3',
      'ride',
    ];

    for (const padId of padIds) {
      const padEl = screen.getByTestId(`pad-${padId}`);
      expect(padEl).toBeInTheDocument();
      expect(padEl).toHaveAttribute('data-active', 'false');
    }

    expect(screen.getByTestId('pad-snare')).toHaveAttribute('data-lesson-active', 'true');
    expect(screen.getByTestId('pad-kick')).toHaveAttribute('data-lesson-active', 'false');
    expect(screen.getByTestId('pad-tom1')).toHaveAttribute('data-lesson-active', 'false');
    expect(screen.getByTestId('intro-target-halo-snare')).toBeInTheDocument();
  });

  it('switches between Izgara (grid), Nota (staff), and Şelale (waterfall) modes inside PauseMenuModal', () => {
    render(<App initialScreen="practice" />);

    expect(screen.getByTestId('grid-canvas')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('pause-menu-btn'));
    expect(screen.getByTestId('pause-menu-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('mode-staff'));
    expect(screen.getByTestId('staff-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('grid-canvas')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('mode-waterfall'));
    expect(screen.getByTestId('waterfall-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('staff-canvas')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('mode-grid'));
    expect(screen.getByTestId('grid-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('waterfall-canvas')).not.toBeInTheDocument();
  });

  it('lights up virtual pads when tapped via pointerDown', () => {
    render(<App initialScreen="practice" />);

    const snarePad = screen.getByTestId('pad-snare');
    expect(snarePad).toHaveAttribute('data-active', 'false');

    fireEvent.pointerDown(snarePad);
    expect(screen.getByTestId('pad-snare')).toHaveAttribute('data-active', 'true');

    const hihatOpenZone = screen.getByTestId('pad-hihat-open');
    fireEvent.pointerDown(hihatOpenZone);
    expect(screen.getByTestId('pad-hihat')).toHaveAttribute('data-active', 'true');
  });

  it('advances guided intro on pad hits, renders intro-continue-btn, and supports skipIntro', () => {
    vi.useFakeTimers();
    render(<App initialScreen="practice" />);

    expect(screen.getByTestId('intro-coaching-card')).toHaveTextContent(/Snare/i);
    fireEvent.pointerDown(screen.getByTestId('pad-snare'));
    expect(screen.getByTestId('intro-confirmed-burst-snare')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(600);
    });

    const continueBtn = screen.getByTestId('intro-continue-btn');
    expect(continueBtn).toBeInTheDocument();
    fireEvent.click(continueBtn);

    expect(screen.getByTestId('guided-stage-pill')).toHaveTextContent(
      'İzle ve Dinle',
    );
  });

  it('removes A-B loop and range sliders from PauseMenuModal and supports volume/tempo steppers and guided flow label', () => {
    render(<App initialScreen="practice" />);

    fireEvent.click(screen.getByTestId('pause-menu-btn'));
    const pauseModal = screen.getByTestId('pause-menu-modal');
    expect(pauseModal).toBeInTheDocument();

    expect(screen.queryByTestId('loop-toggle')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Başlangıç Ölçüsü')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Bitiş Ölçüsü')).not.toBeInTheDocument();
    expect(pauseModal.querySelectorAll('input[type="range"]')).toHaveLength(0);

    expect(screen.getByTestId('volume-value')).toHaveTextContent('85%');
    fireEvent.click(screen.getByTestId('volume-dec'));
    expect(screen.getByTestId('volume-value')).toHaveTextContent('75%');
    fireEvent.click(screen.getByTestId('volume-mute-toggle'));
    expect(screen.getByTestId('volume-value')).toHaveTextContent('0%');
    fireEvent.click(screen.getByTestId('volume-mute-toggle'));
    expect(screen.getByTestId('volume-value')).toHaveTextContent('75%');

    expect(screen.getByTestId('tempo-value')).toHaveTextContent('%100');
    expect(screen.queryByTestId('tempo-reset')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('tempo-dec'));
    expect(screen.getByTestId('tempo-value')).toHaveTextContent('%95');
    fireEvent.click(screen.getByTestId('tempo-reset'));
    expect(screen.getByTestId('tempo-value')).toHaveTextContent('%100');

    const guidedToggle = screen.getByTestId('guided-flow-toggle');
    expect(guidedToggle).toHaveTextContent('Rehberli Akış: AÇIK');
    fireEvent.click(guidedToggle);
    expect(screen.queryByTestId('pause-menu-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('guided-stage-pill')).toHaveTextContent('Serbest Pratik');

    fireEvent.click(screen.getByTestId('pause-menu-btn'));
    expect(screen.getByTestId('guided-flow-toggle')).toHaveTextContent(
      'Rehberli Akış: KAPALI',
    );
  });

  it('skips guided intro directly to İzle ve Dinle when intro-skip-btn is clicked', () => {
    render(<App initialScreen="practice" />);

    expect(screen.getByTestId('guided-stage-pill')).toHaveTextContent(
      'Enstrümanları Tanı',
    );
    fireEvent.click(screen.getByTestId('intro-skip-btn'));
    expect(screen.getByTestId('guided-stage-pill')).toHaveTextContent(
      'İzle ve Dinle',
    );
  });

  it('opens LessonLibraryModal from PauseMenuModal and selects a lesson', () => {
    render(<App initialScreen="practice" />);

    fireEvent.click(screen.getByTestId('pause-menu-btn'));
    expect(screen.getByTestId('pause-menu-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('pause-lessons-btn'));
    expect(screen.queryByTestId('pause-menu-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('lesson-library-modal')).toBeInTheDocument();

    for (const lesson of BUILT_IN_LESSONS) {
      expect(screen.getByTestId(`lesson-card-${lesson.id}`)).toBeInTheDocument();
    }

    const fileInput = screen.getByTestId('midi-file-input');
    expect(fileInput).toHaveAttribute('accept', '.mid,.midi');

    fireEvent.click(screen.getByTestId(`lesson-card-${BUILT_IN_LESSONS[1].id}`));
    expect(screen.queryByTestId('lesson-library-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('topbar-lesson-title')).toHaveTextContent(
      BUILT_IN_LESSONS[1].title,
    );
  });

  it('opens MidiSetupModal from PauseMenuModal with muteUserHitSynthOnMidi toggle, BLE/USB, MIDI Learn, and Raw Monitor', () => {
    render(<App initialScreen="practice" />);

    fireEvent.click(screen.getByTestId('pause-menu-btn'));
    fireEvent.click(screen.getByTestId('pause-midi-btn'));
    expect(screen.queryByTestId('pause-menu-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('midi-setup-modal')).toBeInTheDocument();

    expect(screen.getByText('BLE-MIDI Bağlan')).toBeInTheDocument();
    expect(screen.getByText('Tüm Bluetooth Cihazlarını Tara')).toBeInTheDocument();
    expect(screen.getByLabelText('USB MIDI Port Seçici')).toBeInTheDocument();
    expect(screen.getByTestId('midi-unsupported-banner')).toBeInTheDocument();

    const muteToggle = screen.getByTestId('midi-mute-synth-toggle') as HTMLInputElement;
    expect(muteToggle).toBeChecked();
    expect(
      screen.getByText('E-Drum Sessiz Teyit (Çalarken App Sesini Sustur)'),
    ).toBeInTheDocument();
    fireEvent.click(muteToggle);
    expect(muteToggle).not.toBeChecked();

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

    const midiModal = screen.getByTestId('midi-setup-modal');
    expect(midiModal.querySelectorAll('input[type="range"]')).toHaveLength(0);
    expect(screen.getByLabelText('Hi-Hat CC4 Eşiği')).toBeInTheDocument();
    expect(screen.getByLabelText('Gecikme Telafisi ms')).toBeInTheDocument();

    expect(screen.getByTestId('hihat-threshold-value')).toHaveTextContent('64');
    fireEvent.click(screen.getByTestId('hihat-threshold-dec'));
    expect(screen.getByTestId('hihat-threshold-value')).toHaveTextContent('60');
    fireEvent.click(screen.getByTestId('hihat-threshold-reset'));
    expect(screen.getByTestId('hihat-threshold-value')).toHaveTextContent('64');

    expect(screen.getByTestId('latency-value')).toHaveTextContent('0 ms');
    fireEvent.click(screen.getByTestId('latency-dec'));
    expect(screen.getByTestId('latency-value')).toHaveTextContent('-5 ms');
    fireEvent.click(screen.getByTestId('latency-reset'));
    expect(screen.getByTestId('latency-value')).toHaveTextContent('0 ms');

    expect(screen.queryByTestId('help-hihat-threshold')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('info-hihat-threshold'));
    expect(screen.getByTestId('help-hihat-threshold')).toBeInTheDocument();

    expect(screen.queryByTestId('help-latency')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('info-latency'));
    expect(screen.getByTestId('help-latency')).toBeInTheDocument();

    expect(screen.getByTestId('raw-midi-monitor')).toBeInTheDocument();
  });

  it('renders SessionSummaryModal with circular SVG accuracy ring, breakdown, and SNARE/KICK hands-free buttons', () => {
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
        hihat: { hit: 10, total: 10, deltaSumMs: 0, deltaCount: 10 },
        hihat_pedal: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        crash: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        snare: { hit: 5, total: 5, deltaSumMs: -25, deltaCount: 5 },
        tom1: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        kick: { hit: 5, total: 5, deltaSumMs: -15, deltaCount: 5 },
        tom2: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        tom3: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        ride: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      },
      timingDeltasMs: [-5, -3],
      meanDeltaMs: -4,
    };

    render(
      <SessionSummaryModal
        open={true}
        onClose={onClose}
        lesson={BUILT_IN_LESSONS[0]}
        stats={stats}
        hasNextLesson={true}
        autoSpeedUpPct={105}
        onReplay={onReplay}
        onNextLesson={onNextLesson}
      />,
    );

    expect(screen.getByTestId('session-summary-modal')).toBeInTheDocument();
    expect(screen.getByTestId('summary-accuracy-ring')).toHaveTextContent('%92');
    expect(screen.getByTestId('micro-timing-bar')).toHaveTextContent('Erken (-4 ms)');
    expect(screen.getByTestId('auto-speedup-badge')).toHaveTextContent(
      'Akıllı Hızlandırma: %105',
    );
    expect(screen.getByText('1450')).toBeInTheDocument();
    expect(screen.getByText('x18')).toBeInTheDocument();
    expect(screen.getByText('Mükemmel')).toBeInTheDocument();
    expect(screen.getByText('Kaçtı')).toBeInTheDocument();

    const continueBtn = screen.getByTestId('summary-continue-btn');
    const replayBtn = screen.getByTestId('summary-replay-btn');
    expect(continueBtn).toHaveTextContent('→ SNARE');
    expect(replayBtn).toHaveTextContent('↻ KICK');
    expect(continueBtn.className).toContain('w-24');
    expect(continueBtn.className).toContain('h-24');
    expect(replayBtn.className).toContain('w-24');
    expect(replayBtn.className).toContain('h-24');
    const actionsWrapper = continueBtn.parentElement;
    expect(actionsWrapper).not.toBeNull();
    expect(actionsWrapper?.className).toContain('flex-row');
    expect(actionsWrapper?.className).not.toContain('sm:flex-col');
    expect(actionsWrapper?.className).not.toContain('md:flex-col');

    fireEvent.click(replayBtn);
    expect(onReplay).toHaveBeenCalledTimes(1);

    fireEvent.click(continueBtn);
    expect(onNextLesson).toHaveBeenCalledTimes(1);
  });

  it('displays "—" in SessionSummaryModal ring when 0 notes were judged and replays on continue when no next lesson', () => {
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
        hihat: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        hihat_pedal: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        crash: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        snare: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        tom1: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        kick: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        tom2: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        tom3: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        ride: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      },
      timingDeltasMs: [],
      meanDeltaMs: null,
    };
    const onReplay = vi.fn();

    render(
      <SessionSummaryModal
        open={true}
        onClose={vi.fn()}
        lesson={BUILT_IN_LESSONS[0]}
        stats={emptyStats}
        hasNextLesson={false}
        onReplay={onReplay}
        onNextLesson={vi.fn()}
      />,
    );

    expect(screen.getByTestId('summary-accuracy-ring')).toHaveTextContent('—');
    expect(screen.queryByText('%100')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('summary-continue-btn'));
    expect(onReplay).toHaveBeenCalledTimes(1);
  });

  it('dims unused pads and highlights activeLessonPadIds & introTargetPad in Csd15DrumKit', () => {
    const { rerender } = render(
      <Csd15DrumKit
        padGlows={createEmptyGlows()}
        onPadHit={vi.fn()}
        activeLessonPadIds={['snare', 'kick']}
        introTargetPad="snare"
        introConfirmedPad={null}
      />,
    );

    const snareGroup = screen.getByTestId('pad-snare');
    const kickGroup = screen.getByTestId('pad-kick');
    const tom1Group = screen.getByTestId('pad-tom1');

    expect(snareGroup).toHaveAttribute('data-lesson-active', 'true');
    expect(snareGroup).toHaveAttribute('data-intro-target', 'true');
    expect(kickGroup).toHaveAttribute('data-lesson-active', 'true');
    expect(tom1Group).toHaveAttribute('data-lesson-active', 'false');

    const kickEllipse = kickGroup.querySelector('ellipse');
    const tom1Ellipse = tom1Group.querySelector('ellipse');
    expect(kickEllipse).toHaveAttribute('stroke-opacity', '0.78');
    expect(tom1Ellipse).toHaveAttribute('stroke-opacity', '0.16');
    expect(screen.getByTestId('intro-target-halo-snare')).toBeInTheDocument();

    rerender(
      <Csd15DrumKit
        padGlows={createEmptyGlows()}
        onPadHit={vi.fn()}
        activeLessonPadIds={['snare', 'kick']}
        introTargetPad="snare"
        introConfirmedPad="snare"
      />,
    );

    expect(screen.getByTestId('pad-snare')).toHaveAttribute(
      'data-intro-confirmed',
      'true',
    );
    expect(screen.getByTestId('intro-confirmed-burst-snare')).toBeInTheDocument();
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
        muteUserHitSynthOnMidi={true}
        onToggleMuteUserHitSynthOnMidi={vi.fn()}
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
        muteUserHitSynthOnMidi={true}
        onToggleMuteUserHitSynthOnMidi={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('midi-unsupported-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('android-native-ble-badge')).toHaveTextContent(
      'Android Native BLE-MIDI',
    );
    expect(screen.getByTestId('android-native-ble-hint')).toBeInTheDocument();

    nativeSpy.mockRestore();
  });

  it('clears count-in blur early on counts 2 and 1 in NotationOverlayBadges', () => {
    const baseSnapshot: PracticeSnapshot = {
      phase: 'count_in',
      isDemo: false,
      currentBeat: -3.5,
      totalBeats: 16,
      effectiveBpm: 55,
      tempoScale: 1,
      waitMode: false,
      metronomeEnabled: true,
      mutedPads: [],
      gapClickMode: 'off',
      loopRange: { enabled: false, startMeasure: 1, endMeasure: 4 },
      waitingNoteIds: [],
      waitingPadIds: [],
      judgedNoteGrades: {},
      lastEvaluation: null,
      lastCoachTip: null,
      stats: {
        score: 0,
        combo: 0,
        maxCombo: 0,
        accuracy: 100,
        counts: { perfect: 0, good: 0, early: 0, late: 0, miss: 0 },
        extraHits: 0,
        perPad: {
          hihat: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
          hihat_pedal: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
          crash: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
          snare: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
          tom1: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
          kick: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
          tom2: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
          tom3: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
          ride: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        },
        timingDeltasMs: [],
        meanDeltaMs: null,
      },
    };

    const { rerender } = render(<NotationOverlayBadges snapshot={baseSnapshot} />);
    expect(screen.getByTestId('count-in-number')).toHaveTextContent('4');
    expect(screen.getByTestId('count-in-overlay')).toHaveAttribute('data-blurred', 'true');

    rerender(<NotationOverlayBadges snapshot={{ ...baseSnapshot, currentBeat: -2.5 }} />);
    expect(screen.getByTestId('count-in-number')).toHaveTextContent('3');
    expect(screen.getByTestId('count-in-overlay')).toHaveAttribute('data-blurred', 'true');

    rerender(<NotationOverlayBadges snapshot={{ ...baseSnapshot, currentBeat: -1.5 }} />);
    expect(screen.getByTestId('count-in-number')).toHaveTextContent('2');
    const overlay2 = screen.getByTestId('count-in-overlay');
    expect(overlay2).toHaveAttribute('data-blurred', 'false');
    expect(overlay2.className).toContain('bg-transparent');
    expect(overlay2.className).not.toContain('backdrop-blur');

    rerender(<NotationOverlayBadges snapshot={{ ...baseSnapshot, currentBeat: -0.5 }} />);
    expect(screen.getByTestId('count-in-number')).toHaveTextContent('1');
    const overlay1 = screen.getByTestId('count-in-overlay');
    expect(overlay1).toHaveAttribute('data-blurred', 'false');
    expect(overlay1.className).toContain('bg-transparent');
    expect(overlay1.className).not.toContain('backdrop-blur');
  });

  it('navigates lessons via < / > buttons and horizontal touch swipe on notation section, ignoring swipes while playing', () => {
    vi.useFakeTimers();
    render(<App initialScreen="practice" />);

    const prevBtn = screen.getByTestId('prev-lesson-btn');
    const nextBtn = screen.getByTestId('next-lesson-btn');
    const titleEl = screen.getByTestId('topbar-lesson-title');
    const notationSection = screen.getByLabelText('Ritim ve Nota Görünümü');

    expect(prevBtn).toBeDisabled();
    expect(nextBtn).not.toBeDisabled();
    expect(titleEl).toHaveTextContent(BUILT_IN_LESSONS[0].title);

    fireEvent.click(nextBtn);
    expect(titleEl).toHaveTextContent(BUILT_IN_LESSONS[1].title);
    expect(prevBtn).not.toBeDisabled();

    fireEvent.click(prevBtn);
    expect(titleEl).toHaveTextContent(BUILT_IN_LESSONS[0].title);
    expect(prevBtn).toBeDisabled();

    // Swipe left (dx = -100) -> next lesson
    fireEvent.touchStart(notationSection, {
      changedTouches: [{ clientX: 250, clientY: 100 }],
    });
    fireEvent.touchEnd(notationSection, {
      changedTouches: [{ clientX: 150, clientY: 104 }],
    });
    expect(titleEl).toHaveTextContent(BUILT_IN_LESSONS[1].title);

    // Swipe right (dx = 100) -> prev lesson
    fireEvent.touchStart(notationSection, {
      changedTouches: [{ clientX: 150, clientY: 100 }],
    });
    fireEvent.touchEnd(notationSection, {
      changedTouches: [{ clientX: 250, clientY: 102 }],
    });
    expect(titleEl).toHaveTextContent(BUILT_IN_LESSONS[0].title);

    // Enter playing phase via intro-skip-btn + advancing past count-in
    fireEvent.click(screen.getByTestId('intro-skip-btn'));
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    // Swipe left while playing must be ignored
    fireEvent.touchStart(notationSection, {
      changedTouches: [{ clientX: 250, clientY: 100 }],
    });
    fireEvent.touchEnd(notationSection, {
      changedTouches: [{ clientX: 150, clientY: 100 }],
    });
    expect(titleEl).toHaveTextContent(BUILT_IN_LESSONS[0].title);
  });

  it('opens StepSequencerModal from LessonLibraryModal, edits steps and BPM stepper without range sliders, and saves a custom lesson', () => {
    render(<App initialScreen="practice" />);

    expect(BUILT_IN_LESSONS).toHaveLength(27);

    fireEvent.click(screen.getByTestId('lesson-library-btn'));
    expect(screen.getByTestId('lesson-library-modal')).toBeInTheDocument();
    expect(screen.getByTestId('open-sequencer-btn')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('open-sequencer-btn'));
    expect(screen.queryByTestId('lesson-library-modal')).not.toBeInTheDocument();

    const seqModal = screen.getByTestId('step-sequencer-modal');
    expect(seqModal).toBeInTheDocument();
    expect(seqModal.querySelectorAll('input[type="range"]')).toHaveLength(0);

    fireEvent.change(screen.getByTestId('sequencer-title-input'), {
      target: { value: 'Stüdyo Ritimim' },
    });
    expect(screen.getByTestId('sequencer-bpm-value')).toHaveTextContent('80');
    fireEvent.click(screen.getByTestId('sequencer-bpm-inc'));
    expect(screen.getByTestId('sequencer-bpm-value')).toHaveTextContent('85');

    fireEvent.click(screen.getByTestId('sequencer-preset-clear'));
    fireEvent.click(screen.getByTestId('sequencer-save-btn'));
    expect(screen.getByRole('alert')).toHaveTextContent(/En az bir vuruş/i);

    fireEvent.click(screen.getByTestId('seq-cell-snare-4'));
    fireEvent.click(screen.getByTestId('seq-cell-kick-0'));
    fireEvent.click(screen.getByTestId('sequencer-save-btn'));

    expect(screen.queryByTestId('step-sequencer-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('topbar-lesson-title')).toHaveTextContent(
      'Stüdyo Ritimim',
    );
    expect(screen.getByTestId('topbar-tempo-btn')).toHaveTextContent('85 BPM');
  });

  it('opens AnalyticsModal from MinimalTopBar and resets analytics', () => {
    render(<App initialScreen="practice" />);

    fireEvent.click(screen.getByTestId('analytics-btn'));
    const analyticsModal = screen.getByTestId('analytics-modal');
    expect(analyticsModal).toBeInTheDocument();
    expect(screen.getByTestId('analytics-streak')).toHaveTextContent('0 gün');
    expect(screen.getByTestId('analytics-duration')).toHaveTextContent('0 dk');
    expect(screen.getByTestId('analytics-sessions')).toHaveTextContent('0');

    fireEvent.click(screen.getByTestId('reset-analytics-btn'));
    expect(screen.getByTestId('analytics-sessions')).toHaveTextContent('0');
  });

  it('supports auto-speedup, backing track, gap click, and limb mute controls in PauseMenuModal', () => {
    render(<App initialScreen="practice" />);

    fireEvent.click(screen.getByTestId('pause-menu-btn'));
    const pauseModal = screen.getByTestId('pause-menu-modal');
    expect(pauseModal.querySelectorAll('input[type="range"]')).toHaveLength(0);

    const autoSpeedBtn = screen.getByTestId('auto-speedup-toggle');
    expect(autoSpeedBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(autoSpeedBtn);
    expect(autoSpeedBtn).toHaveAttribute('aria-pressed', 'true');

    const backingBtn = screen.getByTestId('backing-track-toggle');
    expect(backingBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(backingBtn);
    expect(backingBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(backingBtn);
    expect(backingBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('backing-vol-value')).toHaveTextContent('85%');
    fireEvent.click(screen.getByTestId('backing-vol-inc'));
    expect(screen.getByTestId('backing-vol-value')).toHaveTextContent('95%');

    const gap31Btn = screen.getByTestId('gap-click-3-1');
    fireEvent.click(gap31Btn);
    expect(gap31Btn).toHaveAttribute('aria-pressed', 'true');

    const muteSnareBtn = screen.getByTestId('mute-pad-snare');
    expect(muteSnareBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(muteSnareBtn);
    expect(muteSnareBtn).toHaveAttribute('aria-pressed', 'true');

    expect(screen.getByTestId('handsfree-pause-hint')).toHaveTextContent(
      'TOM1 -5% | TOM2 +5% | TOM3 Sonraki | CRASH Devam',
    );
  });

  it('renders calibration controls and hands-free pause toggle in MidiSetupModal', () => {
    vi.useFakeTimers();
    render(<App initialScreen="practice" />);

    fireEvent.click(screen.getByTestId('pause-menu-btn'));
    fireEvent.click(screen.getByTestId('pause-midi-btn'));
    expect(screen.getByTestId('midi-setup-modal')).toBeInTheDocument();

    expect(screen.getByTestId('calibration-status')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('start-calibration-btn'));
    expect(screen.getByTestId('cancel-calibration-btn')).toBeInTheDocument();
    expect(screen.getByTestId('calibration-status')).toHaveTextContent('Vuruş: 0/8');
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(screen.getByTestId('calibration-status')).toHaveTextContent('Vuruş: 1/8');
    fireEvent.click(screen.getByTestId('cancel-calibration-btn'));
    expect(screen.getByTestId('start-calibration-btn')).toBeInTheDocument();

    const hfToggle = screen.getByTestId('handsfree-pause-toggle') as HTMLInputElement;
    expect(hfToggle).toBeChecked();
    fireEvent.click(hfToggle);
    expect(hfToggle).not.toBeChecked();
  });

  it('rounds decimal meanDeltaMs cleanly in SessionSummaryModal, cancels active calibration on MidiSetupModal close, and shows StepSequencerModal quota errors without closing', () => {
    const roundedStats: PracticeStats = {
      score: 900,
      combo: 0,
      maxCombo: 9,
      accuracy: 90,
      counts: { perfect: 6, good: 3, early: 0, late: 1, miss: 0 },
      extraHits: 0,
      perPad: {
        hihat: { hit: 5, total: 5, deltaSumMs: 42, deltaCount: 5 },
        hihat_pedal: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        crash: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        snare: { hit: 5, total: 5, deltaSumMs: 41, deltaCount: 5 },
        tom1: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        kick: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        tom2: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        tom3: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        ride: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      },
      timingDeltasMs: [10, 10, 5],
      meanDeltaMs: 8.333333333333334,
    };

    const { unmount } = render(
      <SessionSummaryModal
        open={true}
        onClose={vi.fn()}
        lesson={BUILT_IN_LESSONS[0]}
        stats={roundedStats}
        hasNextLesson={false}
        onReplay={vi.fn()}
        onNextLesson={vi.fn()}
      />,
    );
    expect(screen.getByTestId('micro-timing-bar')).toHaveTextContent('Geç (+8 ms)');
    expect(screen.getByTestId('micro-timing-bar')).not.toHaveTextContent('8.333');
    unmount();

    const onSeqClose = vi.fn();
    const { unmount: unmountSeq } = render(
      <StepSequencerModal
        open={true}
        onClose={onSeqClose}
        onCreateLesson={() => {
          throw new Error('Depolama alanı dolu!');
        }}
      />,
    );
    fireEvent.click(screen.getByTestId('sequencer-save-btn'));
    expect(screen.getByRole('alert')).toHaveTextContent('Depolama alanı dolu!');
    expect(onSeqClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('step-sequencer-modal')).toBeInTheDocument();
    unmountSeq();

    render(<App initialScreen="practice" />);
    fireEvent.click(screen.getByTestId('pause-menu-btn'));
    fireEvent.click(screen.getByTestId('pause-midi-btn'));
    fireEvent.click(screen.getByTestId('start-calibration-btn'));
    expect(screen.getByTestId('cancel-calibration-btn')).toBeInTheDocument();

    const midiModal = screen.getByTestId('midi-setup-modal');
    fireEvent.click(within(midiModal).getByLabelText('Kapat'));
    expect(screen.queryByTestId('midi-setup-modal')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('pause-menu-btn'));
    fireEvent.click(screen.getByTestId('pause-midi-btn'));
    expect(screen.getByTestId('start-calibration-btn')).toBeInTheDocument();
    expect(screen.getByTestId('calibration-status')).toHaveTextContent(
      'Otomatik Kalibrasyon Hazır',
    );
  });
});

function createValidDrumMidiFile(name = 'TestGroove.mid'): File {
  const track = [
    0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // 120 BPM
    0x00, 0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08, // 4/4
    0x00, 0x99, 36, 110, // Kick beat 0
    0x83, 0x60, 38, 105, // Snare beat 1
    0x00, 0xff, 0x2f, 0x00, // EOT
  ];
  const bytes = new Uint8Array([
    0x4d, 0x54, 0x68, 0x64,
    0x00, 0x00, 0x00, 0x06,
    0x00, 0x00,
    0x00, 0x01,
    0x01, 0xe0, // 480 TPQN
    0x4d, 0x54, 0x72, 0x6b,
    (track.length >> 24) & 0xff,
    (track.length >> 16) & 0xff,
    (track.length >> 8) & 0xff,
    track.length & 0xff,
    ...track,
  ]);
  const file = new File([bytes], name, { type: 'audio/midi' });
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => bytes.buffer.slice(0),
  });
  return file;
}

describe('CSD15 Drum Trainer v3.1 HomeScreen, Carousel, SideDrawer & MinimalTopBar', () => {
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
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('launches on HomeScreen by default with 5 units, unique home-start-lesson-btn, carousel prev/next without scrollTo, and node navigation to practice', () => {
    render(<App />);

    expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    expect(screen.queryByTestId('grid-canvas')).not.toBeInTheDocument();

    for (let i = 1; i <= 5; i += 1) {
      expect(screen.getByTestId(`unit-card-unit-${i}`)).toBeInTheDocument();
    }

    // Unique start button only on active unit
    expect(screen.getAllByTestId('home-start-lesson-btn')).toHaveLength(1);
    expect(screen.getByTestId('unit-card-unit-1')).toHaveAttribute(
      'aria-current',
      'true',
    );

    const prevBtn = screen.getByTestId('home-carousel-prev');
    const nextBtn = screen.getByTestId('home-carousel-next');
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).not.toBeDisabled();

    fireEvent.click(nextBtn);
    expect(screen.getByTestId('unit-card-unit-2')).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getAllByTestId('home-start-lesson-btn')).toHaveLength(1);
    expect(prevBtn).not.toBeDisabled();

    fireEvent.click(prevBtn);
    expect(screen.getByTestId('unit-card-unit-1')).toHaveAttribute(
      'aria-current',
      'true',
    );

    // Click a node in Unit 4 directly -> switches to practice screen with that lesson
    const unit4Lesson = BUILT_IN_LESSONS[17]; // lesson-18
    fireEvent.click(screen.getByTestId(`unit-lesson-node-${unit4Lesson.id}`));
    expect(screen.queryByTestId('home-screen')).not.toBeInTheDocument();
    expect(screen.getByTestId('topbar-lesson-title')).toHaveTextContent(
      unit4Lesson.title,
    );
    expect(screen.getByTestId('grid-canvas')).toBeInTheDocument();

    // Return to home via back-to-home-btn
    fireEvent.click(screen.getByTestId('back-to-home-btn'));
    expect(screen.getByTestId('home-screen')).toBeInTheDocument();
  });

  it('starts HomeScreen on the unit containing the first uncompleted built-in lesson and syncs carousel scrollLeft on mount and tab return', () => {
    const passingStats: PracticeStats = {
      score: 1000,
      combo: 0,
      maxCombo: 10,
      accuracy: 95,
      counts: { perfect: 8, good: 2, early: 0, late: 0, miss: 0 },
      extraHits: 0,
      perPad: {
        hihat: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        hihat_pedal: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        crash: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        snare: { hit: 5, total: 5, deltaSumMs: 0, deltaCount: 5 },
        tom1: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        kick: { hit: 5, total: 5, deltaSumMs: 0, deltaCount: 5 },
        tom2: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        tom3: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        ride: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      },
      timingDeltasMs: [0],
      meanDeltaMs: 0,
    };

    for (let i = 0; i < 6; i += 1) {
      saveLessonRecord(passingStats, BUILT_IN_LESSONS[i].id);
    }

    const clientWidthSpy = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.dataset?.testid === 'home-unit-carousel' ? 844 : 0;
      });

    try {
      render(<App />);
      expect(screen.getByTestId('unit-card-unit-2')).toHaveAttribute(
        'aria-current',
        'true',
      );
      expect(
        within(screen.getByTestId('unit-card-unit-2')).getByTestId(
          'home-start-lesson-btn',
        ),
      ).toBeInTheDocument();

      const expectedStep = 844 * 0.86 + 12;
      expect(screen.getByTestId('home-unit-carousel').scrollLeft).toBeCloseTo(
        expectedStep,
        1,
      );

      // Navigate to Gelişim and back to Kurslar -> scrollLeft must re-align to Unit 2
      fireEvent.click(screen.getByTestId('home-tab-analytics'));
      expect(screen.queryByTestId('home-unit-carousel')).not.toBeInTheDocument();
      fireEvent.click(screen.getByTestId('home-tab-courses'));
      expect(screen.getByTestId('home-unit-carousel').scrollLeft).toBeCloseTo(
        expectedStep,
        1,
      );
    } finally {
      clientWidthSpy.mockRestore();
    }
  });

  it('supports Özel & MIDI tab (StepSequencer, custom play/delete, .mid import & error alert) and Gelişim tab + reset', async () => {
    render(<App />);

    // Open Özel & MIDI tab
    fireEvent.click(screen.getByTestId('home-tab-custom'));
    expect(screen.getByTestId('home-custom-panel')).toBeInTheDocument();

    // Open StepSequencerModal from HomeScreen and save custom lesson
    fireEvent.click(screen.getByTestId('home-open-sequencer-btn'));
    expect(screen.getByTestId('step-sequencer-modal')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('sequencer-title-input'), {
      target: { value: 'Özel Funkım' },
    });
    fireEvent.click(screen.getByTestId('sequencer-save-btn'));

    // Auto-transitions to practice screen
    expect(screen.getByTestId('topbar-lesson-title')).toHaveTextContent(
      'Özel Funkım',
    );
    fireEvent.click(screen.getByTestId('back-to-home-btn'));

    // Custom lesson appears on Özel & MIDI tab
    fireEvent.click(screen.getByTestId('home-tab-custom'));
    const customCard = screen.getByText('Özel Funkım').closest('[data-testid^="home-custom-lesson-"]');
    expect(customCard).not.toBeNull();
    const customId = customCard!.getAttribute('data-testid')!.replace('home-custom-lesson-', '');

    // Play custom lesson -> practice screen
    fireEvent.click(screen.getByTestId(`home-play-custom-${customId}`));
    expect(screen.getByTestId('topbar-lesson-title')).toHaveTextContent(
      'Özel Funkım',
    );
    fireEvent.click(screen.getByTestId('back-to-home-btn'));
    fireEvent.click(screen.getByTestId('home-tab-custom'));

    // Delete custom lesson
    fireEvent.click(screen.getByTestId(`home-delete-custom-${customId}`));
    expect(screen.queryByTestId(`home-custom-lesson-${customId}`)).not.toBeInTheDocument();

    // Invalid .mid file shows alert error without leaving HomeScreen
    const badFile = new File(['not-a-midi'], 'broken.mid', {
      type: 'audio/midi',
    });
    Object.defineProperty(badFile, 'arrayBuffer', {
      value: async () => new Uint8Array([1, 2, 3, 4]).buffer,
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId('home-midi-file-input'), {
        target: { files: [badFile] },
      });
    });
    expect(screen.getByTestId('home-midi-import-error')).toHaveAttribute(
      'role',
      'alert',
    );
    expect(screen.getByTestId('home-screen')).toBeInTheDocument();

    // Valid .mid file imports and transitions to practice screen
    const goodFile = createValidDrumMidiFile('TestGroove.mid');
    await act(async () => {
      fireEvent.change(screen.getByTestId('home-midi-file-input'), {
        target: { files: [goodFile] },
      });
    });
    expect(screen.getByTestId('topbar-lesson-title')).toHaveTextContent(
      'TestGroove',
    );
    fireEvent.click(screen.getByTestId('back-to-home-btn'));

    // Gelişim tab & reset
    fireEvent.click(screen.getByTestId('home-tab-analytics'));
    expect(screen.getByTestId('home-analytics-panel')).toBeInTheDocument();
    expect(screen.getByTestId('home-analytics-streak')).toHaveTextContent('0 gün');
    expect(screen.getByTestId('home-analytics-duration')).toHaveTextContent('0 dk');
    expect(screen.getByTestId('home-analytics-sessions')).toHaveTextContent('0');
    expect(screen.getByTestId('home-analytics-completed')).toHaveTextContent(
      '0 / 27',
    );
    fireEvent.click(screen.getByTestId('home-reset-analytics-btn'));
    expect(screen.getByTestId('home-analytics-sessions')).toHaveTextContent('0');
  });

  it('opens SideDrawer with zero range sliders, handles settings/volume steppers, Escape/backdrop close, and single-dialog MIDI/Analytics transitions', () => {
    render(<App />);

    fireEvent.click(screen.getByTestId('home-menu-btn'));
    const drawer = screen.getByTestId('side-drawer');
    expect(drawer).toBeInTheDocument();
    expect(drawer).toHaveAttribute('role', 'dialog');
    expect(within(drawer).getByText('Drum Trainer')).toBeInTheDocument();
    expect(within(drawer).queryByText(/CSD15/i)).toBeNull();
    expect(drawer.querySelectorAll('input[type="range"]')).toHaveLength(0);
    expect(screen.getByTestId('drawer-completed-count')).toHaveTextContent(
      '0 / 27',
    );

    // Volume stepper
    expect(screen.getByTestId('drawer-volume-value')).toHaveTextContent('85%');
    fireEvent.click(screen.getByTestId('drawer-volume-dec'));
    expect(screen.getByTestId('drawer-volume-value')).toHaveTextContent('75%');
    fireEvent.click(screen.getByTestId('drawer-volume-inc'));
    expect(screen.getByTestId('drawer-volume-value')).toHaveTextContent('85%');

    // Mode & feature toggles
    fireEvent.click(screen.getByTestId('drawer-mode-staff'));
    expect(screen.getByTestId('drawer-mode-staff')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByTestId('drawer-metronome-toggle'));
    fireEvent.click(screen.getByTestId('drawer-backing-toggle'));
    fireEvent.click(screen.getByTestId('drawer-speedup-toggle'));
    fireEvent.click(screen.getByTestId('drawer-mute-synth-toggle'));
    fireEvent.click(screen.getByTestId('drawer-handsfree-toggle'));

    // Escape closes drawer
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('side-drawer')).not.toBeInTheDocument();

    // Backdrop click closes drawer
    fireEvent.click(screen.getByTestId('home-menu-btn'));
    expect(screen.getByTestId('side-drawer')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('side-drawer-backdrop'));
    expect(screen.queryByTestId('side-drawer')).not.toBeInTheDocument();

    // Open MIDI from drawer -> closes drawer before opening MidiSetupModal
    fireEvent.click(screen.getByTestId('home-menu-btn'));
    fireEvent.click(screen.getByTestId('drawer-open-midi-btn'));
    expect(screen.queryByTestId('side-drawer')).not.toBeInTheDocument();
    expect(screen.getByTestId('midi-setup-modal')).toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    fireEvent.click(
      within(screen.getByTestId('midi-setup-modal')).getByLabelText('Kapat'),
    );

    // Open Analytics tab from drawer
    fireEvent.click(screen.getByTestId('home-menu-btn'));
    fireEvent.click(screen.getByTestId('drawer-open-analytics-btn'));
    expect(screen.queryByTestId('side-drawer')).not.toBeInTheDocument();
    expect(screen.getByTestId('home-analytics-panel')).toBeInTheDocument();
  });

  it('switches view modes directly from MinimalTopBar (Izgara | Nota | Şelale) and returns home via back-to-home-btn', () => {
    render(<App />);

    fireEvent.click(screen.getByTestId('home-start-lesson-btn'));
    expect(screen.getByTestId('grid-canvas')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('topbar-mode-staff'));
    expect(screen.getByTestId('staff-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('grid-canvas')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('topbar-mode-waterfall'));
    expect(screen.getByTestId('waterfall-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('staff-canvas')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('topbar-mode-grid'));
    expect(screen.getByTestId('grid-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('waterfall-canvas')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('back-to-home-btn'));
    expect(screen.getByTestId('home-screen')).toBeInTheDocument();
  });

  it('truncates long external MIDI device names safely inside SideDrawer connection badge', () => {
    render(
      <SideDrawer
        open={true}
        onClose={vi.fn()}
        records={{}}
        analytics={{
          streakDays: 0,
          lastPracticeDate: null,
          totalPracticeSeconds: 0,
          totalSessions: 0,
          perPadStats: {
            hihat: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
            hihat_pedal: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
            crash: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
            snare: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
            tom1: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
            kick: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
            tom2: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
            tom3: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
            ride: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
          },
        }}
        bleStatus={{
          kind: 'ble',
          state: 'connected',
          deviceName: 'Carlsbro CSD15 Bluetooth MIDI Adapter Pro',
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
        visualMode="grid"
        volume={0.85}
        metronomeEnabled={true}
        backingTrackEnabled={false}
        autoSpeedUpEnabled={false}
        muteUserHitSynthOnMidi={true}
        handsFreePauseEnabled={true}
        onOpenAnalytics={vi.fn()}
        onOpenMidiSetup={vi.fn()}
        onVisualModeChange={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMetronome={vi.fn()}
        onToggleBackingTrack={vi.fn()}
        onToggleAutoSpeedUp={vi.fn()}
        onToggleMuteUserHitSynthOnMidi={vi.fn()}
        onToggleHandsFreePause={vi.fn()}
      />,
    );

    const badge = screen.getByTestId('drawer-connection-badge');
    expect(badge.className).toContain('max-w-[155px]');
    const labelSpan = within(badge).getByText(
      'Carlsbro CSD15 Bluetooth MIDI Adapter Pro',
    );
    expect(labelSpan.className).toContain('truncate');
    expect(labelSpan.className).toContain('max-w-[125px]');
  });

  it('does not lock manual carousel scrolling after clicking the active unit indicator dot', () => {
    const clientWidthSpy = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.dataset?.testid === 'home-unit-carousel' ? 844 : 0;
      });

    try {
      render(<App />);
      const carousel = screen.getByTestId('home-unit-carousel');
      carousel.scrollTo = vi.fn();

      // Click already-active Unit 1 indicator dot while scrollLeft === 0
      fireEvent.click(screen.getByLabelText('Ünite 1 — İlk Nabız'));
      expect(screen.getByTestId('unit-card-unit-1')).toHaveAttribute(
        'aria-current',
        'true',
      );

      // Manually scroll carousel to Unit 3
      const stepWidth = 844 * 0.86 + 12;
      carousel.scrollLeft = 2 * stepWidth;
      fireEvent.scroll(carousel);

      expect(screen.getByTestId('unit-card-unit-3')).toHaveAttribute(
        'aria-current',
        'true',
      );
    } finally {
      clientWidthSpy.mockRestore();
    }
  });

  it('opens tempo-popover from topbar-tempo-btn without opening LessonLibraryModal and adjusts BPM via tempo-plus-5', () => {
    render(<App initialScreen="practice" />);

    expect(screen.queryByTestId('tempo-popover')).not.toBeInTheDocument();
    expect(screen.getByTestId('topbar-tempo-btn')).toHaveTextContent('55 BPM');

    fireEvent.click(screen.getByTestId('topbar-tempo-btn'));
    expect(screen.getByTestId('tempo-popover')).toBeInTheDocument();
    expect(screen.queryByTestId('lesson-library-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('tempo-popover')).toHaveTextContent('100%');

    fireEvent.click(screen.getByTestId('tempo-plus-5'));
    expect(screen.getByTestId('tempo-popover')).toHaveTextContent('105%');
    expect(screen.getByTestId('topbar-tempo-btn')).toHaveTextContent('58 BPM');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('tempo-popover')).not.toBeInTheDocument();
  });

  it('toggles topbar-backing-btn aria-pressed cleanly between true and false and displays Müzik label', () => {
    render(<App initialScreen="practice" />);

    const backingBtn = screen.getByTestId('topbar-backing-btn');
    expect(backingBtn).toHaveAttribute('aria-pressed', 'true');
    expect(backingBtn).toHaveTextContent('Müzik');

    fireEvent.click(backingBtn);
    expect(backingBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(backingBtn);
    expect(backingBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('skips directly to Sıra Sende via watch-skip-btn and intro-direct-play-btn', () => {
    const { unmount } = render(<App initialScreen="practice" />);

    // Skip intro to watch, then skip watch straight into Sıra Sende
    expect(screen.getByTestId('guided-stage-pill')).toHaveTextContent(
      'Enstrümanları Tanı',
    );
    fireEvent.click(screen.getByTestId('intro-skip-btn'));
    expect(screen.getByTestId('guided-stage-pill')).toHaveTextContent(
      'İzle ve Dinle',
    );

    const watchSkipBtn = screen.getByTestId('watch-skip-btn');
    expect(watchSkipBtn).toBeInTheDocument();
    fireEvent.click(watchSkipBtn);
    expect(screen.getByTestId('guided-stage-pill')).toHaveTextContent(
      'Sıra Sende',
    );
    unmount();

    // Fresh render: skip intro straight to Sıra Sende via intro-direct-play-btn
    render(<App initialScreen="practice" />);
    expect(screen.getByTestId('guided-stage-pill')).toHaveTextContent(
      'Enstrümanları Tanı',
    );
    fireEvent.click(screen.getByTestId('intro-direct-play-btn'));
    expect(screen.getByTestId('guided-stage-pill')).toHaveTextContent(
      'Sıra Sende',
    );
  });

  it('switches to staff view when section-btn-read_play is clicked in lesson-section-bar', () => {
    render(<App initialScreen="practice" />);

    expect(screen.getByTestId('lesson-section-bar')).toBeInTheDocument();
    expect(screen.getByTestId('grid-canvas')).toBeInTheDocument();

    const readPlayBtn = screen.getByTestId('section-btn-read_play');
    fireEvent.click(readPlayBtn);

    expect(readPlayBtn).toHaveAttribute('aria-current', 'step');
    expect(screen.getByTestId('staff-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('grid-canvas')).not.toBeInTheDocument();
  });

  it('renders Şarkılar tab with all 6 built-in full-band song cards, Turkish instrument pills, play CTA, and preserves 0 / 27 course count', () => {
    const songStats: PracticeStats = {
      score: 1840,
      combo: 0,
      maxCombo: 24,
      accuracy: 96,
      counts: { perfect: 20, good: 4, early: 0, late: 0, miss: 0 },
      extraHits: 0,
      perPad: {
        hihat: { hit: 12, total: 12, deltaSumMs: 0, deltaCount: 12 },
        hihat_pedal: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        crash: { hit: 2, total: 2, deltaSumMs: 0, deltaCount: 2 },
        snare: { hit: 5, total: 5, deltaSumMs: 0, deltaCount: 5 },
        tom1: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        kick: { hit: 5, total: 5, deltaSumMs: 0, deltaCount: 5 },
        tom2: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        tom3: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
        ride: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      },
      timingDeltasMs: [0],
      meanDeltaMs: 0,
    };
    saveLessonRecord(songStats, 'song-02-neon-horizon');

    render(<App />);

    // Verify all 4 HomeScreen tabs exist with Şarkılar right after Kurslar
    const nav = screen.getByRole('navigation', { name: 'Ana Ekran Sekmeleri' });
    const tabButtons = within(nav).getAllByRole('button');
    expect(tabButtons.map((b) => b.getAttribute('data-testid'))).toEqual([
      'home-tab-courses',
      'home-tab-songs',
      'home-tab-custom',
      'home-tab-analytics',
    ]);

    // Click Şarkılar tab -> renders home-songs-view with 6 song cards
    fireEvent.click(screen.getByTestId('home-tab-songs'));
    const songsView = screen.getByTestId('home-songs-view');
    expect(songsView).toBeInTheDocument();
    expect(
      within(songsView).getByText(
        'Gerçek stüdyo MP3 şarkılar — çevrimdışı çalışır (CC-BY 4.0)',
      ),
    ).toBeInTheDocument();
    expect(within(songsView).getByTestId('home-upload-mp3-btn')).toHaveTextContent(
      "Kendi MP3'ünü Ekle",
    );
    expect(
      within(songsView).getByTestId('song-mp3-badge-song-01-garage-drive'),
    ).toHaveTextContent('Gerçek MP3');

    const expectedSongs = [
      {
        id: 'song-01-garage-drive',
        title: 'Garage Drive',
        genre: 'Rock',
        pills: ['Bas', 'Rock Gitar'],
      },
      {
        id: 'song-02-neon-horizon',
        title: 'Neon Horizon',
        genre: 'Pop',
        pills: ['Bas', 'Clean Gitar', 'Rhodes'],
      },
      {
        id: 'song-03-pocket-strut',
        title: 'Pocket Strut',
        genre: 'Funk',
        pills: ['Bas', 'Clean Gitar', 'Rhodes'],
      },
      {
        id: 'song-04-midnight-shuffle',
        title: 'Midnight Shuffle',
        genre: 'Blues',
        pills: ['Bas', 'Rock Gitar', 'Rhodes'],
      },
      {
        id: 'song-05-rainy-rooftop',
        title: 'Rainy Rooftop',
        genre: 'Ballad',
        pills: ['Bas', 'Rhodes', 'Clean Gitar'],
      },
      {
        id: 'song-06-blue-note-swing',
        title: 'Blue Note Swing',
        genre: 'Jazz',
        pills: ['Bas', 'Rhodes'],
      },
    ];

    for (const song of expectedSongs) {
      const card = within(songsView).getByTestId(`song-card-${song.id}`);
      expect(card).toBeInTheDocument();
      expect(within(card).getByText(song.title)).toBeInTheDocument();
      expect(within(card).getByText(song.genre)).toBeInTheDocument();
      for (const pill of song.pills) {
        expect(within(card).getByText(pill)).toBeInTheDocument();
      }
      expect(within(card).getByTestId(`song-play-btn-${song.id}`)).toHaveTextContent(
        'Çal →',
      );
    }

    // Saved completion record badge renders on completed song
    expect(
      within(songsView).getByTestId('song-record-song-02-neon-horizon'),
    ).toHaveTextContent('%96');

    // SideDrawer course progress count stays 0 / 27 (songs do NOT inflate course count)
    fireEvent.click(screen.getByTestId('home-menu-btn'));
    expect(screen.getByTestId('drawer-completed-count')).toHaveTextContent(
      '0 / 27',
    );
    fireEvent.click(screen.getByTestId('drawer-close-btn'));

    // Clicking Çal → on song-01-garage-drive enters practice stage with Garage Drive
    fireEvent.click(screen.getByTestId('song-play-btn-song-01-garage-drive'));
    expect(screen.queryByTestId('home-screen')).not.toBeInTheDocument();
    expect(screen.getByTestId('topbar-lesson-title')).toHaveTextContent(
      'Garage Drive',
    );

    // Next lesson navigation works smoothly between songs
    fireEvent.click(screen.getByTestId('next-lesson-btn'));
    expect(screen.getByTestId('topbar-lesson-title')).toHaveTextContent(
      'Neon Horizon',
    );
  });

  it('imports a custom MP3 via home-upload-mp3-input on Şarkılar tab and enters practice stage', () => {
    const origCreateObjectURL = Object.getOwnPropertyDescriptor(
      URL,
      'createObjectURL',
    );
    const origRevokeObjectURL = Object.getOwnPropertyDescriptor(
      URL,
      'revokeObjectURL',
    );
    const createObjectURLSpy = vi
      .fn()
      .mockReturnValue('blob:http://localhost/uploaded-mp3-1');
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
      render(<App />);

      fireEvent.click(screen.getByTestId('home-tab-songs'));
      const songsView = screen.getByTestId('home-songs-view');
      expect(within(songsView).getByTestId('home-upload-mp3-btn')).toBeInTheDocument();
      expect(
        within(songsView).getByTestId('song-mp3-badge-song-01-garage-drive'),
      ).toHaveTextContent('Gerçek MP3');

      const mp3Input = within(songsView).getByTestId(
        'home-upload-mp3-input',
      ) as HTMLInputElement;
      expect(mp3Input).toHaveAttribute('accept', 'audio/*');

      const mp3File = new File(
        [new Uint8Array([0x49, 0x44, 0x33])],
        'Custom_Studio_Groove.mp3',
        { type: 'audio/mpeg' },
      );

      fireEvent.change(mp3Input, { target: { files: [mp3File] } });

      expect(createObjectURLSpy).toHaveBeenCalledWith(mp3File);
      expect(screen.queryByTestId('home-screen')).not.toBeInTheDocument();
      expect(screen.getByTestId('grid-canvas')).toBeInTheDocument();
      expect(screen.getByTestId('topbar-lesson-title')).toHaveTextContent(
        'Custom Studio Groove',
      );
      expect(screen.getByTestId('topbar-tempo-btn')).toHaveTextContent('100 BPM');
      expect(screen.getByTestId('topbar-backing-btn')).toHaveTextContent('Müzik');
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
});
