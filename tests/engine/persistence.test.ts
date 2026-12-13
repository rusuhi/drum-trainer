import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultMidiConfig } from '../../src/midi/midiMapper';
import {
  STORAGE_KEYS,
  createDefaultUserPreferences,
  deleteImportedLesson,
  loadImportedLessons,
  loadLessonRecords,
  loadMidiConfig,
  loadUserPreferences,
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
      hihat: { hit: 0, total: 0 },
      hihat_pedal: { hit: 0, total: 0 },
      crash: { hit: 0, total: 0 },
      snare: { hit: 6, total: 7 },
      tom1: { hit: 0, total: 0 },
      kick: { hit: 7, total: 7 },
      tom2: { hit: 0, total: 0 },
      tom3: { hit: 0, total: 0 },
      ride: { hit: 0, total: 0 },
    },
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
    });
    expect(loadUserPreferences()).toEqual({
      visualMode: 'staff',
      tempoScale: 0.75,
      waitMode: true,
      metronomeEnabled: false,
      volume: 0.6,
      muteUserHitSynthOnMidi: false,
      guidedFlowEnabled: false,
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
      }),
    );
    const fallback = loadUserPreferences();
    expect(fallback.visualMode).toBe('grid');
    expect(fallback.tempoScale).toBe(1.25);
    expect(fallback.volume).toBe(0);
    expect(fallback.muteUserHitSynthOnMidi).toBe(true);
    expect(fallback.guidedFlowEnabled).toBe(true);

    localStorage.setItem(STORAGE_KEYS.PREFS, '{');
    expect(loadUserPreferences()).toEqual(createDefaultUserPreferences());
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
        visualMode: 'staff',
        tempoScale: 1,
        waitMode: false,
        metronomeEnabled: true,
        volume: 0.85,
        muteUserHitSynthOnMidi: true,
        guidedFlowEnabled: true,
      }),
    ).not.toThrow();
    expect(() => deleteImportedLesson('smf-quota-test')).not.toThrow();
    expect(() => saveLessonRecord(makeStats(), 'lesson-01')).not.toThrow();

    vi.restoreAllMocks();

    // Stored lesson with unknown voice or negative beat is rejected on load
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
        imported,
      ]),
    );

    const loaded = loadImportedLessons();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe('smf-quota-test');
  });
});
