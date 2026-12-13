import { createDefaultMidiConfig, VOICE_TO_PAD } from '../midi/midiMapper';
import type {
  DrumVoice,
  Lesson,
  LessonNote,
  LessonRecord,
  MidiMappingConfig,
  PracticeStats,
  UserPreferences,
  VisualMode,
} from '../types/drum';

export const STORAGE_KEYS = {
  MIDI_CONFIG: 'csd15_midi_config_v1',
  RECORDS: 'csd15_records_v1',
  IMPORTED_LESSONS: 'csd15_imported_lessons_v1',
  PREFS: 'csd15_prefs_v1',
} as const;

const VALID_VOICES = new Set<DrumVoice>([
  'hihat_closed',
  'hihat_open',
  'hihat_pedal',
  'crash',
  'snare',
  'snare_rim',
  'tom1',
  'tom2',
  'tom3',
  'kick',
  'ride',
]);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch (err) {
    console.warn('localStorage erişilemiyor:', err);
  }
  return null;
}

function readJson(key: string): unknown | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch (err) {
    console.warn(`localStorage okuma/ayrıştırma hatası (${key}):`, err);
    return null;
  }
}

function writeJson(
  key: string,
  value: unknown,
  options?: { throwOnError?: boolean; errorMessage?: string },
): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn(`localStorage yazma hatası (${key}):`, err);
    if (options?.throwOnError === true) {
      throw new Error(
        options.errorMessage ?? 'Tarayıcı depolama alanına yazılamadı.',
      );
    }
    return false;
  }
}

export function createDefaultUserPreferences(): UserPreferences {
  return {
    visualMode: 'grid',
    tempoScale: 1,
    waitMode: false,
    metronomeEnabled: true,
    volume: 0.85,
    muteUserHitSynthOnMidi: true,
    guidedFlowEnabled: true,
  };
}

export function loadMidiConfig(): MidiMappingConfig {
  const defaults = createDefaultMidiConfig();
  const parsed = readJson(STORAGE_KEYS.MIDI_CONFIG);
  if (!isPlainObject(parsed)) {
    return defaults;
  }

  let noteToVoice = defaults.noteToVoice;
  if (isPlainObject(parsed.noteToVoice)) {
    const sanitized: Record<number, DrumVoice> = {};
    let hasValidEntry = false;
    for (const [k, v] of Object.entries(parsed.noteToVoice)) {
      const noteNum = Number(k);
      if (
        Number.isInteger(noteNum) &&
        noteNum >= 0 &&
        noteNum <= 127 &&
        typeof v === 'string' &&
        VALID_VOICES.has(v as DrumVoice)
      ) {
        sanitized[noteNum] = v as DrumVoice;
        hasValidEntry = true;
      }
    }
    if (hasValidEntry) {
      noteToVoice = sanitized;
    }
  }

  return {
    noteToVoice,
    hiHatCcNumber:
      typeof parsed.hiHatCcNumber === 'number' && Number.isFinite(parsed.hiHatCcNumber)
        ? clamp(Math.round(parsed.hiHatCcNumber), 0, 127)
        : defaults.hiHatCcNumber,
    hiHatOpenThreshold:
      typeof parsed.hiHatOpenThreshold === 'number' &&
      Number.isFinite(parsed.hiHatOpenThreshold)
        ? clamp(Math.round(parsed.hiHatOpenThreshold), 0, 127)
        : defaults.hiHatOpenThreshold,
    invertHiHatCc:
      typeof parsed.invertHiHatCc === 'boolean'
        ? parsed.invertHiHatCc
        : defaults.invertHiHatCc,
    enableCc4HiHat:
      typeof parsed.enableCc4HiHat === 'boolean'
        ? parsed.enableCc4HiHat
        : defaults.enableCc4HiHat,
    latencyOffsetMs:
      typeof parsed.latencyOffsetMs === 'number' &&
      Number.isFinite(parsed.latencyOffsetMs)
        ? clamp(Math.round(parsed.latencyOffsetMs), -150, 150)
        : defaults.latencyOffsetMs,
    relaxedHiHatScoring:
      typeof parsed.relaxedHiHatScoring === 'boolean'
        ? parsed.relaxedHiHatScoring
        : defaults.relaxedHiHatScoring,
  };
}

export function saveMidiConfig(cfg: MidiMappingConfig): void {
  writeJson(STORAGE_KEYS.MIDI_CONFIG, cfg);
}

export function loadLessonRecords(): Record<string, LessonRecord> {
  const parsed = readJson(STORAGE_KEYS.RECORDS);
  if (!isPlainObject(parsed)) {
    return {};
  }

  const result: Record<string, LessonRecord> = {};
  for (const [key, entry] of Object.entries(parsed)) {
    if (!isPlainObject(entry)) continue;
    const lessonId =
      typeof entry.lessonId === 'string' && entry.lessonId.length > 0
        ? entry.lessonId
        : key;
    result[lessonId] = {
      lessonId,
      bestAccuracy:
        typeof entry.bestAccuracy === 'number' && Number.isFinite(entry.bestAccuracy)
          ? clamp(Math.round(entry.bestAccuracy), 0, 100)
          : 0,
      bestScore:
        typeof entry.bestScore === 'number' && Number.isFinite(entry.bestScore)
          ? Math.max(0, Math.round(entry.bestScore))
          : 0,
      bestCombo:
        typeof entry.bestCombo === 'number' && Number.isFinite(entry.bestCombo)
          ? Math.max(0, Math.round(entry.bestCombo))
          : 0,
      playCount:
        typeof entry.playCount === 'number' && Number.isFinite(entry.playCount)
          ? Math.max(0, Math.round(entry.playCount))
          : 0,
      lastPlayedAt:
        typeof entry.lastPlayedAt === 'string'
          ? entry.lastPlayedAt
          : new Date(0).toISOString(),
    };
  }
  return result;
}

export function saveLessonRecord(
  evalStats: PracticeStats,
  lessonId: string,
): Record<string, LessonRecord> {
  const records = loadLessonRecords();
  const prev = records[lessonId];
  records[lessonId] = {
    lessonId,
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, evalStats.accuracy),
    bestScore: Math.max(prev?.bestScore ?? 0, evalStats.score),
    bestCombo: Math.max(prev?.bestCombo ?? 0, evalStats.maxCombo),
    playCount: (prev?.playCount ?? 0) + 1,
    lastPlayedAt: new Date().toISOString(),
  };
  writeJson(STORAGE_KEYS.RECORDS, records);
  return records;
}

function isValidLessonNote(note: unknown): note is LessonNote {
  if (!isPlainObject(note)) return false;
  return (
    typeof note.id === 'string' &&
    note.id.length > 0 &&
    typeof note.beat === 'number' &&
    Number.isFinite(note.beat) &&
    note.beat >= 0 &&
    typeof note.voice === 'string' &&
    Object.prototype.hasOwnProperty.call(VOICE_TO_PAD, note.voice)
  );
}

function isValidLesson(value: unknown): value is Lesson {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.title === 'string' &&
    typeof value.bpm === 'number' &&
    Number.isFinite(value.bpm) &&
    value.bpm > 0 &&
    typeof value.beatsPerMeasure === 'number' &&
    Number.isFinite(value.beatsPerMeasure) &&
    value.beatsPerMeasure > 0 &&
    typeof value.totalMeasures === 'number' &&
    Number.isFinite(value.totalMeasures) &&
    value.totalMeasures > 0 &&
    Array.isArray(value.notes) &&
    value.notes.every(isValidLessonNote)
  );
}

export function loadImportedLessons(): Lesson[] {
  const parsed = readJson(STORAGE_KEYS.IMPORTED_LESSONS);
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter(isValidLesson).map((lesson) => ({
    ...lesson,
    isImported: true,
  }));
}

export function saveImportedLesson(lesson: Lesson): Lesson[] {
  const current = loadImportedLessons();
  const normalized: Lesson = { ...lesson, isImported: true };
  const idx = current.findIndex((item) => item.id === normalized.id);
  const next =
    idx >= 0
      ? current.map((item, i) => (i === idx ? normalized : item))
      : [...current, normalized];
  writeJson(STORAGE_KEYS.IMPORTED_LESSONS, next, {
    throwOnError: true,
    errorMessage: 'Tarayıcı depolama alanı dolu olduğu için ders kaydedilemedi.',
  });
  return next;
}

export function deleteImportedLesson(lessonId: string): Lesson[] {
  const current = loadImportedLessons();
  const next = current.filter((item) => item.id !== lessonId);
  writeJson(STORAGE_KEYS.IMPORTED_LESSONS, next);
  return next;
}

export function loadUserPreferences(): UserPreferences {
  const defaults = createDefaultUserPreferences();
  const parsed = readJson(STORAGE_KEYS.PREFS);
  if (!isPlainObject(parsed)) {
    return defaults;
  }

  const visualMode: VisualMode =
    parsed.visualMode === 'grid' ||
    parsed.visualMode === 'staff' ||
    parsed.visualMode === 'waterfall'
      ? parsed.visualMode
      : defaults.visualMode;

  return {
    visualMode,
    tempoScale:
      typeof parsed.tempoScale === 'number' && Number.isFinite(parsed.tempoScale)
        ? clamp(parsed.tempoScale, 0.5, 1.25)
        : defaults.tempoScale,
    waitMode:
      typeof parsed.waitMode === 'boolean' ? parsed.waitMode : defaults.waitMode,
    metronomeEnabled:
      typeof parsed.metronomeEnabled === 'boolean'
        ? parsed.metronomeEnabled
        : defaults.metronomeEnabled,
    volume:
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? clamp(parsed.volume, 0, 1)
        : defaults.volume,
    muteUserHitSynthOnMidi:
      typeof parsed.muteUserHitSynthOnMidi === 'boolean'
        ? parsed.muteUserHitSynthOnMidi
        : defaults.muteUserHitSynthOnMidi,
    guidedFlowEnabled:
      typeof parsed.guidedFlowEnabled === 'boolean'
        ? parsed.guidedFlowEnabled
        : defaults.guidedFlowEnabled,
  };
}

export function saveUserPreferences(prefs: UserPreferences): void {
  writeJson(STORAGE_KEYS.PREFS, prefs);
}
