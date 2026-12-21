import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createAudioTrackPlayer,
  type AudioTrackPlayer,
} from '../audio/audioTrackPlayer';
import {
  createBackingTrackSynth,
  type BackingTrackSynth,
} from '../audio/backingTrackSynth';
import { createRealBandSynth, type RealBandSynth } from '../audio/realBandSynth';
import { createDrumSynth, type DrumSynth } from '../audio/drumSynth';
import { createPracticeEngine, type PracticeEngine } from '../engine/practiceEngine';
import { BUILT_IN_LESSONS } from '../lessons/builtInLessons';
import { BUILT_IN_SONGS } from '../lessons/builtInSongs';
import { parseSmfToLesson } from '../lessons/smfParser';
import { createPlatformBleMidiAdapter } from '../midi/capacitorBleMidiAdapter';
import { MidiRouter, VOICE_TO_PAD } from '../midi/midiMapper';
import { createWebMidiAdapter } from '../midi/webMidiAdapter';
import {
  deleteImportedLesson,
  loadImportedLessons,
  loadLessonRecords,
  loadMidiConfig,
  loadPracticeAnalytics,
  loadUserPreferences,
  recordPracticeSession,
  resetLessonHighAccuracyStreak,
  resetPracticeAnalytics,
  saveImportedLesson,
  saveLessonRecord,
  saveMidiConfig,
  saveUserPreferences,
} from '../storage/persistence';
import type {
  DrumHitEvent,
  DrumVoice,
  GapClickMode,
  GuidedStage,
  KitPadId,
  LatencyCalibrationState,
  Lesson,
  LessonNote,
  LessonRecord,
  LessonSectionId,
  LessonSectionMeta,
  MidiAdapter,
  MidiAdapterStatus,
  MidiMappingConfig,
  PadGlowState,
  PracticeAnalytics,
  PracticeSnapshot,
  RawMidiMessage,
  RawMidiMonitorEntry,
  UserPreferences,
  VisualMode,
} from '../types/drum';

export const LESSON_SECTIONS: readonly LessonSectionMeta[] = [
  {
    id: 'watch_try',
    order: 1,
    label: 'İzle & Dene',
    shortLabel: 'İzle',
    visualMode: 'grid',
    tempoScale: 0.85,
    backingTrackDefault: true,
    measureLimit: 2,
  },
  {
    id: 'groove_grid',
    order: 2,
    label: 'Temel & Groove',
    shortLabel: 'Groove',
    visualMode: 'grid',
    tempoScale: 0.9,
    backingTrackDefault: true,
  },
  {
    id: 'read_play',
    order: 3,
    label: 'Nota Oku & Çal',
    shortLabel: 'Nota',
    visualMode: 'staff',
    tempoScale: 1.0,
    backingTrackDefault: true,
  },
  {
    id: 'perform',
    order: 4,
    label: 'Performans',
    shortLabel: 'Performans',
    visualMode: 'grid',
    tempoScale: 1.0,
    backingTrackDefault: true,
  },
];

export interface UseDrumTrainerResult {
  lessons: Lesson[];
  activeLesson: Lesson;
  records: Record<string, LessonRecord>;
  snapshot: PracticeSnapshot;
  visualMode: VisualMode;
  setVisualMode: (mode: VisualMode) => void;
  volume: number;
  setVolume: (v: number) => void;
  padGlows: Record<KitPadId, PadGlowState>;
  midiConfig: MidiMappingConfig;
  bleStatus: MidiAdapterStatus;
  usbStatus: MidiAdapterStatus;
  usbPorts: Array<{ id: string; name: string }>;
  rawMonitor: RawMidiMonitorEntry[];
  learningVoice: DrumVoice | null;
  startMidiLearn: (voice: DrumVoice) => void;
  cancelMidiLearn: () => void;
  connectBle: (scanAllDevices?: boolean) => Promise<void>;
  disconnectBle: () => Promise<void>;
  connectUsb: (portId?: string) => Promise<void>;
  disconnectUsb: () => Promise<void>;
  updateMidiConfig: (patch: Partial<MidiMappingConfig>) => void;
  resetMidiDefaults: () => void;
  selectLesson: (lessonId: string) => void;
  importMidiFile: (file: File) => Promise<Lesson>;
  importAudioTrack: (file: File, bpm?: number) => Lesson;
  removeImportedLesson: (lessonId: string) => void;
  startPractice: (demo?: boolean) => void;
  togglePause: () => void;
  restartPractice: () => void;
  setTempoScale: (scale: number) => void;
  setWaitMode: (enabled: boolean) => void;
  setMetronomeEnabled: (enabled: boolean) => void;
  setLoopRange: (startMeasure: number, endMeasure: number, enabled: boolean) => void;
  triggerVirtualPad: (
    voice: DrumVoice,
    velocity?: number,
    source?: 'touch' | 'keyboard',
  ) => void;
  guidedStage: GuidedStage;
  introTargetPad: KitPadId | null;
  introConfirmedPad: KitPadId | null;
  introStepIndex: number;
  introTotalSteps: number;
  activeLessonPadIds: KitPadId[];
  pauseMenuOpen: boolean;
  setPauseMenuOpen: (open: boolean) => void;
  setOverlayModalOpen: (open: boolean) => void;
  muteUserHitSynthOnMidi: boolean;
  setMuteUserHitSynthOnMidi: (mute: boolean) => void;
  guidedFlowEnabled: boolean;
  setGuidedFlowEnabled: (enabled: boolean) => void;
  startWatchAndListen: () => void;
  startYourTurn: () => void;
  skipIntro: () => void;
  triggerHandsFreeAction: (action: 'continue' | 'replay') => void;
  mutedPads: KitPadId[];
  toggleMutePad: (padId: KitPadId) => void;
  clearMutedPads: () => void;
  gapClickMode: GapClickMode;
  setGapClickMode: (mode: GapClickMode) => void;
  autoSpeedUpEnabled: boolean;
  setAutoSpeedUpEnabled: (enabled: boolean) => void;
  lastAutoSpeedUpPct: number | null;
  backingTrackEnabled: boolean;
  setBackingTrackEnabled: (enabled: boolean) => void;
  backingTrackVolume: number;
  setBackingTrackVolume: (volume: number) => void;
  calibrationState: LatencyCalibrationState;
  startLatencyCalibration: () => void;
  cancelLatencyCalibration: () => void;
  createCustomLesson: (lesson: Lesson) => Lesson;
  analytics: PracticeAnalytics;
  resetAnalytics: () => void;
  handsFreePauseEnabled: boolean;
  setHandsFreePauseEnabled: (enabled: boolean) => void;
  activeSection: LessonSectionId;
  completedSections: LessonSectionId[];
  selectSection: (
    sectionId: LessonSectionId,
    options?: { autoStart?: boolean },
  ) => void;
  advanceToNextSection: () => boolean;
  skipToPlay: () => void;
}

const ALL_PADS: KitPadId[] = [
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

const CANONICAL_INTRO_PAD_ORDER: KitPadId[] = [
  'snare',
  'kick',
  'hihat',
  'hihat_pedal',
  'crash',
  'tom1',
  'tom2',
  'tom3',
  'ride',
];

const INTRO_CONFIRM_DELAY_MS = 550;
const HANDS_FREE_DEBOUNCE_MS = 350;
const CALIBRATION_BEAT_INTERVAL_MS = 666.67;
const CALIBRATION_FINALIZE_DELAY_MS = 250;

const INITIAL_CALIBRATION_STATE: LatencyCalibrationState = {
  active: false,
  beatIndex: 0,
  totalBeats: 8,
  hitsCount: 0,
  measuredOffsetMs: null,
  statusText: null,
};

function computeActiveLessonPadIds(lesson: Lesson): KitPadId[] {
  const padSet = new Set<KitPadId>();
  for (const note of lesson.notes) {
    padSet.add(VOICE_TO_PAD[note.voice]);
  }
  return CANONICAL_INTRO_PAD_ORDER.filter((padId) => padSet.has(padId));
}

function cleanAudioFileTitle(fileName: string): string {
  const stripped = fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return stripped.length > 0 ? stripped : 'Özel MP3 Parçası';
}

function buildPlayAlongGrooveNotes(lessonId: string, totalMeasures = 16): LessonNote[] {
  const notes: LessonNote[] = [];
  let seq = 1;
  const push = (beat: number, voice: DrumVoice, velocity: number, accent = false) => {
    notes.push({
      id: `${lessonId}-n${seq}`,
      beat: Math.round(beat * 1000) / 1000,
      voice,
      velocity,
      ...(accent ? { accent: true } : {}),
    });
    seq += 1;
  };

  for (let m = 0; m < totalMeasures; m += 1) {
    const base = m * 4;
    const isSectionStart = m % 4 === 0;
    const isFillMeasure = m === 7 || m === 15;

    for (let step = 0; step < 8; step += 1) {
      const offset = step * 0.5;
      if (isFillMeasure && offset >= 2) break;
      if (step === 0 && isSectionStart) {
        push(base, 'crash', 116, true);
      } else {
        push(base + offset, 'hihat_closed', step % 2 === 0 ? 96 : 80);
      }
    }

    push(base, 'kick', 112);
    push(base + 1, 'snare', 106);

    if (isFillMeasure) {
      push(base + 2, 'tom1', 104);
      push(base + 2.5, 'tom2', 104);
      push(base + 3, 'tom3', 108);
      push(base + 3.5, 'snare', 110);
    } else {
      push(base + 2, 'kick', 108);
      if (m % 2 === 1) {
        push(base + 2.5, 'kick', 102);
      }
      push(base + 3, 'snare', 108);
    }
  }

  return notes;
}

const NORMAL_GLOW_DECAY_MS = 280;
const OPEN_HIHAT_GLOW_DECAY_MS = 520;
const MAX_MONITOR_ENTRIES = 15;

const KEYBOARD_VOICE_MAP: Record<string, DrumVoice> = {
  j: 'hihat_closed',
  u: 'hihat_open',
  c: 'hihat_pedal',
  y: 'crash',
  f: 'snare',
  r: 'snare_rim',
  g: 'tom1',
  ' ': 'kick',
  b: 'kick',
  h: 'tom2',
  n: 'tom3',
  i: 'ride',
};

interface InternalGlowEntry {
  peakIntensity: number;
  intensity: number;
  lastHitMs: number;
  isOpenHiHat: boolean;
  isPedalChick: boolean;
  isGuidePulse: boolean;
}

type InternalGlowMap = Record<KitPadId, InternalGlowEntry>;

function createInitialGlowMap(): InternalGlowMap {
  const map = {} as InternalGlowMap;
  for (const padId of ALL_PADS) {
    map[padId] = {
      peakIntensity: 0,
      intensity: 0,
      lastHitMs: 0,
      isOpenHiHat: false,
      isPedalChick: false,
      isGuidePulse: false,
    };
  }
  return map;
}

function toPublicGlows(map: InternalGlowMap): Record<KitPadId, PadGlowState> {
  const out = {} as Record<KitPadId, PadGlowState>;
  for (const padId of ALL_PADS) {
    const entry = map[padId];
    out[padId] = {
      intensity: entry.intensity,
      lastHitMs: entry.lastHitMs,
      isOpenHiHat: entry.isOpenHiHat,
      isPedalChick: entry.isPedalChick,
      isGuidePulse: entry.isGuidePulse,
    };
  }
  return out;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    Boolean(el.isContentEditable)
  );
}

export function useDrumTrainer(): UseDrumTrainerResult {
  const initialPrefsRef = useRef<UserPreferences | null>(null);
  if (!initialPrefsRef.current) {
    initialPrefsRef.current = loadUserPreferences();
  }
  const initialPrefs = initialPrefsRef.current;

  const initialMidiConfigRef = useRef<MidiMappingConfig | null>(null);
  if (!initialMidiConfigRef.current) {
    initialMidiConfigRef.current = loadMidiConfig();
  }

  const [importedLessons, setImportedLessons] = useState<Lesson[]>(() =>
    loadImportedLessons(),
  );
  const [customAudioLessons, setCustomAudioLessons] = useState<Lesson[]>([]);
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const customAudioSeqRef = useRef(0);
  const lessons = useMemo<Lesson[]>(
    () => [
      ...BUILT_IN_LESSONS,
      ...BUILT_IN_SONGS,
      ...importedLessons,
      ...customAudioLessons,
    ],
    [customAudioLessons, importedLessons],
  );
  const lessonsRef = useRef<Lesson[]>(lessons);
  lessonsRef.current = lessons;

  const [activeLesson, setActiveLesson] = useState<Lesson>(
    () => BUILT_IN_LESSONS[0],
  );
  const activeLessonRef = useRef<Lesson>(activeLesson);
  activeLessonRef.current = activeLesson;

  const activeLessonPadIds = useMemo<KitPadId[]>(
    () => computeActiveLessonPadIds(activeLesson),
    [activeLesson],
  );
  const activeLessonPadIdsRef = useRef<KitPadId[]>(activeLessonPadIds);
  activeLessonPadIdsRef.current = activeLessonPadIds;

  const [records, setRecords] = useState<Record<string, LessonRecord>>(() =>
    loadLessonRecords(),
  );
  const [activeSection, setActiveSection] = useState<LessonSectionId>(() =>
    initialPrefs.guidedFlowEnabled ? 'watch_try' : 'groove_grid',
  );
  const activeSectionRef = useRef<LessonSectionId>(activeSection);
  const completedSections = useMemo<LessonSectionId[]>(
    () => records[activeLesson.id]?.completedSections ?? [],
    [records, activeLesson.id],
  );
  const [analytics, setAnalytics] = useState<PracticeAnalytics>(() =>
    loadPracticeAnalytics(),
  );
  const [prefs, setPrefs] = useState<UserPreferences>(initialPrefs);
  const prefsRef = useRef<UserPreferences>(prefs);
  prefsRef.current = prefs;

  const [mutedPads, setMutedPads] = useState<KitPadId[]>([]);
  const mutedPadsRef = useRef<KitPadId[]>([]);
  const [lastAutoSpeedUpPct, setLastAutoSpeedUpPct] = useState<number | null>(null);
  const [calibrationState, setCalibrationState] = useState<LatencyCalibrationState>(
    INITIAL_CALIBRATION_STATE,
  );
  const calibrationActiveRef = useRef<boolean>(false);
  const calibrationTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const calibrationBeatTimesRef = useRef<number[]>([]);
  const calibrationHitTimesRef = useRef<number[]>([]);
  const activeAccumMsRef = useRef<number>(0);
  const activeSegmentStartMsRef = useRef<number | null>(null);
  const hasSessionClockRef = useRef<boolean>(false);

  const [guidedStage, setGuidedStage] = useState<GuidedStage>(() =>
    initialPrefs.guidedFlowEnabled ? 'intro' : 'free',
  );
  const guidedStageRef = useRef<GuidedStage>(guidedStage);

  const [introStepIndex, setIntroStepIndex] = useState<number>(0);
  const introStepIndexRef = useRef<number>(introStepIndex);

  const [introTargetPad, setIntroTargetPad] = useState<KitPadId | null>(() =>
    initialPrefs.guidedFlowEnabled ? (activeLessonPadIds[0] ?? null) : null,
  );
  const introTargetPadRef = useRef<KitPadId | null>(introTargetPad);

  const [introConfirmedPad, setIntroConfirmedPad] = useState<KitPadId | null>(null);
  const introConfirmedPadRef = useRef<KitPadId | null>(introConfirmedPad);

  const [pauseMenuOpen, setPauseMenuOpenState] = useState<boolean>(false);
  const pauseMenuOpenRef = useRef<boolean>(false);

  const overlayModalOpenRef = useRef<boolean>(false);
  const introTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedLoopRef = useRef<{
    enabled: boolean;
    startMeasure: number;
    endMeasure: number;
  } | null>(null);
  const lastHandsFreeAtRef = useRef<number>(-Infinity);

  const [midiConfig, setMidiConfig] = useState<MidiMappingConfig>(
    initialMidiConfigRef.current,
  );
  const midiConfigRef = useRef<MidiMappingConfig>(midiConfig);
  midiConfigRef.current = midiConfig;

  const synthRef = useRef<DrumSynth | null>(null);
  if (!synthRef.current) {
    synthRef.current = createDrumSynth();
    synthRef.current.setVolume(initialPrefs.volume);
  }
  const backingSynthRef = useRef<RealBandSynth | BackingTrackSynth | null>(null);
  const audioTrackPlayerRef = useRef<AudioTrackPlayer | null>(null);

  const routerRef = useRef<MidiRouter | null>(null);
  if (!routerRef.current) {
    routerRef.current = new MidiRouter(initialMidiConfigRef.current);
  }

  const bleAdapterRef = useRef<MidiAdapter | null>(null);
  if (!bleAdapterRef.current) {
    bleAdapterRef.current = createPlatformBleMidiAdapter();
  }

  const usbAdapterRef = useRef<
    (MidiAdapter & { listInputPorts(): Promise<Array<{ id: string; name: string }>> }) | null
  >(null);
  if (!usbAdapterRef.current) {
    usbAdapterRef.current = createWebMidiAdapter();
  }

  const [bleStatus, setBleStatus] = useState<MidiAdapterStatus>(() =>
    bleAdapterRef.current!.getStatus(),
  );
  const [usbStatus, setUsbStatus] = useState<MidiAdapterStatus>(() =>
    usbAdapterRef.current!.getStatus(),
  );
  const [usbPorts, setUsbPorts] = useState<Array<{ id: string; name: string }>>([]);
  const [rawMonitor, setRawMonitor] = useState<RawMidiMonitorEntry[]>([]);
  const [learningVoice, setLearningVoice] = useState<DrumVoice | null>(null);
  const learningVoiceRef = useRef<DrumVoice | null>(null);
  learningVoiceRef.current = learningVoice;

  const glowMapRef = useRef<InternalGlowMap>(createInitialGlowMap());
  const [padGlows, setPadGlows] = useState<Record<KitPadId, PadGlowState>>(() =>
    toPublicGlows(glowMapRef.current),
  );

  const monitorSeqRef = useRef(0);

  const triggerGlow = useCallback(
    (voice: DrumVoice, velocity: number, nowMs: number) => {
      const padId = VOICE_TO_PAD[voice];
      const intensity = clamp(velocity / 127, 0.28, 1);
      const map = glowMapRef.current;

      if (voice === 'hihat_closed') {
        map.hihat = {
          ...map.hihat,
          peakIntensity: intensity,
          intensity,
          lastHitMs: nowMs,
          isOpenHiHat: false,
        };
      } else if (voice === 'hihat_open') {
        map.hihat = {
          ...map.hihat,
          peakIntensity: intensity,
          intensity,
          lastHitMs: nowMs,
          isOpenHiHat: true,
        };
      } else if (voice === 'hihat_pedal') {
        map.hihat_pedal = {
          ...map.hihat_pedal,
          peakIntensity: intensity,
          intensity,
          lastHitMs: nowMs,
          isPedalChick: true,
        };
        if (map.hihat.isOpenHiHat) {
          map.hihat = {
            ...map.hihat,
            peakIntensity: 0,
            intensity: 0,
            isOpenHiHat: false,
          };
        }
      } else {
        map[padId] = {
          ...map[padId],
          peakIntensity: intensity,
          intensity,
          lastHitMs: nowMs,
        };
      }

      setPadGlows(toPublicGlows(map));
    },
    [],
  );

  const createEngineForLesson = useCallback((lesson: Lesson): PracticeEngine => {
    const p = prefsRef.current;
    const cfg = midiConfigRef.current;
    const hasAudioTrack = Boolean(lesson.audioTrack);
    return createPracticeEngine(lesson, {
      tempoScale: p.tempoScale,
      waitMode: p.waitMode,
      metronomeEnabled: p.metronomeEnabled,
      latencyOffsetMs: cfg.latencyOffsetMs,
      relaxedHiHatScoring: cfg.relaxedHiHatScoring,
      gapClickMode: p.gapClickMode,
      mutedPads: mutedPadsRef.current,
      onMetronomeBeat: (_beatIndex, isAccent) => {
        synthRef.current?.playMetronomeClick(isAccent);
      },
      onBackingBeat: hasAudioTrack
        ? () => {}
        : (measureIndex, beatInMeasure) => {
            backingSynthRef.current?.scheduleBeat({
              category: lesson.category,
              measureIndex,
              beatInMeasure,
              bpm: lesson.bpm,
              tempoScale: prefsRef.current.tempoScale,
            });
          },
      onBackingEvent: hasAudioTrack
        ? () => {}
        : (ev) => {
            const b = backingSynthRef.current;
            if (b && 'playNoteEvent' in b) {
              b.playNoteEvent(ev, lesson.bpm, prefsRef.current.tempoScale);
            }
          },
      onDemoTrigger: (note: LessonNote) => {
        const vel = note.velocity ?? 100;
        synthRef.current?.playVoice(note.voice, vel);
        triggerGlow(note.voice, vel, performance.now());
      },
    });
  }, [triggerGlow]);

  const engineRef = useRef<PracticeEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = createEngineForLesson(activeLesson);
  }

  const [snapshot, setSnapshot] = useState<PracticeSnapshot>(() =>
    engineRef.current!.getSnapshot(),
  );
  const prevPhaseRef = useRef<PracticeSnapshot['phase']>(snapshot.phase);

  const clearIntroTimer = useCallback(() => {
    if (introTimerRef.current !== null) {
      clearTimeout(introTimerRef.current);
      introTimerRef.current = null;
    }
  }, []);

  const clearCalibrationTimers = useCallback(() => {
    for (const timerId of calibrationTimersRef.current) {
      clearTimeout(timerId);
    }
    calibrationTimersRef.current = [];
  }, []);

  useEffect(() => {
    const backing = createRealBandSynth(
      () => synthRef.current!.getAudioContext(),
      {
        ownsContext: false,
        fallbackSynth: createBackingTrackSynth(
          () => synthRef.current!.getAudioContext(),
          { ownsContext: false },
        ),
      },
    );
    backing.setEnabled(prefsRef.current.backingTrackEnabled);
    backing.setVolume(prefsRef.current.backingTrackVolume);
    backingSynthRef.current = backing;

    const trackPlayer = createAudioTrackPlayer();
    trackPlayer.setEnabled(prefsRef.current.backingTrackEnabled);
    trackPlayer.setVolume(prefsRef.current.backingTrackVolume);
    audioTrackPlayerRef.current = trackPlayer;
    if (activeLessonRef.current.audioTrack) {
      trackPlayer.load(activeLessonRef.current.audioTrack.url);
    }

    const unlockBackingAudio = () => {
      void synthRef.current?.resume();
      if (prefsRef.current.backingTrackEnabled) {
        void backing.resume();
      }
      if ('preload' in backing) {
        void backing.preload().catch(() => {});
      }
      if (activeLessonRef.current.audioTrack) {
        trackPlayer.load(activeLessonRef.current.audioTrack.url);
        trackPlayer.unlock();
      }
    };
    window.addEventListener('pointerdown', unlockBackingAudio, {
      passive: true,
      once: true,
    });
    const trackedBlobUrls = blobUrlsRef.current;
    return () => {
      window.removeEventListener('pointerdown', unlockBackingAudio);
      backing.dispose();
      backingSynthRef.current = null;
      trackPlayer.dispose();
      audioTrackPlayerRef.current = null;
      for (const blobUrl of trackedBlobUrls) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // Ignore revoke errors on cleanup
        }
      }
      trackedBlobUrls.clear();
    };
  }, []);

  useEffect(
    () => () => {
      clearIntroTimer();
      clearCalibrationTimers();
      calibrationActiveRef.current = false;
    },
    [clearCalibrationTimers, clearIntroTimer],
  );

  const setGuidedStageSync = useCallback((stage: GuidedStage) => {
    guidedStageRef.current = stage;
    setGuidedStage(stage);
  }, []);

  const setActiveSectionSync = useCallback((sectionId: LessonSectionId) => {
    activeSectionRef.current = sectionId;
    setActiveSection(sectionId);
  }, []);

  const setIntroStateSync = useCallback(
    (
      stepIndex: number,
      targetPad: KitPadId | null,
      confirmedPad: KitPadId | null,
    ) => {
      introStepIndexRef.current = stepIndex;
      introTargetPadRef.current = targetPad;
      introConfirmedPadRef.current = confirmedPad;
      setIntroStepIndex(stepIndex);
      setIntroTargetPad(targetPad);
      setIntroConfirmedPad(confirmedPad);
    },
    [],
  );

  const restoreSavedLoop = useCallback(() => {
    if (savedLoopRef.current && engineRef.current) {
      const saved = savedLoopRef.current;
      savedLoopRef.current = null;
      engineRef.current.setLoopRange(
        saved.startMeasure,
        saved.endMeasure,
        saved.enabled,
      );
    }
  }, []);

  const syncGuidePulses = useCallback((waitingPads: KitPadId[]): boolean => {
    const waitingSet = new Set(waitingPads);
    const map = glowMapRef.current;
    let changed = false;
    for (const padId of ALL_PADS) {
      const nextGuide = waitingSet.has(padId);
      if (map[padId].isGuidePulse !== nextGuide) {
        map[padId] = { ...map[padId], isGuidePulse: nextGuide };
        changed = true;
      }
    }
    return changed;
  }, []);

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      const next = { ...prefsRef.current, ...patch };
      prefsRef.current = next;
      setPrefs(next);
      saveUserPreferences(next);
    },
    [],
  );

  const cancelLatencyCalibration = useCallback(() => {
    clearCalibrationTimers();
    calibrationActiveRef.current = false;
    calibrationBeatTimesRef.current = [];
    calibrationHitTimesRef.current = [];
    setCalibrationState({ ...INITIAL_CALIBRATION_STATE });
  }, [clearCalibrationTimers]);

  const resetSessionClock = useCallback((startNowMs: number | null) => {
    activeAccumMsRef.current = 0;
    activeSegmentStartMsRef.current = startNowMs;
    hasSessionClockRef.current = startNowMs !== null;
  }, []);

  const pauseActiveSessionClock = useCallback((nowMs: number) => {
    if (activeSegmentStartMsRef.current !== null) {
      activeAccumMsRef.current += Math.max(0, nowMs - activeSegmentStartMsRef.current);
      activeSegmentStartMsRef.current = null;
    }
  }, []);

  const resumeActiveSessionClock = useCallback((nowMs: number) => {
    if (hasSessionClockRef.current && activeSegmentStartMsRef.current === null) {
      activeSegmentStartMsRef.current = nowMs;
    }
  }, []);

  const consumeActiveElapsedMs = useCallback((nowMs: number): number | null => {
    if (!hasSessionClockRef.current) {
      return null;
    }
    if (activeSegmentStartMsRef.current !== null) {
      activeAccumMsRef.current += Math.max(0, nowMs - activeSegmentStartMsRef.current);
      activeSegmentStartMsRef.current = null;
    }
    const total = activeAccumMsRef.current;
    activeAccumMsRef.current = 0;
    hasSessionClockRef.current = false;
    return total;
  }, []);

  const syncAudioTrackWithSnapshot = useCallback(
    (nextSnap: PracticeSnapshot, prevPhase: PracticeSnapshot['phase']) => {
      const player = audioTrackPlayerRef.current;
      if (!player) return;
      const lesson = activeLessonRef.current;
      const track = lesson.audioTrack;
      if (!track) {
        player.stop();
        return;
      }

      if (nextSnap.phase === 'playing') {
        if (!prefsRef.current.backingTrackEnabled) {
          player.pause();
          return;
        }
        if (prevPhase !== 'playing') {
          player.playFromBeat({
            url: track.url,
            beat: Math.max(0, nextSnap.currentBeat),
            lessonBpm: lesson.bpm,
            trackBpm: track.trackBpm,
            tempoScale: nextSnap.tempoScale,
            offsetSec: track.offsetSec,
            loop: true,
          });
        } else {
          player.syncToBeat({
            beat: Math.max(0, nextSnap.currentBeat),
            lessonBpm: lesson.bpm,
            trackBpm: track.trackBpm,
            tempoScale: nextSnap.tempoScale,
            offsetSec: track.offsetSec,
          });
        }
      } else if (nextSnap.phase === 'waiting' || nextSnap.phase === 'paused') {
        player.pause();
      } else {
        player.stop();
      }
    },
    [],
  );

  const startYourTurn = useCallback(() => {
    if (calibrationActiveRef.current) {
      cancelLatencyCalibration();
    }
    clearIntroTimer();
    restoreSavedLoop();
    pauseMenuOpenRef.current = false;
    setPauseMenuOpenState(false);
    setLastAutoSpeedUpPct(null);
    setIntroStateSync(activeLessonPadIdsRef.current.length, null, null);
    setGuidedStageSync(prefsRef.current.guidedFlowEnabled ? 'play' : 'free');

    const engine = engineRef.current;
    if (!engine) return;
    backingSynthRef.current?.stopAll();
    audioTrackPlayerRef.current?.stop();
    if (activeLessonRef.current.audioTrack) {
      audioTrackPlayerRef.current?.load(activeLessonRef.current.audioTrack.url);
      audioTrackPlayerRef.current?.unlock();
    }
    void synthRef.current?.resume();
    if (prefsRef.current.backingTrackEnabled && !activeLessonRef.current.audioTrack) {
      void backingSynthRef.current?.resume();
    }
    const now = performance.now();
    resetSessionClock(now);
    engine.start(now, { demo: false });
    const nextSnap = engine.getSnapshot();
    prevPhaseRef.current = nextSnap.phase;
    setSnapshot(nextSnap);
    if (syncGuidePulses([])) {
      setPadGlows(toPublicGlows(glowMapRef.current));
    }
  }, [
    cancelLatencyCalibration,
    clearIntroTimer,
    resetSessionClock,
    restoreSavedLoop,
    setGuidedStageSync,
    setIntroStateSync,
    syncGuidePulses,
  ]);

  const startWatchAndListen = useCallback(() => {
    if (calibrationActiveRef.current) {
      cancelLatencyCalibration();
    }
    clearIntroTimer();
    pauseMenuOpenRef.current = false;
    setPauseMenuOpenState(false);
    setLastAutoSpeedUpPct(null);
    resetSessionClock(null);
    setIntroStateSync(activeLessonPadIdsRef.current.length, null, null);

    const engine = engineRef.current;
    if (!engine) return;

    if (!savedLoopRef.current) {
      const currentLoop = engine.getSnapshot().loopRange;
      savedLoopRef.current = { ...currentLoop };
    }
    engine.setLoopRange(
      savedLoopRef.current.startMeasure,
      savedLoopRef.current.endMeasure,
      false,
    );

    setGuidedStageSync('watch');
    backingSynthRef.current?.stopAll();
    audioTrackPlayerRef.current?.stop();
    if (activeLessonRef.current.audioTrack) {
      audioTrackPlayerRef.current?.load(activeLessonRef.current.audioTrack.url);
      audioTrackPlayerRef.current?.unlock();
    }
    void synthRef.current?.resume();
    if (prefsRef.current.backingTrackEnabled && !activeLessonRef.current.audioTrack) {
      void backingSynthRef.current?.resume();
    }
    engine.start(performance.now(), { demo: true });
    const nextSnap = engine.getSnapshot();
    prevPhaseRef.current = nextSnap.phase;
    setSnapshot(nextSnap);
    if (syncGuidePulses([])) {
      setPadGlows(toPublicGlows(glowMapRef.current));
    }
  }, [
    cancelLatencyCalibration,
    clearIntroTimer,
    resetSessionClock,
    setGuidedStageSync,
    setIntroStateSync,
    syncGuidePulses,
  ]);

  const skipIntro = useCallback(() => {
    clearIntroTimer();
    startWatchAndListen();
  }, [clearIntroTimer, startWatchAndListen]);

  const syncSnapshotAndRecords = useCallback(
    (nextSnap: PracticeSnapshot) => {
      const prevPhase = prevPhaseRef.current;
      prevPhaseRef.current = nextSnap.phase;
      setSnapshot(nextSnap);
      syncAudioTrackWithSnapshot(nextSnap, prevPhase);

      if (nextSnap.phase === 'completed' && prevPhase !== 'completed') {
        backingSynthRef.current?.stopAll();
        audioTrackPlayerRef.current?.stop();

        if (nextSnap.isDemo) {
          restoreSavedLoop();
          if (guidedStageRef.current === 'watch') {
            startYourTurn();
          }
        } else {
          const elapsedMs = consumeActiveElapsedMs(performance.now());
          const durationSec =
            elapsedMs !== null
              ? Math.max(1, Math.round(elapsedMs / 1000))
              : Math.max(
                  1,
                  Math.round(
                    (nextSnap.totalBeats * 60) / Math.max(1, nextSnap.effectiveBpm),
                  ),
                );

          try {
            const nextRecords = saveLessonRecord(
              nextSnap.stats,
              activeLessonRef.current.id,
              activeSectionRef.current,
            );
            setRecords(nextRecords);
            const nextAnalytics = recordPracticeSession(
              nextSnap.stats,
              durationSec,
            );
            setAnalytics(nextAnalytics);

            if (
              prefsRef.current.autoSpeedUpEnabled &&
              (nextRecords[activeLessonRef.current.id]?.consecutiveHighAccuracy ?? 0) >=
                2
            ) {
              if (prefsRef.current.tempoScale < 1.25) {
                const nextScale = clamp(
                  Math.round((prefsRef.current.tempoScale + 0.05) * 100) / 100,
                  0.5,
                  1.25,
                );
                updatePreferences({ tempoScale: nextScale });
                engineRef.current?.setTempoScale(nextScale, performance.now());
                if (engineRef.current) {
                  setSnapshot(engineRef.current.getSnapshot());
                }
                setLastAutoSpeedUpPct(Math.round(nextScale * 100));
              }
              setRecords(
                resetLessonHighAccuracyStreak(activeLessonRef.current.id),
              );
            }
          } catch (err) {
            console.warn('Ders kaydı saklanamadı:', err);
          }
          if (guidedStageRef.current === 'play') {
            setGuidedStageSync('summary');
          }
        }
      }
    },
    [
      consumeActiveElapsedMs,
      restoreSavedLoop,
      setGuidedStageSync,
      startYourTurn,
      syncAudioTrackWithSnapshot,
      updatePreferences,
    ],
  );

  // Main requestAnimationFrame loop for engine ticking and pad glow decay
  useEffect(() => {
    let rafId = 0;

    const frame = () => {
      const now = performance.now();
      const engine = engineRef.current;
      let guideChanged = false;

      if (engine) {
        const current = engine.getSnapshot();
        if (
          current.phase === 'count_in' ||
          current.phase === 'playing' ||
          current.phase === 'waiting'
        ) {
          const nextSnap = engine.tick(now);
          syncSnapshotAndRecords(nextSnap);
          guideChanged = syncGuidePulses(nextSnap.waitingPadIds);
        } else {
          guideChanged = syncGuidePulses([]);
        }
      }

      const map = glowMapRef.current;
      let glowChanged = guideChanged;
      for (const padId of ALL_PADS) {
        const entry = map[padId];
        if (entry.intensity > 0) {
          const decayMs =
            padId === 'hihat' && entry.isOpenHiHat
              ? OPEN_HIHAT_GLOW_DECAY_MS
              : NORMAL_GLOW_DECAY_MS;
          const elapsed = Math.max(0, now - entry.lastHitMs);
          const remaining = clamp(1 - elapsed / decayMs, 0, 1);
          const nextIntensity =
            remaining <= 0.01 ? 0 : Math.round(entry.peakIntensity * remaining * 1000) / 1000;

          if (nextIntensity !== entry.intensity) {
            map[padId] = {
              ...entry,
              intensity: nextIntensity,
              ...(nextIntensity === 0
                ? { isOpenHiHat: false, isPedalChick: false, peakIntensity: 0 }
                : {}),
            };
            glowChanged = true;
          }
        }
      }

      if (glowChanged) {
        setPadGlows(toPublicGlows(map));
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [syncGuidePulses, syncSnapshotAndRecords]);

  // MIDI adapter subscriptions and cleanup
  useEffect(() => {
    const ble = bleAdapterRef.current!;
    const usb = usbAdapterRef.current!;
    const router = routerRef.current!;

    if (usb.isSupported()) {
      usb
        .listInputPorts()
        .then((ports) => setUsbPorts(ports))
        .catch((err) => console.warn('USB MIDI portları listelenemedi:', err));
    }

    const handleRawMessage = (msg: RawMidiMessage) => {
      const pendingLearn = learningVoiceRef.current;

      if (pendingLearn && msg.type === 'note_on' && msg.velocity > 0) {
        const nextCfg = router.setNoteMapping(msg.note, pendingLearn);
        midiConfigRef.current = nextCfg;
        setMidiConfig(nextCfg);
        setLearningVoice(null);
        saveMidiConfig(nextCfg);

        monitorSeqRef.current += 1;
        const entry: RawMidiMonitorEntry = {
          id: `raw-${monitorSeqRef.current}`,
          timestampMs: msg.timestampMs,
          source: msg.source,
          kind: msg.type,
          channel: msg.channel,
          data1: msg.note,
          data2: msg.velocity,
          mappedVoice: pendingLearn,
        };
        setRawMonitor((prev) => [entry, ...prev].slice(0, MAX_MONITOR_ENTRIES));

        void synthRef.current?.resume();
        synthRef.current?.playVoice(pendingLearn, msg.velocity);
        triggerGlow(pendingLearn, msg.velocity, performance.now());
        return;
      }

      const hit = router.route(msg);

      monitorSeqRef.current += 1;
      const entry: RawMidiMonitorEntry = {
        id: `raw-${monitorSeqRef.current}`,
        timestampMs: msg.timestampMs,
        source: msg.source,
        kind: msg.type,
        channel: msg.channel,
        data1: msg.type === 'cc' ? msg.controller : msg.note,
        data2:
          msg.type === 'cc'
            ? msg.value
            : msg.type === 'note_on'
              ? msg.velocity
              : 0,
        mappedVoice: hit?.voice ?? null,
      };
      setRawMonitor((prev) => [entry, ...prev].slice(0, MAX_MONITOR_ENTRIES));

      if (!hit) return;

      if (!prefsRef.current.muteUserHitSynthOnMidi) {
        void synthRef.current?.resume();
        synthRef.current?.playVoice(hit.voice, hit.velocity);
      }
      triggerGlow(hit.voice, hit.velocity, performance.now());
      processUserPadHitRef.current(hit);
    };

    const unsubBleMsg = ble.onMessage(handleRawMessage);
    const unsubUsbMsg = usb.onMessage(handleRawMessage);
    const unsubBleStatus = ble.onStatusChange((status) => setBleStatus(status));
    const unsubUsbStatus = usb.onStatusChange((status) => {
      setUsbStatus(status);
      if (usb.isSupported()) {
        usb
          .listInputPorts()
          .then((ports) => setUsbPorts(ports))
          .catch((err) => console.warn('USB MIDI port güncelleme hatası:', err));
      }
    });

    return () => {
      unsubBleMsg();
      unsubUsbMsg();
      unsubBleStatus();
      unsubUsbStatus();
      void ble.disconnect().catch((err) => console.warn('BLE kapatma hatası:', err));
      void usb.disconnect().catch((err) => console.warn('USB kapatma hatası:', err));
      synthRef.current?.dispose();
    };
  }, [triggerGlow]);

  const setVisualMode = useCallback(
    (mode: VisualMode) => {
      updatePreferences({ visualMode: mode });
    },
    [updatePreferences],
  );

  const setVolume = useCallback(
    (v: number) => {
      const clamped = clamp(v, 0, 1);
      synthRef.current?.setVolume(clamped);
      updatePreferences({ volume: clamped });
    },
    [updatePreferences],
  );

  const triggerVirtualPad = useCallback(
    (
      voice: DrumVoice,
      velocity = 110,
      source: 'touch' | 'keyboard' = 'touch',
    ) => {
      const now = performance.now();
      const clampedVel = clamp(Math.round(velocity), 1, 127);

      void synthRef.current?.resume();
      synthRef.current?.playVoice(voice, clampedVel);
      triggerGlow(voice, clampedVel, now);

      const hit: DrumHitEvent = {
        voice,
        padId: VOICE_TO_PAD[voice],
        velocity: clampedVel,
        timestampMs: now,
        source,
      };

      processUserPadHitRef.current(hit);
    },
    [triggerGlow],
  );

  // Keyboard shortcuts matching PAD_META
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (overlayModalOpenRef.current) {
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();
      if (pauseMenuOpenRef.current) {
        if (key === ' ' || key === 'enter') {
          return;
        }
        const targetEl = event.target as HTMLElement | null;
        if (
          targetEl &&
          typeof targetEl === 'object' &&
          (targetEl.tagName === 'BUTTON' ||
            targetEl.tagName === 'A' ||
            (typeof targetEl.closest === 'function' &&
              targetEl.closest('button, a, input, select, textarea') !== null))
        ) {
          return;
        }
      }

      const voice = KEYBOARD_VOICE_MAP[key];
      if (!voice) return;

      if (key === ' ') {
        event.preventDefault();
      }
      triggerVirtualPad(voice, 110, 'keyboard');
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [triggerVirtualPad]);

  const startMidiLearn = useCallback((voice: DrumVoice) => {
    setLearningVoice(voice);
  }, []);

  const cancelMidiLearn = useCallback(() => {
    setLearningVoice(null);
  }, []);

  const connectBle = useCallback(async (scanAllDevices?: boolean) => {
    void synthRef.current?.resume();
    void backingSynthRef.current?.resume();
    await bleAdapterRef.current!.connect({ scanAllDevices });
  }, []);

  const disconnectBle = useCallback(async () => {
    await bleAdapterRef.current!.disconnect();
  }, []);

  const connectUsb = useCallback(async (portId?: string) => {
    void synthRef.current?.resume();
    void backingSynthRef.current?.resume();
    const usb = usbAdapterRef.current!;
    await usb.connect({ portId });
    if (usb.isSupported()) {
      const ports = await usb.listInputPorts();
      setUsbPorts(ports);
    }
  }, []);

  const disconnectUsb = useCallback(async () => {
    await usbAdapterRef.current!.disconnect();
  }, []);

  const updateMidiConfig = useCallback((patch: Partial<MidiMappingConfig>) => {
    const nextCfg = routerRef.current!.updateConfig(patch);
    midiConfigRef.current = nextCfg;
    setMidiConfig(nextCfg);
    engineRef.current?.setMidiOptions({
      latencyOffsetMs: nextCfg.latencyOffsetMs,
      relaxedHiHatScoring: nextCfg.relaxedHiHatScoring,
    });
    saveMidiConfig(nextCfg);
  }, []);

  const resetMidiDefaults = useCallback(() => {
    if (calibrationActiveRef.current) {
      cancelLatencyCalibration();
    }
    const nextCfg = routerRef.current!.resetToDefaults();
    midiConfigRef.current = nextCfg;
    setMidiConfig(nextCfg);
    setLearningVoice(null);
    engineRef.current?.setMidiOptions({
      latencyOffsetMs: nextCfg.latencyOffsetMs,
      relaxedHiHatScoring: nextCfg.relaxedHiHatScoring,
    });
    saveMidiConfig(nextCfg);
  }, [cancelLatencyCalibration]);

  const activateLesson = useCallback(
    (lesson: Lesson) => {
      if (calibrationActiveRef.current) {
        cancelLatencyCalibration();
      }
      clearIntroTimer();
      backingSynthRef.current?.stopAll();
      audioTrackPlayerRef.current?.stop();
      if (lesson.audioTrack) {
        audioTrackPlayerRef.current?.load(lesson.audioTrack.url);
      }
      savedLoopRef.current = null;
      resetSessionClock(null);
      setLastAutoSpeedUpPct(null);
      pauseMenuOpenRef.current = false;
      setPauseMenuOpenState(false);

      mutedPadsRef.current = [];
      setMutedPads([]);

      engineRef.current?.stop();
      activeLessonRef.current = lesson;
      setActiveLesson(lesson);

      const nextPads = computeActiveLessonPadIds(lesson);
      activeLessonPadIdsRef.current = nextPads;

      if (prefsRef.current.guidedFlowEnabled) {
        setGuidedStageSync('intro');
        setIntroStateSync(0, nextPads[0] ?? null, null);
        setActiveSectionSync('watch_try');
      } else {
        setGuidedStageSync('free');
        setIntroStateSync(0, null, null);
        setActiveSectionSync('groove_grid');
      }

      const nextEngine = createEngineForLesson(lesson);
      engineRef.current = nextEngine;
      const nextSnap = nextEngine.getSnapshot();
      prevPhaseRef.current = nextSnap.phase;
      setSnapshot(nextSnap);

      glowMapRef.current = createInitialGlowMap();
      setPadGlows(toPublicGlows(glowMapRef.current));
    },
    [
      cancelLatencyCalibration,
      clearIntroTimer,
      createEngineForLesson,
      resetSessionClock,
      setActiveSectionSync,
      setGuidedStageSync,
      setIntroStateSync,
    ],
  );

  const selectLesson = useCallback(
    (lessonId: string) => {
      const found = lessonsRef.current.find((l) => l.id === lessonId);
      if (found) {
        activateLesson(found);
      }
    },
    [activateLesson],
  );

  const importMidiFile = useCallback(
    async (file: File): Promise<Lesson> => {
      const buffer = await file.arrayBuffer();
      const lesson = parseSmfToLesson(buffer, file.name);
      const updated = saveImportedLesson(lesson);
      setImportedLessons(updated);
      activateLesson(lesson);
      return lesson;
    },
    [activateLesson],
  );

  const importAudioTrack = useCallback(
    (file: File, bpm?: number): Lesson => {
      const blobUrl = URL.createObjectURL(file);
      blobUrlsRef.current.add(blobUrl);
      customAudioSeqRef.current += 1;
      const lessonId = `audio-${Date.now()}-${customAudioSeqRef.current}`;
      const title = cleanAudioFileTitle(file.name);
      const safeBpm = clamp(
        Math.round(typeof bpm === 'number' && Number.isFinite(bpm) ? bpm : 100),
        50,
        200,
      );
      const totalMeasures = 16;
      const lesson: Lesson = {
        id: lessonId,
        title,
        description:
          'Kendi MP3 dosyandan oluşturulan 16 ölçülük eşlikli davul parkuru.',
        category: 'İçe Aktarılan',
        difficulty: 2,
        bpm: safeBpm,
        beatsPerMeasure: 4,
        beatUnit: 4,
        totalMeasures,
        notes: buildPlayAlongGrooveNotes(lessonId, totalMeasures),
        isSong: true,
        genre: 'Özel MP3',
        isImported: true,
        audioTrack: {
          url: blobUrl,
          trackBpm: safeBpm,
          title,
          artist: 'Kendi MP3 Dosyan',
          isCustomUpload: true,
        },
      };
      setCustomAudioLessons((prev) => [...prev, lesson]);
      activateLesson(lesson);
      return lesson;
    },
    [activateLesson],
  );

  const createCustomLesson = useCallback(
    (lesson: Lesson): Lesson => {
      const updated = saveImportedLesson(lesson);
      setImportedLessons(updated);
      const saved = updated.find((item) => item.id === lesson.id) ?? {
        ...lesson,
        isImported: true,
      };
      activateLesson(saved);
      return saved;
    },
    [activateLesson],
  );

  const removeImportedLesson = useCallback(
    (lessonId: string) => {
      const target = lessonsRef.current.find((item) => item.id === lessonId);
      if (target?.audioTrack?.isCustomUpload) {
        const url = target.audioTrack.url;
        if (url.startsWith('blob:') && blobUrlsRef.current.has(url)) {
          try {
            URL.revokeObjectURL(url);
          } catch {
            // Ignore revoke errors
          }
          blobUrlsRef.current.delete(url);
        }
        setCustomAudioLessons((prev) => prev.filter((item) => item.id !== lessonId));
      } else {
        const updated = deleteImportedLesson(lessonId);
        setImportedLessons(updated);
      }
      if (activeLessonRef.current.id === lessonId) {
        activateLesson(BUILT_IN_LESSONS[0]);
      }
    },
    [activateLesson],
  );

  const startPractice = useCallback(
    (demo = false) => {
      if (demo) {
        startWatchAndListen();
      } else {
        startYourTurn();
      }
    },
    [startWatchAndListen, startYourTurn],
  );

  const setPauseMenuOpen = useCallback(
    (open: boolean) => {
      pauseMenuOpenRef.current = open;
      setPauseMenuOpenState(open);

      const engine = engineRef.current;
      if (!engine) return;
      const current = engine.getSnapshot();
      const now = performance.now();

      if (open) {
        backingSynthRef.current?.stopAll();
        audioTrackPlayerRef.current?.pause();
        if (
          current.phase === 'playing' ||
          current.phase === 'count_in' ||
          current.phase === 'waiting'
        ) {
          pauseActiveSessionClock(now);
          engine.pause(now);
          syncSnapshotAndRecords(engine.getSnapshot());
        }
      } else {
        if (calibrationActiveRef.current) {
          cancelLatencyCalibration();
        }
        if (current.phase === 'paused') {
          void synthRef.current?.resume();
          void backingSynthRef.current?.resume();
          if (activeLessonRef.current.audioTrack) {
            audioTrackPlayerRef.current?.unlock();
          }
          if (!current.isDemo) {
            resumeActiveSessionClock(now);
          }
          engine.resume(now);
          syncSnapshotAndRecords(engine.getSnapshot());
        }
      }
    },
    [
      cancelLatencyCalibration,
      pauseActiveSessionClock,
      resumeActiveSessionClock,
      syncSnapshotAndRecords,
    ],
  );

  const setOverlayModalOpen = useCallback(
    (open: boolean) => {
      overlayModalOpenRef.current = open;
      if (!open) return;

      const engine = engineRef.current;
      if (!engine) return;
      const current = engine.getSnapshot();
      if (
        current.phase === 'playing' ||
        current.phase === 'count_in' ||
        current.phase === 'waiting'
      ) {
        const now = performance.now();
        pauseActiveSessionClock(now);
        backingSynthRef.current?.stopAll();
        audioTrackPlayerRef.current?.pause();
        engine.pause(now);
        const nextSnap = engine.getSnapshot();
        prevPhaseRef.current = nextSnap.phase;
        setSnapshot(nextSnap);
        if (syncGuidePulses([])) {
          setPadGlows(toPublicGlows(glowMapRef.current));
        }
      }
    },
    [pauseActiveSessionClock, syncGuidePulses],
  );

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const current = engine.getSnapshot();
    const now = performance.now();

    if (current.phase === 'paused') {
      if (calibrationActiveRef.current) {
        cancelLatencyCalibration();
      }
      void synthRef.current?.resume();
      void backingSynthRef.current?.resume();
      if (activeLessonRef.current.audioTrack) {
        audioTrackPlayerRef.current?.unlock();
      }
      if (!current.isDemo) {
        resumeActiveSessionClock(now);
      }
      engine.resume(now);
      const nextSnap = engine.getSnapshot();
      syncSnapshotAndRecords(nextSnap);
    } else if (
      current.phase === 'playing' ||
      current.phase === 'count_in' ||
      current.phase === 'waiting'
    ) {
      pauseActiveSessionClock(now);
      backingSynthRef.current?.stopAll();
      audioTrackPlayerRef.current?.pause();
      engine.pause(now);
      const nextSnap = engine.getSnapshot();
      syncSnapshotAndRecords(nextSnap);
    } else {
      startYourTurn();
    }
  }, [
    cancelLatencyCalibration,
    pauseActiveSessionClock,
    resumeActiveSessionClock,
    startYourTurn,
    syncSnapshotAndRecords,
  ]);

  const restartPractice = useCallback(() => {
    backingSynthRef.current?.stopAll();
    audioTrackPlayerRef.current?.stop();
    setLastAutoSpeedUpPct(null);
    const engine = engineRef.current;
    if (!engine) return;
    const snap = engine.getSnapshot();
    if (guidedStageRef.current === 'summary' || !snap.isDemo) {
      startYourTurn();
      return;
    }
    startWatchAndListen();
  }, [startWatchAndListen, startYourTurn]);

  const triggerHandsFreeAction = useCallback(
    (action: 'continue' | 'replay') => {
      if (overlayModalOpenRef.current || learningVoiceRef.current !== null) {
        return;
      }

      const stage = guidedStageRef.current;
      const isPause = pauseMenuOpenRef.current;
      if (isPause && !prefsRef.current.handsFreePauseEnabled) {
        return;
      }
      const isIntroReady =
        stage === 'intro' &&
        introTargetPadRef.current === null &&
        introConfirmedPadRef.current === null;
      const snap = engineRef.current?.getSnapshot();
      const isSummary =
        stage === 'summary' ||
        (stage === 'free' && snap?.phase === 'completed' && !snap.isDemo);

      if (!isPause && !isIntroReady && !isSummary) {
        return;
      }

      const now = performance.now();
      if (now - lastHandsFreeAtRef.current < HANDS_FREE_DEBOUNCE_MS) {
        return;
      }

      if (isPause) {
        lastHandsFreeAtRef.current = now;
        if (action === 'continue') {
          setPauseMenuOpen(false);
        } else {
          setPauseMenuOpen(false);
          restartPractice();
        }
        return;
      }

      if (isIntroReady) {
        if (action === 'continue') {
          lastHandsFreeAtRef.current = now;
          startWatchAndListen();
        }
        return;
      }

      // isSummary
      lastHandsFreeAtRef.current = now;
      if (action === 'continue') {
        const allLessons = lessonsRef.current;
        const currentIdx = allLessons.findIndex(
          (l) => l.id === activeLessonRef.current.id,
        );
        const nextLesson =
          currentIdx >= 0 && currentIdx + 1 < allLessons.length
            ? allLessons[currentIdx + 1]
            : null;
        if (nextLesson) {
          activateLesson(nextLesson);
        } else {
          startYourTurn();
        }
      } else {
        startYourTurn();
      }
    },
    [
      activateLesson,
      restartPractice,
      setPauseMenuOpen,
      startWatchAndListen,
      startYourTurn,
    ],
  );

  const setTempoScale = useCallback(
    (scale: number) => {
      const clamped = clamp(scale, 0.5, 1.25);
      updatePreferences({ tempoScale: clamped });
      const engine = engineRef.current;
      if (engine) {
        engine.setTempoScale(clamped, performance.now());
        const nextSnap = engine.getSnapshot();
        setSnapshot(nextSnap);
        const lesson = activeLessonRef.current;
        const track = lesson.audioTrack;
        if (track && audioTrackPlayerRef.current) {
          if (nextSnap.phase === 'playing') {
            audioTrackPlayerRef.current.syncToBeat({
              beat: Math.max(0, nextSnap.currentBeat),
              lessonBpm: lesson.bpm,
              trackBpm: track.trackBpm,
              tempoScale: clamped,
              offsetSec: track.offsetSec,
            });
          } else {
            audioTrackPlayerRef.current.setPlaybackRate(
              (lesson.bpm * clamped) / Math.max(20, track.trackBpm || 120),
            );
          }
        }
      }
    },
    [updatePreferences],
  );

  const toggleMutePad = useCallback(
    (padId: KitPadId) => {
      const prev = mutedPadsRef.current;
      const next = prev.includes(padId)
        ? prev.filter((id) => id !== padId)
        : [...prev, padId];
      mutedPadsRef.current = next;
      setMutedPads(next);
      const engine = engineRef.current;
      if (engine) {
        engine.setMutedPads(next);
        const nextSnap = engine.getSnapshot();
        setSnapshot(nextSnap);
        if (syncGuidePulses(nextSnap.waitingPadIds)) {
          setPadGlows(toPublicGlows(glowMapRef.current));
        }
      }
    },
    [syncGuidePulses],
  );

  const clearMutedPads = useCallback(() => {
    mutedPadsRef.current = [];
    setMutedPads([]);
    const engine = engineRef.current;
    if (engine) {
      engine.setMutedPads([]);
      const nextSnap = engine.getSnapshot();
      setSnapshot(nextSnap);
      if (syncGuidePulses(nextSnap.waitingPadIds)) {
        setPadGlows(toPublicGlows(glowMapRef.current));
      }
    }
  }, [syncGuidePulses]);

  const setGapClickMode = useCallback(
    (mode: GapClickMode) => {
      updatePreferences({ gapClickMode: mode });
      const engine = engineRef.current;
      if (engine) {
        engine.setGapClickMode(mode);
        setSnapshot(engine.getSnapshot());
      }
    },
    [updatePreferences],
  );

  const setAutoSpeedUpEnabled = useCallback(
    (enabled: boolean) => {
      updatePreferences({ autoSpeedUpEnabled: enabled });
    },
    [updatePreferences],
  );

  const setBackingTrackEnabled = useCallback(
    (enabled: boolean) => {
      const backing = backingSynthRef.current;
      const trackPlayer = audioTrackPlayerRef.current;
      const lesson = activeLessonRef.current;
      const track = lesson.audioTrack;

      backing?.setEnabled(enabled);
      trackPlayer?.setEnabled(enabled);

      if (enabled) {
        if (track) {
          trackPlayer?.load(track.url);
          trackPlayer?.unlock();
          const snap = engineRef.current?.getSnapshot();
          if (snap?.phase === 'playing') {
            trackPlayer?.playFromBeat({
              url: track.url,
              beat: Math.max(0, snap.currentBeat),
              lessonBpm: lesson.bpm,
              trackBpm: track.trackBpm,
              tempoScale: snap.tempoScale,
              offsetSec: track.offsetSec,
              loop: true,
            });
          }
        } else if (backing) {
          void backing.resume();
          if ('preload' in backing) {
            void backing.preload().catch(() => {});
          }
          if (
            lesson.backingEvents &&
            lesson.backingEvents.length > 0 &&
            'playNoteEvent' in backing
          ) {
            const firstBeat = lesson.backingEvents[0].beat;
            const previewEvents = lesson.backingEvents.filter(
              (ev) => Math.abs(ev.beat - firstBeat) < 0.01,
            );
            for (const ev of previewEvents) {
              backing.playNoteEvent(ev, lesson.bpm, prefsRef.current.tempoScale);
            }
          } else {
            backing.scheduleBeat({
              category: lesson.category,
              measureIndex: 0,
              beatInMeasure: 0,
              bpm: lesson.bpm,
              tempoScale: prefsRef.current.tempoScale,
            });
          }
        }
      } else {
        backing?.stopAll();
        trackPlayer?.pause();
      }
      updatePreferences({ backingTrackEnabled: enabled });
    },
    [updatePreferences],
  );

  const setBackingTrackVolume = useCallback(
    (v: number) => {
      const clamped = clamp(v, 0, 1);
      updatePreferences({ backingTrackVolume: clamped });
      backingSynthRef.current?.setVolume(clamped);
      audioTrackPlayerRef.current?.setVolume(clamped);
    },
    [updatePreferences],
  );

  const resetAnalytics = useCallback(() => {
    setAnalytics(resetPracticeAnalytics());
  }, []);

  const setHandsFreePauseEnabled = useCallback(
    (enabled: boolean) => {
      updatePreferences({ handsFreePauseEnabled: enabled });
    },
    [updatePreferences],
  );

  const startLatencyCalibration = useCallback(() => {
    clearCalibrationTimers();
    const engine = engineRef.current;
    if (engine) {
      const current = engine.getSnapshot();
      if (
        current.phase === 'playing' ||
        current.phase === 'count_in' ||
        current.phase === 'waiting'
      ) {
        const now = performance.now();
        pauseActiveSessionClock(now);
        engine.pause(now);
        const pausedSnap = engine.getSnapshot();
        prevPhaseRef.current = pausedSnap.phase;
        setSnapshot(pausedSnap);
        if (syncGuidePulses([])) {
          setPadGlows(toPublicGlows(glowMapRef.current));
        }
      }
    }
    backingSynthRef.current?.stopAll();
    audioTrackPlayerRef.current?.pause();

    calibrationBeatTimesRef.current = [];
    calibrationHitTimesRef.current = [];
    calibrationActiveRef.current = true;
    setCalibrationState({
      active: true,
      beatIndex: 0,
      totalBeats: 8,
      hitsCount: 0,
      measuredOffsetMs: null,
      statusText: 'Metronomla birlikte 8 kez vurun...',
    });

    void synthRef.current?.resume();

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    for (let i = 0; i < 8; i += 1) {
      const delayMs = Math.round(i * CALIBRATION_BEAT_INTERVAL_MS);
      const timer = setTimeout(() => {
        if (!calibrationActiveRef.current) return;
        calibrationBeatTimesRef.current.push(performance.now());
        synthRef.current?.playMetronomeClick(i % 4 === 0);
        setCalibrationState((prev) => ({
          ...prev,
          beatIndex: i + 1,
        }));
      }, delayMs);
      timers.push(timer);
    }

    const finalizeDelayMs =
      Math.round(7 * CALIBRATION_BEAT_INTERVAL_MS) + CALIBRATION_FINALIZE_DELAY_MS;
    const finalizeTimer = setTimeout(() => {
      calibrationActiveRef.current = false;
      clearCalibrationTimers();

      const beatTimes = calibrationBeatTimesRef.current;
      const candidateHits = calibrationHitTimesRef.current.slice(2, 8);
      const validDeltas: number[] = [];

      for (const hitMs of candidateHits) {
        let bestDelta = Infinity;
        for (const beatMs of beatTimes) {
          const delta = hitMs - beatMs;
          if (Math.abs(delta) < Math.abs(bestDelta)) {
            bestDelta = delta;
          }
        }
        if (Number.isFinite(bestDelta) && Math.abs(bestDelta) <= 250) {
          validDeltas.push(bestDelta);
        }
      }

      if (validDeltas.length < 3) {
        setCalibrationState((prev) => ({
          ...prev,
          active: false,
          measuredOffsetMs: null,
          statusText:
            'Yeterli vuruş algılanamadı (en az 5 vuruş gerekli). Tekrar deneyin.',
        }));
        return;
      }

      validDeltas.sort((a, b) => a - b);
      const mid = Math.floor(validDeltas.length / 2);
      const medianDelta =
        validDeltas.length % 2 === 1
          ? validDeltas[mid]
          : (validDeltas[mid - 1] + validDeltas[mid]) / 2;

      const rounded = Math.round(-medianDelta / 5) * 5;
      const recommended = clamp(rounded === 0 ? 0 : rounded, -150, 150);
      updateMidiConfig({ latencyOffsetMs: recommended });

      const formatted = recommended > 0 ? `+${recommended}` : `${recommended}`;
      setCalibrationState((prev) => ({
        ...prev,
        active: false,
        measuredOffsetMs: recommended,
        statusText: `Kalibrasyon tamamlandı: ${formatted} ms uygulandı.`,
      }));
    }, finalizeDelayMs);
    timers.push(finalizeTimer);
    calibrationTimersRef.current = timers;
  }, [
    clearCalibrationTimers,
    pauseActiveSessionClock,
    syncGuidePulses,
    updateMidiConfig,
  ]);

  const processUserPadHit = useCallback(
    (hit: DrumHitEvent) => {
      if (calibrationActiveRef.current) {
        calibrationHitTimesRef.current.push(hit.timestampMs);
        const nextCount = calibrationHitTimesRef.current.length;
        setCalibrationState((prev) => ({
          ...prev,
          hitsCount: nextCount,
        }));
        return;
      }

      const canRouteGuidedOrHandsFree =
        !overlayModalOpenRef.current && learningVoiceRef.current === null;

      if (canRouteGuidedOrHandsFree) {
        if (pauseMenuOpenRef.current) {
          if (!prefsRef.current.handsFreePauseEnabled) {
            return;
          }
          if (hit.voice === 'snare' || hit.voice === 'snare_rim' || hit.voice === 'crash') {
            triggerHandsFreeAction('continue');
          } else if (hit.voice === 'kick') {
            triggerHandsFreeAction('replay');
          } else if (hit.voice === 'tom1') {
            const now = performance.now();
            if (now - lastHandsFreeAtRef.current < HANDS_FREE_DEBOUNCE_MS) {
              return;
            }
            lastHandsFreeAtRef.current = now;
            setTempoScale(
              Math.max(
                0.5,
                Math.round((prefsRef.current.tempoScale - 0.05) * 100) / 100,
              ),
            );
          } else if (hit.voice === 'tom2') {
            const now = performance.now();
            if (now - lastHandsFreeAtRef.current < HANDS_FREE_DEBOUNCE_MS) {
              return;
            }
            lastHandsFreeAtRef.current = now;
            setTempoScale(
              Math.min(
                1.25,
                Math.round((prefsRef.current.tempoScale + 0.05) * 100) / 100,
              ),
            );
          } else if (hit.voice === 'tom3') {
            const now = performance.now();
            if (now - lastHandsFreeAtRef.current < HANDS_FREE_DEBOUNCE_MS) {
              return;
            }
            const allLessons = lessonsRef.current;
            const currentIdx = allLessons.findIndex(
              (l) => l.id === activeLessonRef.current.id,
            );
            const nextLesson =
              currentIdx >= 0 && currentIdx + 1 < allLessons.length
                ? allLessons[currentIdx + 1]
                : null;
            if (nextLesson) {
              lastHandsFreeAtRef.current = now;
              activateLesson(nextLesson);
            }
          }
          return;
        }

        if (guidedStageRef.current === 'intro') {
          if (introTargetPadRef.current !== null) {
            if (
              introConfirmedPadRef.current === null &&
              hit.padId === introTargetPadRef.current
            ) {
              const confirmedPad = hit.padId;
              introConfirmedPadRef.current = confirmedPad;
              setIntroConfirmedPad(confirmedPad);
              clearIntroTimer();
              introTimerRef.current = setTimeout(() => {
                introTimerRef.current = null;
                const pads = activeLessonPadIdsRef.current;
                const nextIdx = introStepIndexRef.current + 1;
                if (nextIdx < pads.length) {
                  setIntroStateSync(nextIdx, pads[nextIdx], null);
                } else {
                  setIntroStateSync(pads.length, null, null);
                }
              }, INTRO_CONFIRM_DELAY_MS);
            }
            return;
          }

          if (
            introConfirmedPadRef.current === null &&
            (hit.voice === 'snare' || hit.voice === 'snare_rim')
          ) {
            triggerHandsFreeAction('continue');
          }
          return;
        }

        const currentSnap = engineRef.current?.getSnapshot();
        const isSummary =
          guidedStageRef.current === 'summary' ||
          (guidedStageRef.current === 'free' &&
            currentSnap?.phase === 'completed' &&
            !currentSnap.isDemo);

        if (isSummary) {
          if (hit.voice === 'snare' || hit.voice === 'snare_rim') {
            triggerHandsFreeAction('continue');
          } else if (hit.voice === 'kick') {
            triggerHandsFreeAction('replay');
          }
          return;
        }
      }

      const engine = engineRef.current;
      if (engine) {
        engine.registerHit(hit);
        const nextSnap = engine.getSnapshot();
        syncSnapshotAndRecords(nextSnap);
        syncGuidePulses(nextSnap.waitingPadIds);
      }
    },
    [
      activateLesson,
      clearIntroTimer,
      setIntroStateSync,
      setTempoScale,
      syncGuidePulses,
      syncSnapshotAndRecords,
      triggerHandsFreeAction,
    ],
  );

  const processUserPadHitRef = useRef(processUserPadHit);
  processUserPadHitRef.current = processUserPadHit;

  const setWaitMode = useCallback(
    (enabled: boolean) => {
      updatePreferences({ waitMode: enabled });
      const engine = engineRef.current;
      if (engine) {
        engine.setWaitMode(enabled);
        const nextSnap = engine.getSnapshot();
        setSnapshot(nextSnap);
        if (syncGuidePulses(nextSnap.waitingPadIds)) {
          setPadGlows(toPublicGlows(glowMapRef.current));
        }
      }
    },
    [syncGuidePulses, updatePreferences],
  );

  const setMetronomeEnabled = useCallback(
    (enabled: boolean) => {
      updatePreferences({ metronomeEnabled: enabled });
      const engine = engineRef.current;
      if (engine) {
        engine.setMetronomeEnabled(enabled);
        setSnapshot(engine.getSnapshot());
      }
    },
    [updatePreferences],
  );

  const setMuteUserHitSynthOnMidi = useCallback(
    (mute: boolean) => {
      updatePreferences({ muteUserHitSynthOnMidi: mute });
    },
    [updatePreferences],
  );

  const setGuidedFlowEnabled = useCallback(
    (enabled: boolean) => {
      if (calibrationActiveRef.current) {
        cancelLatencyCalibration();
      }
      clearIntroTimer();
      backingSynthRef.current?.stopAll();
      audioTrackPlayerRef.current?.stop();
      savedLoopRef.current = null;
      resetSessionClock(null);
      setLastAutoSpeedUpPct(null);
      pauseMenuOpenRef.current = false;
      setPauseMenuOpenState(false);

      engineRef.current?.stop();
      if (engineRef.current) {
        const stoppedSnap = engineRef.current.getSnapshot();
        prevPhaseRef.current = stoppedSnap.phase;
        setSnapshot(stoppedSnap);
        if (syncGuidePulses([])) {
          setPadGlows(toPublicGlows(glowMapRef.current));
        }
      }

      updatePreferences({ guidedFlowEnabled: enabled });
      const pads = activeLessonPadIdsRef.current;
      if (enabled) {
        setGuidedStageSync('intro');
        setIntroStateSync(0, pads[0] ?? null, null);
        setActiveSectionSync('watch_try');
      } else {
        setGuidedStageSync('free');
        setIntroStateSync(0, null, null);
        setActiveSectionSync('groove_grid');
      }
    },
    [
      cancelLatencyCalibration,
      clearIntroTimer,
      resetSessionClock,
      setActiveSectionSync,
      setGuidedStageSync,
      setIntroStateSync,
      syncGuidePulses,
      updatePreferences,
    ],
  );

  const selectSection = useCallback(
    (sectionId: LessonSectionId, options?: { autoStart?: boolean }) => {
      const section = LESSON_SECTIONS.find((s) => s.id === sectionId);
      if (!section) return;

      setActiveSectionSync(section.id);
      setVisualMode(section.visualMode);
      setTempoScale(section.tempoScale);

      if (section.backingTrackDefault) {
        backingSynthRef.current?.setEnabled(true);
        audioTrackPlayerRef.current?.setEnabled(true);
        if (!prefsRef.current.backingTrackEnabled) {
          updatePreferences({ backingTrackEnabled: true });
        }
      }

      savedLoopRef.current = null;
      const engine = engineRef.current;
      if (engine) {
        const totalMeasures = Math.max(
          1,
          activeLessonRef.current.totalMeasures || 1,
        );
        if (section.measureLimit !== undefined) {
          const endMeasure = Math.min(totalMeasures, section.measureLimit);
          engine.setLoopRange(1, endMeasure, true);
        } else {
          engine.setLoopRange(1, totalMeasures, false);
        }
      }

      void synthRef.current?.resume();
      if (section.backingTrackDefault || prefsRef.current.backingTrackEnabled) {
        void backingSynthRef.current?.resume();
      }

      if (options?.autoStart !== false) {
        if (section.id === 'watch_try') {
          startWatchAndListen();
        } else {
          startYourTurn();
        }
      } else {
        if (activeLessonRef.current.audioTrack) {
          audioTrackPlayerRef.current?.load(activeLessonRef.current.audioTrack.url);
          audioTrackPlayerRef.current?.unlock();
        }
        if (engine) {
          setSnapshot(engine.getSnapshot());
        }
      }
    },
    [
      setActiveSectionSync,
      setTempoScale,
      setVisualMode,
      startWatchAndListen,
      startYourTurn,
      updatePreferences,
    ],
  );

  const advanceToNextSection = useCallback((): boolean => {
    const currentIdx = LESSON_SECTIONS.findIndex(
      (s) => s.id === activeSectionRef.current,
    );
    if (currentIdx < 0 || currentIdx >= LESSON_SECTIONS.length - 1) {
      return false;
    }
    const nextSection = LESSON_SECTIONS[currentIdx + 1];
    selectSection(nextSection.id, { autoStart: true });
    return true;
  }, [selectSection]);

  const skipToPlay = useCallback(() => {
    clearIntroTimer();
    void synthRef.current?.resume();
    if (prefsRef.current.backingTrackEnabled) {
      void backingSynthRef.current?.resume();
    }
    startYourTurn();
  }, [clearIntroTimer, startYourTurn]);

  const setLoopRange = useCallback(
    (startMeasure: number, endMeasure: number, enabled: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (guidedStageRef.current === 'watch') {
        const totalMeasures = Math.max(1, activeLessonRef.current.totalMeasures || 1);
        const clampedStart = clamp(Math.round(startMeasure), 1, totalMeasures);
        const clampedEnd = clamp(Math.round(endMeasure), clampedStart, totalMeasures);
        savedLoopRef.current = {
          enabled,
          startMeasure: clampedStart,
          endMeasure: clampedEnd,
        };
        return;
      }
      engine.setLoopRange(startMeasure, endMeasure, enabled);
      setSnapshot(engine.getSnapshot());
    },
    [],
  );

  return {
    lessons,
    activeLesson,
    records,
    snapshot,
    visualMode: prefs.visualMode,
    setVisualMode,
    volume: prefs.volume,
    setVolume,
    padGlows,
    midiConfig,
    bleStatus,
    usbStatus,
    usbPorts,
    rawMonitor,
    learningVoice,
    startMidiLearn,
    cancelMidiLearn,
    connectBle,
    disconnectBle,
    connectUsb,
    disconnectUsb,
    updateMidiConfig,
    resetMidiDefaults,
    selectLesson,
    importMidiFile,
    importAudioTrack,
    removeImportedLesson,
    startPractice,
    togglePause,
    restartPractice,
    setTempoScale,
    setWaitMode,
    setMetronomeEnabled,
    setLoopRange,
    triggerVirtualPad,
    guidedStage,
    introTargetPad,
    introConfirmedPad,
    introStepIndex,
    introTotalSteps: activeLessonPadIds.length,
    activeLessonPadIds,
    pauseMenuOpen,
    setPauseMenuOpen,
    setOverlayModalOpen,
    muteUserHitSynthOnMidi: prefs.muteUserHitSynthOnMidi,
    setMuteUserHitSynthOnMidi,
    guidedFlowEnabled: prefs.guidedFlowEnabled,
    setGuidedFlowEnabled,
    startWatchAndListen,
    startYourTurn,
    skipIntro,
    triggerHandsFreeAction,
    mutedPads,
    toggleMutePad,
    clearMutedPads,
    gapClickMode: prefs.gapClickMode,
    setGapClickMode,
    autoSpeedUpEnabled: prefs.autoSpeedUpEnabled,
    setAutoSpeedUpEnabled,
    lastAutoSpeedUpPct,
    backingTrackEnabled: prefs.backingTrackEnabled,
    setBackingTrackEnabled,
    backingTrackVolume: prefs.backingTrackVolume,
    setBackingTrackVolume,
    calibrationState,
    startLatencyCalibration,
    cancelLatencyCalibration,
    createCustomLesson,
    analytics,
    resetAnalytics,
    handsFreePauseEnabled: prefs.handsFreePauseEnabled,
    setHandsFreePauseEnabled,
    activeSection,
    completedSections,
    selectSection,
    advanceToNextSection,
    skipToPlay,
  };
}
