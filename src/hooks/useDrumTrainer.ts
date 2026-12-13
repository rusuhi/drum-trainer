import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDrumSynth, type DrumSynth } from '../audio/drumSynth';
import { createPracticeEngine, type PracticeEngine } from '../engine/practiceEngine';
import { BUILT_IN_LESSONS } from '../lessons/builtInLessons';
import { parseSmfToLesson } from '../lessons/smfParser';
import { createPlatformBleMidiAdapter } from '../midi/capacitorBleMidiAdapter';
import { MidiRouter, VOICE_TO_PAD } from '../midi/midiMapper';
import { createWebMidiAdapter } from '../midi/webMidiAdapter';
import {
  deleteImportedLesson,
  loadImportedLessons,
  loadLessonRecords,
  loadMidiConfig,
  loadUserPreferences,
  saveImportedLesson,
  saveLessonRecord,
  saveMidiConfig,
  saveUserPreferences,
} from '../storage/persistence';
import type {
  DrumHitEvent,
  DrumVoice,
  GuidedStage,
  KitPadId,
  Lesson,
  LessonNote,
  LessonRecord,
  MidiAdapter,
  MidiAdapterStatus,
  MidiMappingConfig,
  PadGlowState,
  PracticeSnapshot,
  RawMidiMessage,
  RawMidiMonitorEntry,
  UserPreferences,
  VisualMode,
} from '../types/drum';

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

function computeActiveLessonPadIds(lesson: Lesson): KitPadId[] {
  const padSet = new Set<KitPadId>();
  for (const note of lesson.notes) {
    padSet.add(VOICE_TO_PAD[note.voice]);
  }
  return CANONICAL_INTRO_PAD_ORDER.filter((padId) => padSet.has(padId));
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
  const lessons = useMemo<Lesson[]>(
    () => [...BUILT_IN_LESSONS, ...importedLessons],
    [importedLessons],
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
  const [prefs, setPrefs] = useState<UserPreferences>(initialPrefs);
  const prefsRef = useRef<UserPreferences>(prefs);
  prefsRef.current = prefs;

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
    return createPracticeEngine(lesson, {
      tempoScale: p.tempoScale,
      waitMode: p.waitMode,
      metronomeEnabled: p.metronomeEnabled,
      latencyOffsetMs: cfg.latencyOffsetMs,
      relaxedHiHatScoring: cfg.relaxedHiHatScoring,
      onMetronomeBeat: (_beatIndex, isAccent) => {
        synthRef.current?.playMetronomeClick(isAccent);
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

  useEffect(() => () => clearIntroTimer(), [clearIntroTimer]);

  const setGuidedStageSync = useCallback((stage: GuidedStage) => {
    guidedStageRef.current = stage;
    setGuidedStage(stage);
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

  const startYourTurn = useCallback(() => {
    clearIntroTimer();
    restoreSavedLoop();
    pauseMenuOpenRef.current = false;
    setPauseMenuOpenState(false);
    setIntroStateSync(activeLessonPadIdsRef.current.length, null, null);
    setGuidedStageSync(prefsRef.current.guidedFlowEnabled ? 'play' : 'free');

    const engine = engineRef.current;
    if (!engine) return;
    void synthRef.current?.resume();
    engine.start(performance.now(), { demo: false });
    const nextSnap = engine.getSnapshot();
    prevPhaseRef.current = nextSnap.phase;
    setSnapshot(nextSnap);
    if (syncGuidePulses([])) {
      setPadGlows(toPublicGlows(glowMapRef.current));
    }
  }, [
    clearIntroTimer,
    restoreSavedLoop,
    setGuidedStageSync,
    setIntroStateSync,
    syncGuidePulses,
  ]);

  const startWatchAndListen = useCallback(() => {
    clearIntroTimer();
    pauseMenuOpenRef.current = false;
    setPauseMenuOpenState(false);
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
    void synthRef.current?.resume();
    engine.start(performance.now(), { demo: true });
    const nextSnap = engine.getSnapshot();
    prevPhaseRef.current = nextSnap.phase;
    setSnapshot(nextSnap);
    if (syncGuidePulses([])) {
      setPadGlows(toPublicGlows(glowMapRef.current));
    }
  }, [clearIntroTimer, setGuidedStageSync, setIntroStateSync, syncGuidePulses]);

  const skipIntro = useCallback(() => {
    clearIntroTimer();
    startWatchAndListen();
  }, [clearIntroTimer, startWatchAndListen]);

  const syncSnapshotAndRecords = useCallback(
    (nextSnap: PracticeSnapshot) => {
      const prevPhase = prevPhaseRef.current;
      prevPhaseRef.current = nextSnap.phase;
      setSnapshot(nextSnap);

      if (nextSnap.phase === 'completed' && prevPhase !== 'completed') {
        if (nextSnap.isDemo) {
          restoreSavedLoop();
          if (guidedStageRef.current === 'watch') {
            startYourTurn();
          }
        } else {
          try {
            const updated = saveLessonRecord(
              nextSnap.stats,
              activeLessonRef.current.id,
            );
            setRecords(updated);
          } catch (err) {
            console.warn('Ders kaydı saklanamadı:', err);
          }
          if (guidedStageRef.current === 'play') {
            setGuidedStageSync('summary');
          }
        }
      }
    },
    [restoreSavedLoop, setGuidedStageSync, startYourTurn],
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

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      const next = { ...prefsRef.current, ...patch };
      prefsRef.current = next;
      setPrefs(next);
      saveUserPreferences(next);
    },
    [],
  );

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
      if (isEditableTarget(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();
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
    await bleAdapterRef.current!.connect({ scanAllDevices });
  }, []);

  const disconnectBle = useCallback(async () => {
    await bleAdapterRef.current!.disconnect();
  }, []);

  const connectUsb = useCallback(async (portId?: string) => {
    void synthRef.current?.resume();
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
    const nextCfg = routerRef.current!.resetToDefaults();
    midiConfigRef.current = nextCfg;
    setMidiConfig(nextCfg);
    setLearningVoice(null);
    engineRef.current?.setMidiOptions({
      latencyOffsetMs: nextCfg.latencyOffsetMs,
      relaxedHiHatScoring: nextCfg.relaxedHiHatScoring,
    });
    saveMidiConfig(nextCfg);
  }, []);

  const activateLesson = useCallback(
    (lesson: Lesson) => {
      clearIntroTimer();
      savedLoopRef.current = null;
      pauseMenuOpenRef.current = false;
      setPauseMenuOpenState(false);

      engineRef.current?.stop();
      activeLessonRef.current = lesson;
      setActiveLesson(lesson);

      const nextPads = computeActiveLessonPadIds(lesson);
      activeLessonPadIdsRef.current = nextPads;

      if (prefsRef.current.guidedFlowEnabled) {
        setGuidedStageSync('intro');
        setIntroStateSync(0, nextPads[0] ?? null, null);
      } else {
        setGuidedStageSync('free');
        setIntroStateSync(0, null, null);
      }

      const nextEngine = createEngineForLesson(lesson);
      engineRef.current = nextEngine;
      const nextSnap = nextEngine.getSnapshot();
      prevPhaseRef.current = nextSnap.phase;
      setSnapshot(nextSnap);

      glowMapRef.current = createInitialGlowMap();
      setPadGlows(toPublicGlows(glowMapRef.current));
    },
    [clearIntroTimer, createEngineForLesson, setGuidedStageSync, setIntroStateSync],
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

  const removeImportedLesson = useCallback(
    (lessonId: string) => {
      const updated = deleteImportedLesson(lessonId);
      setImportedLessons(updated);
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
        if (
          current.phase === 'playing' ||
          current.phase === 'count_in' ||
          current.phase === 'waiting'
        ) {
          engine.pause(now);
          syncSnapshotAndRecords(engine.getSnapshot());
        }
      } else if (current.phase === 'paused') {
        void synthRef.current?.resume();
        engine.resume(now);
        syncSnapshotAndRecords(engine.getSnapshot());
      }
    },
    [syncSnapshotAndRecords],
  );

  const setOverlayModalOpen = useCallback((open: boolean) => {
    overlayModalOpenRef.current = open;
  }, []);

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const current = engine.getSnapshot();
    const now = performance.now();

    if (current.phase === 'paused') {
      void synthRef.current?.resume();
      engine.resume(now);
      const nextSnap = engine.getSnapshot();
      syncSnapshotAndRecords(nextSnap);
    } else if (
      current.phase === 'playing' ||
      current.phase === 'count_in' ||
      current.phase === 'waiting'
    ) {
      engine.pause(now);
      const nextSnap = engine.getSnapshot();
      syncSnapshotAndRecords(nextSnap);
    } else {
      startYourTurn();
    }
  }, [startYourTurn, syncSnapshotAndRecords]);

  const restartPractice = useCallback(() => {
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

  const processUserPadHit = useCallback(
    (hit: DrumHitEvent) => {
      const canRouteGuidedOrHandsFree =
        !overlayModalOpenRef.current && learningVoiceRef.current === null;

      if (canRouteGuidedOrHandsFree) {
        if (pauseMenuOpenRef.current) {
          if (hit.voice === 'snare' || hit.voice === 'snare_rim') {
            triggerHandsFreeAction('continue');
          } else if (hit.voice === 'kick') {
            triggerHandsFreeAction('replay');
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
      clearIntroTimer,
      setIntroStateSync,
      syncGuidePulses,
      syncSnapshotAndRecords,
      triggerHandsFreeAction,
    ],
  );

  const processUserPadHitRef = useRef(processUserPadHit);
  processUserPadHitRef.current = processUserPadHit;

  const setTempoScale = useCallback(
    (scale: number) => {
      const clamped = clamp(scale, 0.5, 1.25);
      updatePreferences({ tempoScale: clamped });
      const engine = engineRef.current;
      if (engine) {
        engine.setTempoScale(clamped, performance.now());
        setSnapshot(engine.getSnapshot());
      }
    },
    [updatePreferences],
  );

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
      clearIntroTimer();
      savedLoopRef.current = null;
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
      } else {
        setGuidedStageSync('free');
        setIntroStateSync(0, null, null);
      }
    },
    [
      clearIntroTimer,
      setGuidedStageSync,
      setIntroStateSync,
      syncGuidePulses,
      updatePreferences,
    ],
  );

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
  };
}
