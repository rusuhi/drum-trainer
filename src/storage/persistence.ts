import { createDefaultMidiConfig, VOICE_TO_PAD } from '../midi/midiMapper';
import type {
  BackingInstrumentId,
  BackingNoteEvent,
  DrumVoice,
  GapClickMode,
  KitPadId,
  Lesson,
  LessonNote,
  LessonRecord,
  LessonSectionId,
  MidiMappingConfig,
  NoteDynamic,
  PadAnalytics,
  PracticeAnalytics,
  PracticeStats,
  UserPreferences,
  VisualMode,
} from '../types/drum';

export const STORAGE_KEYS = {
  MIDI_CONFIG: 'csd15_midi_config_v1',
  RECORDS: 'csd15_records_v1',
  IMPORTED_LESSONS: 'csd15_imported_lessons_v1',
  PREFS: 'csd15_prefs_v1',
  ANALYTICS: 'csd15_analytics_v1',
} as const;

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

const VALID_DYNAMICS = new Set<NoteDynamic>(['ghost', 'normal', 'accent']);

const VALID_SECTION_IDS = new Set<LessonSectionId>([
  'watch_try',
  'groove_grid',
  'read_play',
  'perform',
]);

function sanitizeCompletedSections(value: unknown): LessonSectionId[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<LessonSectionId>();
  const sanitized: LessonSectionId[] = [];
  for (const item of value) {
    if (
      typeof item === 'string' &&
      VALID_SECTION_IDS.has(item as LessonSectionId) &&
      !seen.has(item as LessonSectionId)
    ) {
      seen.add(item as LessonSectionId);
      sanitized.push(item as LessonSectionId);
    }
  }
  return sanitized;
}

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
    autoSpeedUpEnabled: false,
    gapClickMode: 'off',
    backingTrackEnabled: true,
    backingTrackVolume: 0.85,
    handsFreePauseEnabled: true,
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
    const completedSections = sanitizeCompletedSections(entry.completedSections);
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
      consecutiveHighAccuracy:
        typeof entry.consecutiveHighAccuracy === 'number' &&
        Number.isFinite(entry.consecutiveHighAccuracy)
          ? Math.max(0, Math.round(entry.consecutiveHighAccuracy))
          : 0,
      ...(completedSections !== undefined ? { completedSections } : {}),
    };
  }
  return result;
}

export function saveLessonRecord(
  evalStats: PracticeStats,
  lessonId: string,
  completedSection?: LessonSectionId,
): Record<string, LessonRecord> {
  const records = loadLessonRecords();
  const prev = records[lessonId];
  const prevStreak = prev?.consecutiveHighAccuracy ?? 0;
  const prevSections = sanitizeCompletedSections(prev?.completedSections) ?? [];
  const nextSections =
    completedSection && VALID_SECTION_IDS.has(completedSection)
      ? prevSections.includes(completedSection)
        ? prevSections
        : [...prevSections, completedSection]
      : prev?.completedSections !== undefined
        ? prevSections
        : undefined;
  records[lessonId] = {
    lessonId,
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, evalStats.accuracy),
    bestScore: Math.max(prev?.bestScore ?? 0, evalStats.score),
    bestCombo: Math.max(prev?.bestCombo ?? 0, evalStats.maxCombo),
    playCount: (prev?.playCount ?? 0) + 1,
    lastPlayedAt: new Date().toISOString(),
    consecutiveHighAccuracy: evalStats.accuracy >= 90 ? prevStreak + 1 : 0,
    ...(nextSections !== undefined ? { completedSections: nextSections } : {}),
  };
  writeJson(STORAGE_KEYS.RECORDS, records);
  return records;
}

export function resetLessonHighAccuracyStreak(
  lessonId: string,
): Record<string, LessonRecord> {
  const records = loadLessonRecords();
  const prev = records[lessonId];
  if (prev) {
    records[lessonId] = {
      ...prev,
      consecutiveHighAccuracy: 0,
    };
    writeJson(STORAGE_KEYS.RECORDS, records);
  }
  return records;
}

function isValidLessonNote(note: unknown): note is LessonNote {
  if (!isPlainObject(note)) return false;
  const validDynamic =
    note.dynamic === undefined ||
    (typeof note.dynamic === 'string' &&
      VALID_DYNAMICS.has(note.dynamic as NoteDynamic));
  return (
    validDynamic &&
    typeof note.id === 'string' &&
    note.id.length > 0 &&
    typeof note.beat === 'number' &&
    Number.isFinite(note.beat) &&
    note.beat >= 0 &&
    typeof note.voice === 'string' &&
    Object.prototype.hasOwnProperty.call(VOICE_TO_PAD, note.voice)
  );
}

const VALID_BACKING_INSTRUMENTS = new Set<BackingInstrumentId>([
  'bass',
  'guitar_clean',
  'guitar_rock',
  'epiano',
]);

function sanitizeBackingEvents(value: unknown): BackingNoteEvent[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const sanitized: BackingNoteEvent[] = [];
  for (const ev of value) {
    if (!isPlainObject(ev)) continue;
    if (
      typeof ev.id === 'string' &&
      ev.id.length > 0 &&
      typeof ev.beat === 'number' &&
      Number.isFinite(ev.beat) &&
      ev.beat >= 0 &&
      typeof ev.durationBeats === 'number' &&
      Number.isFinite(ev.durationBeats) &&
      ev.durationBeats > 0 &&
      typeof ev.midi === 'number' &&
      Number.isFinite(ev.midi) &&
      ev.midi >= 0 &&
      ev.midi <= 127 &&
      typeof ev.instrument === 'string' &&
      VALID_BACKING_INSTRUMENTS.has(ev.instrument as BackingInstrumentId)
    ) {
      const velocity =
        typeof ev.velocity === 'number' && Number.isFinite(ev.velocity)
          ? clamp(Math.round(ev.velocity), 1, 127)
          : undefined;
      sanitized.push({
        id: ev.id,
        beat: ev.beat,
        durationBeats: ev.durationBeats,
        midi: Math.round(ev.midi),
        instrument: ev.instrument as BackingInstrumentId,
        ...(velocity !== undefined ? { velocity } : {}),
      });
    }
  }
  return sanitized.length > 0 ? sanitized : undefined;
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

function normalizeImportedLesson(lesson: Lesson): Lesson {
  const raw = lesson as Lesson & Record<string, unknown>;
  const backingEvents = sanitizeBackingEvents(raw.backingEvents);
  const next: Lesson = {
    ...lesson,
    isImported: true,
  };
  if (backingEvents !== undefined) {
    next.backingEvents = backingEvents;
  } else {
    delete next.backingEvents;
  }
  if (typeof raw.isSong === 'boolean') {
    next.isSong = raw.isSong;
  } else {
    delete next.isSong;
  }
  if (typeof raw.genre === 'string' && raw.genre.length > 0) {
    next.genre = raw.genre;
  } else {
    delete next.genre;
  }
  return next;
}

export function loadImportedLessons(): Lesson[] {
  const parsed = readJson(STORAGE_KEYS.IMPORTED_LESSONS);
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter(isValidLesson).map(normalizeImportedLesson);
}

export function saveImportedLesson(lesson: Lesson): Lesson[] {
  const current = loadImportedLessons();
  const normalized = normalizeImportedLesson(lesson);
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

  const gapClickMode: GapClickMode =
    parsed.gapClickMode === 'off' ||
    parsed.gapClickMode === '3+1' ||
    parsed.gapClickMode === '2+2'
      ? parsed.gapClickMode
      : defaults.gapClickMode;

  let backingTrackEnabled =
    typeof parsed.backingTrackEnabled === 'boolean'
      ? parsed.backingTrackEnabled
      : defaults.backingTrackEnabled;
  let backingTrackVolume =
    typeof parsed.backingTrackVolume === 'number' &&
    Number.isFinite(parsed.backingTrackVolume)
      ? clamp(parsed.backingTrackVolume, 0, 1)
      : defaults.backingTrackVolume;

  const needsAudioMigrationV6 = parsed.audioMigrationV6 !== true;
  if (needsAudioMigrationV6) {
    backingTrackEnabled = true;
    backingTrackVolume = Math.max(0.8, backingTrackVolume);
  }

  const result: UserPreferences = {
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
    autoSpeedUpEnabled:
      typeof parsed.autoSpeedUpEnabled === 'boolean'
        ? parsed.autoSpeedUpEnabled
        : defaults.autoSpeedUpEnabled,
    gapClickMode,
    backingTrackEnabled,
    backingTrackVolume,
    handsFreePauseEnabled:
      typeof parsed.handsFreePauseEnabled === 'boolean'
        ? parsed.handsFreePauseEnabled
        : defaults.handsFreePauseEnabled,
  };

  if (needsAudioMigrationV6) {
    writeJson(STORAGE_KEYS.PREFS, { ...result, audioMigrationV6: true });
  }

  return result;
}

export function saveUserPreferences(prefs: UserPreferences): void {
  writeJson(STORAGE_KEYS.PREFS, { ...prefs, audioMigrationV6: true });
}

function createEmptyPerPadAnalytics(): Record<KitPadId, PadAnalytics> {
  const perPadStats = {} as Record<KitPadId, PadAnalytics>;
  for (const padId of ALL_PADS) {
    perPadStats[padId] = { hit: 0, miss: 0, deltaSumMs: 0, deltaCount: 0 };
  }
  return perPadStats;
}

export function createDefaultPracticeAnalytics(): PracticeAnalytics {
  return {
    streakDays: 0,
    lastPracticeDate: null,
    totalPracticeSeconds: 0,
    totalSessions: 0,
    perPadStats: createEmptyPerPadAnalytics(),
  };
}

function parseDateDayMs(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function loadPracticeAnalytics(): PracticeAnalytics {
  const defaults = createDefaultPracticeAnalytics();
  const parsed = readJson(STORAGE_KEYS.ANALYTICS);
  if (!isPlainObject(parsed)) {
    return defaults;
  }

  const perPadStats = createEmptyPerPadAnalytics();
  if (isPlainObject(parsed.perPadStats)) {
    for (const padId of ALL_PADS) {
      const entry = parsed.perPadStats[padId];
      if (!isPlainObject(entry)) continue;
      perPadStats[padId] = {
        hit:
          typeof entry.hit === 'number' && Number.isFinite(entry.hit)
            ? Math.max(0, Math.round(entry.hit))
            : 0,
        miss:
          typeof entry.miss === 'number' && Number.isFinite(entry.miss)
            ? Math.max(0, Math.round(entry.miss))
            : 0,
        deltaSumMs:
          typeof entry.deltaSumMs === 'number' && Number.isFinite(entry.deltaSumMs)
            ? entry.deltaSumMs
            : 0,
        deltaCount:
          typeof entry.deltaCount === 'number' && Number.isFinite(entry.deltaCount)
            ? Math.max(0, Math.round(entry.deltaCount))
            : 0,
      };
    }
  }

  return {
    streakDays:
      typeof parsed.streakDays === 'number' && Number.isFinite(parsed.streakDays)
        ? Math.max(0, Math.round(parsed.streakDays))
        : 0,
    lastPracticeDate:
      typeof parsed.lastPracticeDate === 'string' &&
      parseDateDayMs(parsed.lastPracticeDate) !== null
        ? parsed.lastPracticeDate
        : null,
    totalPracticeSeconds:
      typeof parsed.totalPracticeSeconds === 'number' &&
      Number.isFinite(parsed.totalPracticeSeconds)
        ? Math.max(0, Math.round(parsed.totalPracticeSeconds))
        : 0,
    totalSessions:
      typeof parsed.totalSessions === 'number' && Number.isFinite(parsed.totalSessions)
        ? Math.max(0, Math.round(parsed.totalSessions))
        : 0,
    perPadStats,
  };
}

export function recordPracticeSession(
  stats: PracticeStats,
  durationSeconds: number,
  dateStr?: string,
): PracticeAnalytics {
  const prev = loadPracticeAnalytics();
  const activeDate =
    dateStr && parseDateDayMs(dateStr) !== null ? dateStr : getTodayDateString();

  let streakDays = prev.streakDays;
  let lastPracticeDate = prev.lastPracticeDate;

  const currMs = parseDateDayMs(activeDate);
  const prevMs = prev.lastPracticeDate ? parseDateDayMs(prev.lastPracticeDate) : null;

  if (prevMs === null || currMs === null) {
    streakDays = 1;
    lastPracticeDate = activeDate;
  } else {
    const dayDiff = Math.round((currMs - prevMs) / 86_400_000);
    if (dayDiff === 0) {
      streakDays = Math.max(1, prev.streakDays);
      lastPracticeDate = activeDate;
    } else if (dayDiff === 1) {
      streakDays = prev.streakDays + 1;
      lastPracticeDate = activeDate;
    } else if (dayDiff > 1) {
      streakDays = 1;
      lastPracticeDate = activeDate;
    } else {
      // Out-of-order past date: preserve existing streak & newer lastPracticeDate
      streakDays = Math.max(1, prev.streakDays);
    }
  }

  const perPadStats = createEmptyPerPadAnalytics();
  for (const padId of ALL_PADS) {
    const padInput = stats.perPad[padId];
    const hit = padInput ? Math.max(0, Math.round(padInput.hit)) : 0;
    const total = padInput ? Math.max(0, Math.round(padInput.total)) : 0;
    const miss = Math.max(0, total - hit);
    const deltaSumMs =
      padInput && Number.isFinite(padInput.deltaSumMs) ? padInput.deltaSumMs : 0;
    const deltaCount = padInput ? Math.max(0, Math.round(padInput.deltaCount)) : 0;

    perPadStats[padId] = {
      hit: prev.perPadStats[padId].hit + hit,
      miss: prev.perPadStats[padId].miss + miss,
      deltaSumMs: prev.perPadStats[padId].deltaSumMs + deltaSumMs,
      deltaCount: prev.perPadStats[padId].deltaCount + deltaCount,
    };
  }

  const next: PracticeAnalytics = {
    streakDays,
    lastPracticeDate,
    totalPracticeSeconds:
      prev.totalPracticeSeconds + Math.max(0, Math.round(durationSeconds)),
    totalSessions: prev.totalSessions + 1,
    perPadStats,
  };

  writeJson(STORAGE_KEYS.ANALYTICS, next);
  return next;
}

export function resetPracticeAnalytics(): PracticeAnalytics {
  const fresh = createDefaultPracticeAnalytics();
  writeJson(STORAGE_KEYS.ANALYTICS, fresh);
  return fresh;
}
