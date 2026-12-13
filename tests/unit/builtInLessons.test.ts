import { describe, expect, it } from 'vitest';
import { BUILT_IN_LESSONS } from '../../src/lessons/builtInLessons';

describe('builtInLessons', () => {
  it('provides exactly 27 progressive Drumeo Method + Rudiment lessons with unique IDs and 12 Temel lessons starting at 55 BPM', () => {
    expect(BUILT_IN_LESSONS).toHaveLength(27);
    expect(BUILT_IN_LESSONS[0].id).toBe('lesson-01-snare-ikilik');
    expect(BUILT_IN_LESSONS[0].bpm).toBe(55);

    const temelLessons = BUILT_IN_LESSONS.filter((l) => l.category === 'Temel');
    expect(temelLessons).toHaveLength(12);

    const ids = new Set(BUILT_IN_LESSONS.map((l) => l.id));
    expect(ids.size).toBe(27);
  });

  it('ensures every lesson has valid metadata and all note beats within totalMeasures', () => {
    const allowedCategories = new Set(['Temel', 'Rock', 'Pop', 'Funk', 'Teknik']);

    for (const lesson of BUILT_IN_LESSONS) {
      expect(lesson.title.length).toBeGreaterThan(0);
      expect(lesson.description.length).toBeGreaterThan(0);
      expect(allowedCategories.has(lesson.category)).toBe(true);
      expect([1, 2, 3]).toContain(lesson.difficulty);
      expect(lesson.bpm).toBeGreaterThanOrEqual(55);
      expect(lesson.beatsPerMeasure).toBe(4);
      expect(lesson.beatUnit).toBe(4);
      expect(lesson.totalMeasures).toBeGreaterThanOrEqual(4);
      expect(lesson.notes.length).toBeGreaterThan(0);

      const maxBeats = lesson.totalMeasures * lesson.beatsPerMeasure;
      const noteIds = new Set<string>();

      for (const note of lesson.notes) {
        expect(note.beat).toBeGreaterThanOrEqual(0);
        expect(note.beat).toBeLessThan(maxBeats);
        expect(noteIds.has(note.id)).toBe(false);
        noteIds.add(note.id);
      }
    }
  });

  it('covers all 10 kit/cymbal voices across the 24-lesson curriculum', () => {
    const allVoices = new Set(
      BUILT_IN_LESSONS.flatMap((lesson) => lesson.notes.map((n) => n.voice)),
    );

    expect(allVoices.has('hihat_closed')).toBe(true);
    expect(allVoices.has('hihat_open')).toBe(true);
    expect(allVoices.has('hihat_pedal')).toBe(true);
    expect(allVoices.has('kick')).toBe(true);
    expect(allVoices.has('snare')).toBe(true);
    expect(allVoices.has('tom1')).toBe(true);
    expect(allVoices.has('tom2')).toBe(true);
    expect(allVoices.has('tom3')).toBe(true);
    expect(allVoices.has('crash')).toBe(true);
    expect(allVoices.has('ride')).toBe(true);
  });

  it('enriches starter lessons 1, 2, 3, 5, 6 with varied rhythmic measures while preserving pad sets', () => {
    const expectations = [
      { id: 'lesson-01-snare-ikilik', voices: ['snare'], expectedIntervals: [2, 1, 0.5] },
      { id: 'lesson-02-snare-dortluk', voices: ['snare'], expectedIntervals: [1, 0.5] },
      { id: 'lesson-03-kick-ikilik-dortluk', voices: ['kick'], expectedIntervals: [2, 1, 0.5] },
      { id: 'lesson-05-kick-snare-ikilik', voices: ['kick', 'snare'], expectedIntervals: [2, 1, 0.5] },
      { id: 'lesson-06-kick-snare-dortluk', voices: ['kick', 'snare'], expectedIntervals: [1, 0.5] },
    ];

    for (const { id, voices, expectedIntervals } of expectations) {
      const lesson = BUILT_IN_LESSONS.find((l) => l.id === id);
      expect(lesson).toBeDefined();
      if (!lesson) continue;

      expect(lesson.notes[0].beat).toBe(0);

      const lessonVoices = [...new Set(lesson.notes.map((n) => n.voice))].sort();
      expect(lessonVoices).toEqual([...voices].sort());

      const measureSignatures = new Set<string>();
      const interOnsetIntervals = new Set<number>();

      for (let m = 0; m < lesson.totalMeasures; m += 1) {
        const start = m * lesson.beatsPerMeasure;
        const end = start + lesson.beatsPerMeasure;
        const barNotes = lesson.notes
          .filter((n) => n.beat >= start && n.beat < end)
          .sort((a, b) => a.beat - b.beat);
        expect(barNotes.length).toBeGreaterThan(0);

        const uniqueBeats = [...new Set(barNotes.map((n) => n.beat))];
        for (let i = 1; i < uniqueBeats.length; i += 1) {
          const delta = Math.round((uniqueBeats[i] - uniqueBeats[i - 1]) * 1000) / 1000;
          interOnsetIntervals.add(delta);
        }

        measureSignatures.add(
          barNotes.map((n) => `${n.voice}@${n.beat - start}`).join(','),
        );
      }

      expect(measureSignatures.size).toBeGreaterThanOrEqual(3);
      for (const interval of expectedIntervals) {
        expect(interOnsetIntervals.has(interval)).toBe(true);
      }
    }
  });

  it('includes 3 Teknik rudiment lessons (25-27) with accent and ghost dynamics', () => {
    const l25 = BUILT_IN_LESSONS[24];
    const l26 = BUILT_IN_LESSONS[25];
    const l27 = BUILT_IN_LESSONS[26];

    expect(l25?.id).toBe('lesson-25-rudiment-single-stroke');
    expect(l25?.category).toBe('Teknik');
    expect(l25?.bpm).toBe(70);
    expect(l25?.notes.some((n) => n.dynamic === 'accent')).toBe(true);

    expect(l26?.id).toBe('lesson-26-rudiment-double-stroke');
    expect(l26?.category).toBe('Teknik');
    expect(l26?.bpm).toBe(65);
    expect(l26?.notes.some((n) => n.dynamic === 'accent')).toBe(true);
    expect(l26?.notes.some((n) => n.dynamic === 'normal')).toBe(true);

    expect(l27?.id).toBe('lesson-27-rudiment-paradiddle');
    expect(l27?.category).toBe('Teknik');
    expect(l27?.bpm).toBe(68);
    expect(l27?.notes.some((n) => n.dynamic === 'accent')).toBe(true);
    expect(l27?.notes.some((n) => n.dynamic === 'ghost')).toBe(true);
    expect(l27?.notes.some((n) => n.dynamic === 'normal')).toBe(true);
  });
});
