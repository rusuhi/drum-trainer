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

  const [activeLesson, setActiveLesson] = useState<Lesson>(
    () => BUILT_IN_LESSONS[0],
  );
  const activeLessonRef = useRef<Lesson>(activeLesson);
  activeLessonRef.current = activeLesson;

  const [records, setRecords] = useState<Record<string, LessonRecord>>(() =>
    loadLessonRecords(),
  );
  const [prefs, setPrefs] = useState<UserPreferences>(initialPrefs);
  const prefsRef = useRef<UserPreferences>(prefs);
  prefsRef.current = prefs;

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

  const syncSnapshotAndRecords = useCallback((nextSnap: PracticeSnapshot) => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = nextSnap.phase;
    setSnapshot(nextSnap);

    if (
      nextSnap.phase === 'completed' &&
      prevPhase !== 'completed' &&
      !nextSnap.isDemo
    ) {
      try {
        const updated = saveLessonRecord(nextSnap.stats, activeLessonRef.current.id);
        setRecords(updated);
      } catch (err) {
        console.warn('Ders kaydı saklanamadı:', err);
      }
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

      void synthRef.current?.resume();
      synthRef.current?.playVoice(hit.voice, hit.velocity);
      triggerGlow(hit.voice, hit.velocity, performance.now());

      const engine = engineRef.current;
      if (engine) {
        engine.registerHit(hit);
        const nextSnap = engine.getSnapshot();
        syncSnapshotAndRecords(nextSnap);
        syncGuidePulses(nextSnap.waitingPadIds);
      }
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
  }, [syncGuidePulses, syncSnapshotAndRecords, triggerGlow]);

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

      const engine = engineRef.current;
      if (engine) {
        engine.registerHit(hit);
        const nextSnap = engine.getSnapshot();
        syncSnapshotAndRecords(nextSnap);
        syncGuidePulses(nextSnap.waitingPadIds);
      }
    },
    [syncGuidePulses, syncSnapshotAndRecords, triggerGlow],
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
      engineRef.current?.stop();
      activeLessonRef.current = lesson;
      setActiveLesson(lesson);

      const nextEngine = createEngineForLesson(lesson);
      engineRef.current = nextEngine;
      const nextSnap = nextEngine.getSnapshot();
      prevPhaseRef.current = nextSnap.phase;
      setSnapshot(nextSnap);

      glowMapRef.current = createInitialGlowMap();
      setPadGlows(toPublicGlows(glowMapRef.current));
    },
    [createEngineForLesson],
  );

  const selectLesson = useCallback(
    (lessonId: string) => {
      const found = lessons.find((l) => l.id === lessonId);
      if (found) {
        activateLesson(found);
      }
    },
    [activateLesson, lessons],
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
      const engine = engineRef.current;
      if (!engine) return;
      void synthRef.current?.resume();
      engine.start(performance.now(), { demo });
      const nextSnap = engine.getSnapshot();
      prevPhaseRef.current = nextSnap.phase;
      setSnapshot(nextSnap);
    },
    [],
  );

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const current = engine.getSnapshot();
    const now = performance.now();

    if (current.phase === 'paused') {
      void synthRef.current?.resume();
      engine.resume(now);
    } else if (
      current.phase === 'playing' ||
      current.phase === 'count_in' ||
      current.phase === 'waiting'
    ) {
      engine.pause(now);
    } else {
      void synthRef.current?.resume();
      engine.start(now, { demo: false });
    }

    const nextSnap = engine.getSnapshot();
    syncSnapshotAndRecords(nextSnap);
  }, [syncSnapshotAndRecords]);

  const restartPractice = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const isDemo = engine.getSnapshot().isDemo;
    void synthRef.current?.resume();
    engine.start(performance.now(), { demo: isDemo });
    const nextSnap = engine.getSnapshot();
    prevPhaseRef.current = nextSnap.phase;
    setSnapshot(nextSnap);
    syncGuidePulses([]);
  }, [syncGuidePulses]);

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

  const setLoopRange = useCallback(
    (startMeasure: number, endMeasure: number, enabled: boolean) => {
      const engine = engineRef.current;
      if (engine) {
        engine.setLoopRange(startMeasure, endMeasure, enabled);
        setSnapshot(engine.getSnapshot());
      }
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
  };
}
