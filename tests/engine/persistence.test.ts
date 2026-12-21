import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultMidiConfig } from '../../src/midi/midiMapper';
import {
  STORAGE_KEYS,
  createDefaultPracticeAnalytics,
  createDefaultUserPreferences,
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
} from '../../src/storage/persistence';
import type { Lesson, PracticeStats } from '../../src/types/drum';

function makeStats(overrides?: Partial<PracticeStats>): PracticeStats {
  return {
    score: 1200,
    combo: 10,
    maxCombo: 12,
    accuracy: 88,
    counts: { perfect: 10, good: 2, early: 1, late: 0, miss: 1 },
    extraHits: 0,
    perPad: {
      hihat: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      hihat_pedal: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      crash: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      snare: { hit: 6, total: 7, deltaSumMs: 0, deltaCount: 0 },
      tom1: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      kick: { hit: 7, total: 7, deltaSumMs: 0, deltaCount: 0 },
      tom2: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      tom3: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
      ride: { hit: 0, total: 0, deltaSumMs: 0, deltaCount: 0 },
    },
    timingDeltasMs: [],
    meanDeltaMs: null,
    ...overrides,
  };
}

describe('persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('roundtrips MidiMappingConfig and falls back safely on corrupt JSON', () => {
    const defaults = createDefaultMidiConfig();
    expect(loadMidiConfig()).toEqual(defaults);

    const custom = {
      ...defaults,
      hiHatOpenThreshold: 48,
      invertHiHatCc: true,
      latencyOffsetMs: -35,
      relaxedHiHatScoring: true,
      noteToVoice: { ...defaults.noteToVoice, 99: 'crash' as const },
    };
    saveMidiConfig(custom);
    expect(loadMidiConfig()).toEqual(custom);

    // Corrupt JSON returns safe defaults
    localStorage.setItem(STORAGE_KEYS.MIDI_CONFIG, '{bad-json');
    expect(loadMidiConfig()).toEqual(defaults);

    // Partial/out-of-range fields are sanitized & clamped
    localStorage.setItem(
      STORAGE_KEYS.MIDI_CONFIG,
      JSON.stringify({ hiHatOpenThreshold: 999, latencyOffsetMs: -500 }),
    );
    const sanitized = loadMidiConfig();
    expect(sanitized.hiHatOpenThreshold).toBe(127);
    expect(sanitized.latencyOffsetMs).toBe(-150);
    expect(sanitized.noteToVoice).toEqual(defaults.noteToVoice);
  });

  it('preserves high scores and increments playCount in saveLessonRecord', () => {
    const first = saveLessonRecord(
      makeStats({ accuracy: 92, score: 1500, maxCombo: 15 }),
      'lesson-01',
    );
    expect(first['lesson-01'].bestAccuracy).toBe(92);
    expect(first['lesson-01'].bestScore).toBe(1500);
    expect(first['lesson-01'].bestCombo).toBe(15);
    expect(first['lesson-01'].playCount).toBe(1);

    // Lower second attempt preserves high scores
    const second = saveLessonRecord(
      makeStats({ accuracy: 70, score: 900, maxCombo: 5 }),
      'lesson-01',
    );
    expect(second['lesson-01'].bestAccuracy).toBe(92);
    expect(second['lesson-01'].bestScore).toBe(1500);
    expect(second['lesson-01'].bestCombo).toBe(15);
    expect(second['lesson-01'].playCount).toBe(2);

    // Corrupt records JSON returns {}
    localStorage.setItem(STORAGE_KEYS.RECORDS, 'not-json');
    expect(loadLessonRecords()).toEqual({});
  });

  it('saves, loads, deletes imported lessons and resists corrupt payloads', () => {
    const imported: Lesson = {
      id: 'smf-groove-1',
      title: 'My Groove',
      description: 'Imported test',
      category: 'İçe Aktarılan',
      difficulty: 2,
      bpm: 105,
      beatsPerMeasure: 4,
      beatUnit: 4,
      totalMeasures: 2,
      notes: [{ id: 'n1', beat: 0, voice: 'kick' }],
    };

    const afterSave = saveImportedLesson(imported);
    expect(afterSave).toHaveLength(1);
    expect(afterSave[0].isImported).toBe(true);
    expect(loadImportedLessons()).toHaveLength(1);

    const afterDelete = deleteImportedLesson('smf-groove-1');
    expect(afterDelete).toHaveLength(0);
    expect(loadImportedLessons()).toEqual([]);

    localStorage.setItem(STORAGE_KEYS.IMPORTED_LESSONS, 'corrupt!');
    expect(loadImportedLessons()).toEqual([]);
  });

  it('roundtrips UserPreferences and handles invalid/corrupt values', () => {
    expect(createDefaultUserPreferences()).toEqual({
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
    });
    expect(loadUserPreferences()).toEqual(createDefaultUserPreferences());

    saveUserPreferences({
      visualMode: 'staff',
      tempoScale: 0.75,
      waitMode: true,
      metronomeEnabled: false,
      volume: 0.6,
      muteUserHitSynthOnMidi: false,
      guidedFlowEnabled: false,
      autoSpeedUpEnabled: true,
      gapClickMode: '3+1',
      backingTrackEnabled: true,
      backingTrackVolume: 0.8,
      handsFreePauseEnabled: false,
    });
    expect(loadUserPreferences()).toEqual({
      visualMode: 'staff',
      tempoScale: 0.75,
      waitMode: true,
      metronomeEnabled: false,
      volume: 0.6,
      muteUserHitSynthOnMidi: false,
      guidedFlowEnabled: false,
      autoSpeedUpEnabled: true,
      gapClickMode: '3+1',
      backingTrackEnabled: true,
      backingTrackVolume: 0.8,
      handsFreePauseEnabled: false,
    });

    saveUserPreferences({
      ...createDefaultUserPreferences(),
      visualMode: 'grid',
    });
    expect(loadUserPreferences().visualMode).toBe('grid');

    localStorage.setItem(
      STORAGE_KEYS.PREFS,
      JSON.stringify({
        visualMode: 'unknown',
        tempoScale: 3.0,
        volume: -1,
        muteUserHitSynthOnMidi: 'no',
        guidedFlowEnabled: 123,
        autoSpeedUpEnabled: 'yes',
        gapClickMode: '9+9',
        backingTrackEnabled: 1,
        backingTrackVolume: 5,
        handsFreePauseEnabled: 'nope',
      }),
    );
    const fallback = loadUserPreferences();
    expect(fallback.visualMode).toBe('grid');
    expect(fallback.tempoScale).toBe(1.25);
    expect(fallback.volume).toBe(0);
    expect(fallback.muteUserHitSynthOnMidi).toBe(true);
    expect(fallback.guidedFlowEnabled).toBe(true);
    expect(fallback.autoSpeedUpEnabled).toBe(false);
    expect(fallback.gapClickMode).toBe('off');
    expect(fallback.backingTrackEnabled).toBe(true);
    expect(fallback.backingTrackVolume).toBe(1);
    expect(fallback.handsFreePauseEnabled).toBe(true);

    localStorage.setItem(STORAGE_KEYS.PREFS, '{');
    expect(loadUserPreferences()).toEqual(createDefaultUserPreferences());
  });

  it('runs one-time audioMigrationV6 for legacy prefs and honors explicit opt-out afterward', () => {
    // Legacy prefs with backingTrackEnabled: false and low volume get upgraded ONCE
    localStorage.setItem(
      STORAGE_KEYS.PREFS,
      JSON.stringify({
        visualMode: 'grid',
        tempoScale: 1,
        waitMode: false,
        metronomeEnabled: true,
        volume: 0.85,
        muteUserHitSynthOnMidi: true,
        guidedFlowEnabled: true,
        autoSpeedUpEnabled: false,
        gapClickMode: 'off',
        backingTrackEnabled: false,
        backingTrackVolume: 0.4,
        handsFreePauseEnabled: true,
      }),
    );

    const migrated = loadUserPreferences();
    expect(migrated.backingTrackEnabled).toBe(true);
    expect(migrated.backingTrackVolume).toBe(0.8);

    const storedAfterMigration = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.PREFS)!,
    ) as Record<string, unknown>;
    expect(storedAfterMigration.audioMigrationV6).toBe(true);

    // Legacy prefs with higher volume (>= 0.80) preserve the higher volume
    localStorage.setItem(
      STORAGE_KEYS.PREFS,
      JSON.stringify({
        backingTrackEnabled: false,
        backingTrackVolume: 0.94,
      }),
    );
    const migratedHigh = loadUserPreferences();
    expect(migratedHigh.backingTrackEnabled).toBe(true);
    expect(migratedHigh.backingTrackVolume).toBe(0.94);

    // Explicit user opt-out saved via saveUserPreferences is preserved on reload
    saveUserPreferences({
      ...createDefaultUserPreferences(),
      backingTrackEnabled: false,
      backingTrackVolume: 0.35,
    });
    const afterOptOut = loadUserPreferences();
    expect(afterOptOut.backingTrackEnabled).toBe(false);
    expect(afterOptOut.backingTrackVolume).toBe(0.35);
  });

  it('propagates quota errors from saveImportedLesson and rejects lessons with invalid note voices or beats', () => {
    const imported: Lesson = {
      id: 'smf-quota-test',
      title: 'Quota Test',
      description: 'Test',
      category: 'İçe Aktarılan',
      difficulty: 2,
      bpm: 100,
      beatsPerMeasure: 4,
      beatUnit: 4,
      totalMeasures: 1,
      notes: [{ id: 'n1', beat: 0, voice: 'kick' }],
    };

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    expect(() => saveImportedLesson(imported)).toThrow(
      'Tarayıcı depolama alanı dolu olduğu için ders kaydedilemedi.',
    );
    expect(() => saveMidiConfig(createDefaultMidiConfig())).not.toThrow();
    expect(() =>
      saveUserPreferences({
        ...createDefaultUserPreferences(),
        visualMode: 'staff',
      }),
    ).not.toThrow();
    expect(() => deleteImportedLesson('smf-quota-test')).not.toThrow();
    expect(() => saveLessonRecord(makeStats(), 'lesson-01')).not.toThrow();

    vi.restoreAllMocks();

    // Stored lesson with unknown voice, negative beat, or invalid dynamic is rejected on load
    localStorage.setItem(
      STORAGE_KEYS.IMPORTED_LESSONS,
      JSON.stringify([
        {
          ...imported,
          id: 'bad-voice-lesson',
          notes: [{ id: 'bad1', beat: 0, voice: 'laser_cannon' }],
        },
        {
          ...imported,
          id: 'bad-beat-lesson',
          notes: [{ id: 'bad2', beat: -1, voice: 'kick' }],
        },
        {
          ...imported,
          id: 'bad-dynamic-lesson',
          notes: [{ id: 'bad3', beat: 0, voice: 'snare', dynamic: 'forte' }],
        },
        {
          ...imported,
          notes: [
            { id: 'n1', beat: 0, voice: 'kick', dynamic: 'accent' },
            { id: 'n2', beat: 0.5, voice: 'snare', dynamic: 'ghost' },
            { id: 'n3', beat: 1, voice: 'snare', dynamic: 'normal' },
          ],
        },
      ]),
    );

    const loaded = loadImportedLessons();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe('smf-quota-test');
    expect(loaded[0].notes.map((n) => n.dynamic)).toEqual(['accent', 'ghost', 'normal']);
  });

  it('tracks consecutiveHighAccuracy (>= 90%), normalizes legacy records, and resets streak', () => {
    // Legacy record without consecutiveHighAccuracy normalizes to 0
    localStorage.setItem(
      STORAGE_KEYS.RECORDS,
      JSON.stringify({
        'lesson-01': {
          lessonId: 'lesson-01',
          bestAccuracy: 95,
          bestScore: 1000,
          bestCombo: 10,
          playCount: 1,
          lastPlayedAt: '2026-01-01T00:00:00.000Z',
        },
      }),
    );
    expect(loadLessonRecords()['lesson-01'].consecutiveHighAccuracy).toBe(0);

    // Two consecutive >= 90% runs increment streak to 2
    const r1 = saveLessonRecord(makeStats({ accuracy: 90 }), 'lesson-01');
    expect(r1['lesson-01'].consecutiveHighAccuracy).toBe(1);
    const r2 = saveLessonRecord(makeStats({ accuracy: 96 }), 'lesson-01');
    expect(r2['lesson-01'].consecutiveHighAccuracy).toBe(2);

    // Reset streak persists 0
    const afterReset = resetLessonHighAccuracyStreak('lesson-01');
    expect(afterReset['lesson-01'].consecutiveHighAccuracy).toBe(0);
    expect(loadLessonRecords()['lesson-01'].consecutiveHighAccuracy).toBe(0);

    // Increment again, then < 90% resets to 0
    saveLessonRecord(makeStats({ accuracy: 92 }), 'lesson-01');
    const rLow = saveLessonRecord(makeStats({ accuracy: 89 }), 'lesson-01');
    expect(rLow['lesson-01'].consecutiveHighAccuracy).toBe(0);
  });

  it('sanitizes, deduplicates, and roundtrips LessonRecord.completedSections while remaining backwards-compatible', () => {
    // Legacy record without completedSections keeps completedSections undefined
    localStorage.setItem(
      STORAGE_KEYS.RECORDS,
      JSON.stringify({
        'lesson-legacy': {
          lessonId: 'lesson-legacy',
          bestAccuracy: 80,
          bestScore: 500,
          bestCombo: 5,
          playCount: 1,
          lastPlayedAt: '2026-01-01T00:00:00.000Z',
          consecutiveHighAccuracy: 0,
        },
        'lesson-dirty': {
          lessonId: 'lesson-dirty',
          bestAccuracy: 90,
          bestScore: 900,
          bestCombo: 8,
          playCount: 2,
          lastPlayedAt: '2026-01-02T00:00:00.000Z',
          consecutiveHighAccuracy: 1,
          completedSections: ['watch_try', 'bogus_section', 'watch_try', 42, 'read_play'],
        },
      }),
    );

    const loaded = loadLessonRecords();
    expect(loaded['lesson-legacy'].completedSections).toBeUndefined();
    expect(loaded['lesson-dirty'].completedSections).toEqual(['watch_try', 'read_play']);

    // Saving a new section merges without duplicates and preserves prior sections on 2-arg save
    const after1 = saveLessonRecord(makeStats(), 'lesson-02', 'watch_try');
    expect(after1['lesson-02'].completedSections).toEqual(['watch_try']);

    const afterDup = saveLessonRecord(makeStats(), 'lesson-02', 'watch_try');
    expect(afterDup['lesson-02'].completedSections).toEqual(['watch_try']);

    const after2 = saveLessonRecord(makeStats(), 'lesson-02', 'read_play');
    expect(after2['lesson-02'].completedSections).toEqual(['watch_try', 'read_play']);

    const afterTwoArg = saveLessonRecord(makeStats(), 'lesson-02');
    expect(afterTwoArg['lesson-02'].completedSections).toEqual(['watch_try', 'read_play']);
    expect(loadLessonRecords()['lesson-02'].completedSections).toEqual([
      'watch_try',
      'read_play',
    ]);
  });

  it('tracks PracticeAnalytics streakDays, perPad misses & deltas, and resets cleanly', () => {
    expect(loadPracticeAnalytics()).toEqual(createDefaultPracticeAnalytics());

    const baseStats = makeStats();
    baseStats.perPad.snare = { hit: 6, total: 8, deltaSumMs: -60, deltaCount: 6 };
    baseStats.perPad.kick = { hit: 4, total: 5, deltaSumMs: 40, deltaCount: 4 };

    // Day 1
    const day1 = recordPracticeSession(baseStats, 45, '2026-05-01');
    expect(day1.streakDays).toBe(1);
    expect(day1.lastPracticeDate).toBe('2026-05-01');
    expect(day1.totalPracticeSeconds).toBe(45);
    expect(day1.totalSessions).toBe(1);
    expect(day1.perPadStats.snare).toEqual({
      hit: 6,
      miss: 2,
      deltaSumMs: -60,
      deltaCount: 6,
    });
    expect(day1.perPadStats.kick).toEqual({
      hit: 4,
      miss: 1,
      deltaSumMs: 40,
      deltaCount: 4,
    });

    // Same day again: streak stays 1, totals accumulate
    const sameDay = recordPracticeSession(baseStats, 15, '2026-05-01');
    expect(sameDay.streakDays).toBe(1);
    expect(sameDay.totalSessions).toBe(2);
    expect(sameDay.totalPracticeSeconds).toBe(60);
    expect(sameDay.perPadStats.snare.miss).toBe(4);

    // Consecutive next day: streak increments to 2
    const day2 = recordPracticeSession(baseStats, 30, '2026-05-02');
    expect(day2.streakDays).toBe(2);
    expect(day2.lastPracticeDate).toBe('2026-05-02');
    expect(day2.totalSessions).toBe(3);

    // Gap > 1 day: streak resets to 1
    const day5 = recordPracticeSession(baseStats, 20, '2026-05-05');
    expect(day5.streakDays).toBe(1);
    expect(day5.lastPracticeDate).toBe('2026-05-05');
    expect(loadPracticeAnalytics().totalPracticeSeconds).toBe(110);

    // Reset analytics
    const cleared = resetPracticeAnalytics();
    expect(cleared).toEqual(createDefaultPracticeAnalytics());
    expect(loadPracticeAnalytics()).toEqual(createDefaultPracticeAnalytics());

    // Invalid calendar dates like 2026-99-99 or 2026-02-31 are normalized to null
    localStorage.setItem(
      STORAGE_KEYS.ANALYTICS,
      JSON.stringify({
        streakDays: 3,
        lastPracticeDate: '2026-02-31',
        totalPracticeSeconds: 50,
        totalSessions: 2,
      }),
    );
    expect(loadPracticeAnalytics().lastPracticeDate).toBeNull();
    localStorage.setItem(
      STORAGE_KEYS.ANALYTICS,
      JSON.stringify({
        streakDays: 3,
        lastPracticeDate: '2026-99-99',
        totalPracticeSeconds: 50,
        totalSessions: 2,
      }),
    );
    expect(loadPracticeAnalytics().lastPracticeDate).toBeNull();
    const recovered = recordPracticeSession(baseStats, 10, '2026-05-01');
    expect(recovered.streakDays).toBe(1);
    expect(recovered.lastPracticeDate).toBe('2026-05-01');
  });
});
