import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BUILT_IN_LESSONS } from '../../src/lessons/builtInLessons';
import { createDefaultMidiConfig } from '../../src/midi/midiMapper';
import type { UseDrumTrainerResult } from '../../src/hooks/useDrumTrainer';
import type { KitPadId, PadGlowState, PracticeSnapshot } from '../../src/types/drum';

const mockUseDrumTrainer = vi.fn<() => UseDrumTrainerResult>();

vi.mock('../../src/hooks/useDrumTrainer', () => ({
  useDrumTrainer: () => mockUseDrumTrainer(),
}));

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

function buildTrainerState(isDemo: boolean): UseDrumTrainerResult {
  const lesson = BUILT_IN_LESSONS[0];
  const snapshot: PracticeSnapshot = {
    phase: 'completed',
    isDemo,
    currentBeat: lesson.totalMeasures * lesson.beatsPerMeasure,
    totalBeats: lesson.totalMeasures * lesson.beatsPerMeasure,
    effectiveBpm: lesson.bpm,
    tempoScale: 1,
    waitMode: false,
    metronomeEnabled: true,
    loopRange: { enabled: false, startMeasure: 1, endMeasure: lesson.totalMeasures },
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
    },
  };

  return {
    lessons: BUILT_IN_LESSONS,
    activeLesson: lesson,
    records: {},
    snapshot,
    visualMode: 'waterfall',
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
    removeImportedLesson: vi.fn(),
    startPractice: vi.fn(),
    togglePause: vi.fn(),
    restartPractice: vi.fn(),
    setTempoScale: vi.fn(),
    setWaitMode: vi.fn(),
    setMetronomeEnabled: vi.fn(),
    setLoopRange: vi.fn(),
    triggerVirtualPad: vi.fn(),
  };
}

describe('App completion summary gating', () => {
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => null,
    );
  });

  it('does NOT open SessionSummaryModal when a demo run completes', () => {
    mockUseDrumTrainer.mockReturnValue(buildTrainerState(true));
    render(<App />);
    expect(screen.queryByTestId('session-summary-modal')).not.toBeInTheDocument();
  });

  it('opens SessionSummaryModal when a practice run completes', () => {
    mockUseDrumTrainer.mockReturnValue(buildTrainerState(false));
    render(<App />);
    expect(screen.getByTestId('session-summary-modal')).toBeInTheDocument();
  });
});
