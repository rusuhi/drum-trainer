import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BUILT_IN_LESSONS } from '../../src/lessons/builtInLessons';
import { createDefaultMidiConfig } from '../../src/midi/midiMapper';
import type { UseDrumTrainerResult } from '../../src/hooks/useDrumTrainer';
import type {
  GuidedStage,
  KitPadId,
  PadGlowState,
  PracticeSnapshot,
} from '../../src/types/drum';

const mockUseDrumTrainer = vi.fn<() => UseDrumTrainerResult>();

vi.mock('../../src/hooks/useDrumTrainer', async () => {
  const actual = await vi.importActual<
    typeof import('../../src/hooks/useDrumTrainer')
  >('../../src/hooks/useDrumTrainer');
  return {
    ...actual,
    useDrumTrainer: () => mockUseDrumTrainer(),
  };
});

vi.mock('../../src/hooks/useWakeLock', () => ({
  useWakeLock: () => {},
}));

import { App } from '../../src/App';

function buildGlows(): Record<KitPadId, PadGlowState> {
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

function buildTrainerState(
  options: {
    phase?: PracticeSnapshot['phase'];
    isDemo?: boolean;
    guidedStage?: GuidedStage;
    pauseMenuOpen?: boolean;
    introTargetPad?: KitPadId | null;
    introConfirmedPad?: KitPadId | null;
    introStepIndex?: number;
  } = {},
): UseDrumTrainerResult {
  const {
    phase = 'completed',
    isDemo = false,
    guidedStage = 'free',
    pauseMenuOpen = false,
    introTargetPad = null,
    introConfirmedPad = null,
    introStepIndex = 0,
  } = options;

  const lesson = BUILT_IN_LESSONS[0];
  const snapshot: PracticeSnapshot = {
    phase,
    isDemo,
    currentBeat:
      phase === 'completed'
        ? lesson.totalMeasures * lesson.beatsPerMeasure
        : 0,
    totalBeats: lesson.totalMeasures * lesson.beatsPerMeasure,
    effectiveBpm: lesson.bpm,
    tempoScale: 1,
    waitMode: false,
    metronomeEnabled: true,
    mutedPads: [],
    gapClickMode: 'off',
    loopRange: {
      enabled: false,
      startMeasure: 1,
      endMeasure: lesson.totalMeasures,
    },
    waitingNoteIds: [],
    waitingPadIds: [],
    judgedNoteGrades: {},
    lastEvaluation: null,
    lastCoachTip: null,
    stats: {
      score: isDemo ? 0 : 1200,
      combo: 0,
      maxCombo: isDemo ? 0 : 12,
      accuracy: isDemo ? 0 : 95,
      counts: {
        perfect: isDemo ? 0 : 10,
        good: isDemo ? 0 : 2,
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
    },
  };

  return {
    lessons: BUILT_IN_LESSONS,
    activeLesson: lesson,
    records: {},
    snapshot,
    visualMode: 'grid',
    setVisualMode: vi.fn(),
    volume: 0.8,
    setVolume: vi.fn(),
    padGlows: buildGlows(),
    midiConfig: createDefaultMidiConfig(),
    bleStatus: {
      kind: 'ble',
      state: 'disconnected',
      deviceName: null,
      error: null,
      supported: false,
    },
    usbStatus: {
      kind: 'usb',
      state: 'disconnected',
      deviceName: null,
      error: null,
      supported: false,
    },
    usbPorts: [],
    rawMonitor: [],
    learningVoice: null,
    startMidiLearn: vi.fn(),
    cancelMidiLearn: vi.fn(),
    connectBle: vi.fn().mockResolvedValue(undefined),
    disconnectBle: vi.fn().mockResolvedValue(undefined),
    connectUsb: vi.fn().mockResolvedValue(undefined),
    disconnectUsb: vi.fn().mockResolvedValue(undefined),
    updateMidiConfig: vi.fn(),
    resetMidiDefaults: vi.fn(),
    selectLesson: vi.fn(),
    importMidiFile: vi.fn(),
    importAudioTrack: vi.fn(),
    removeImportedLesson: vi.fn(),
    startPractice: vi.fn(),
    togglePause: vi.fn(),
    restartPractice: vi.fn(),
    setTempoScale: vi.fn(),
    setWaitMode: vi.fn(),
    setMetronomeEnabled: vi.fn(),
    setLoopRange: vi.fn(),
    triggerVirtualPad: vi.fn(),
    guidedStage,
    introTargetPad,
    introConfirmedPad,
    introStepIndex,
    introTotalSteps: 2,
    activeLessonPadIds: ['snare', 'kick'],
    pauseMenuOpen,
    setPauseMenuOpen: vi.fn(),
    setOverlayModalOpen: vi.fn(),
    muteUserHitSynthOnMidi: true,
    setMuteUserHitSynthOnMidi: vi.fn(),
    guidedFlowEnabled: guidedStage !== 'free',
    setGuidedFlowEnabled: vi.fn(),
    startWatchAndListen: vi.fn(),
    startYourTurn: vi.fn(),
    skipIntro: vi.fn(),
    triggerHandsFreeAction: vi.fn(),
    mutedPads: [],
    toggleMutePad: vi.fn(),
    clearMutedPads: vi.fn(),
    gapClickMode: 'off',
    setGapClickMode: vi.fn(),
    autoSpeedUpEnabled: false,
    setAutoSpeedUpEnabled: vi.fn(),
    lastAutoSpeedUpPct: null,
    backingTrackEnabled: false,
    setBackingTrackEnabled: vi.fn(),
    backingTrackVolume: 0.55,
    setBackingTrackVolume: vi.fn(),
    calibrationState: {
      active: false,
      beatIndex: 0,
      totalBeats: 8,
      hitsCount: 0,
      measuredOffsetMs: null,
      statusText: null,
    },
    startLatencyCalibration: vi.fn(),
    cancelLatencyCalibration: vi.fn(),
    createCustomLesson: vi.fn((l) => l),
    analytics: {
      streakDays: 2,
      lastPracticeDate: '2026-01-01',
      totalPracticeSeconds: 180,
      totalSessions: 4,
      perPadStats: {
        hihat: { hit: 10, miss: 1, deltaSumMs: 10, deltaCount: 10 },
        hihat_pedal: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
        crash: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
        snare: { hit: 8, miss: 2, deltaSumMs: -20, deltaCount: 8 },
        tom1: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
        kick: { hit: 9, miss: 0, deltaSumMs: 0, deltaCount: 9 },
        tom2: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
        tom3: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
        ride: { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 },
      },
    },
    resetAnalytics: vi.fn(),
    handsFreePauseEnabled: true,
    setHandsFreePauseEnabled: vi.fn(),
    activeSection: 'watch_try',
    completedSections: [],
    selectSection: vi.fn(),
    advanceToNextSection: vi.fn(() => true),
    skipToPlay: vi.fn(),
  };
}

describe('App completion summary gating and v2 guided states', () => {
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => null,
    );
  });

  it('does NOT open SessionSummaryModal when a demo run completes', () => {
    mockUseDrumTrainer.mockReturnValue(
      buildTrainerState({ phase: 'completed', isDemo: true, guidedStage: 'free' }),
    );
    render(<App initialScreen="practice" />);
    expect(screen.queryByTestId('session-summary-modal')).not.toBeInTheDocument();
  });

  it('opens SessionSummaryModal when a free practice run completes', () => {
    mockUseDrumTrainer.mockReturnValue(
      buildTrainerState({ phase: 'completed', isDemo: false, guidedStage: 'free' }),
    );
    render(<App initialScreen="practice" />);
    expect(screen.getByTestId('session-summary-modal')).toBeInTheDocument();
  });

  it('opens SessionSummaryModal when guidedStage is summary', () => {
    mockUseDrumTrainer.mockReturnValue(
      buildTrainerState({ phase: 'completed', isDemo: false, guidedStage: 'summary' }),
    );
    render(<App initialScreen="practice" />);
    expect(screen.getByTestId('session-summary-modal')).toBeInTheDocument();
  });

  it('renders PauseMenuModal when pauseMenuOpen is true and triggers resume/replay/watch/overlay actions', () => {
    const state = buildTrainerState({
      phase: 'paused',
      guidedStage: 'play',
      pauseMenuOpen: true,
    });
    mockUseDrumTrainer.mockReturnValue(state);
    render(<App initialScreen="practice" />);

    expect(screen.getByTestId('pause-menu-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('pause-resume-btn'));
    expect(state.setPauseMenuOpen).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByTestId('pause-replay-btn'));
    expect(state.restartPractice).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('pause-watch-btn'));
    expect(state.startWatchAndListen).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('pause-mute-synth-toggle'));
    expect(state.setMuteUserHitSynthOnMidi).toHaveBeenCalledWith(false);
  });

  it('renders intro-continue-btn when intro finishes all pads and calls triggerHandsFreeAction("continue")', () => {
    const state = buildTrainerState({
      phase: 'idle',
      guidedStage: 'intro',
      introTargetPad: null,
      introConfirmedPad: null,
      introStepIndex: 2,
    });
    mockUseDrumTrainer.mockReturnValue(state);
    render(<App initialScreen="practice" />);

    const continueBtn = screen.getByTestId('intro-continue-btn');
    expect(continueBtn).toBeInTheDocument();
    fireEvent.click(continueBtn);
    expect(state.triggerHandsFreeAction).toHaveBeenCalledWith('continue');

    fireEvent.click(screen.getByTestId('intro-skip-btn'));
    expect(state.skipIntro).toHaveBeenCalledTimes(1);
  });

  it('syncs setOverlayModalOpen(true) when LessonLibraryModal or MidiSetupModal is opened', () => {
    const state = buildTrainerState({
      phase: 'idle',
      guidedStage: 'free',
    });
    mockUseDrumTrainer.mockReturnValue(state);
    render(<App initialScreen="practice" />);

    expect(state.setOverlayModalOpen).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByTestId('midi-setup-btn'));
    expect(state.setOverlayModalOpen).toHaveBeenLastCalledWith(true);
  });

  it('closes SessionSummaryModal and PauseMenuModal when returning to HomeScreen via back-to-home-btn', () => {
    const state = buildTrainerState({
      phase: 'completed',
      isDemo: false,
      guidedStage: 'free',
      pauseMenuOpen: true,
    });
    mockUseDrumTrainer.mockReturnValue(state);
    render(<App initialScreen="practice" />);

    expect(screen.getByTestId('session-summary-modal')).toBeInTheDocument();
    expect(screen.getByTestId('pause-menu-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('back-to-home-btn'));
    expect(state.setPauseMenuOpen).toHaveBeenCalledWith(false);
    expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    expect(screen.queryByTestId('session-summary-modal')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pause-menu-modal')).not.toBeInTheDocument();
    expect(state.setOverlayModalOpen).toHaveBeenLastCalledWith(true);
  });

  it('does NOT call setPauseMenuOpen(false) when returning home from auto-paused practice with pauseMenuOpen=false', () => {
    const state = buildTrainerState({
      phase: 'paused',
      isDemo: false,
      guidedStage: 'free',
      pauseMenuOpen: false,
    });
    mockUseDrumTrainer.mockReturnValue(state);
    render(<App initialScreen="practice" />);

    fireEvent.click(screen.getByTestId('back-to-home-btn'));
    expect(state.setPauseMenuOpen).not.toHaveBeenCalled();
    expect(state.setOverlayModalOpen).toHaveBeenLastCalledWith(true);
    expect(screen.getByTestId('home-screen')).toBeInTheDocument();
  });
});
