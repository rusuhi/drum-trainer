import { describe, expect, it } from 'vitest';
import { BUILT_IN_LESSONS } from '../../src/lessons/builtInLessons';

describe('builtInLessons', () => {
  it('provides exactly 24 progressive Drumeo Method lessons with unique IDs and 12 Temel lessons starting at 55 BPM', () => {
    expect(BUILT_IN_LESSONS).toHaveLength(24);
    expect(BUILT_IN_LESSONS[0].id).toBe('lesson-01-snare-ikilik');
    expect(BUILT_IN_LESSONS[0].bpm).toBe(55);

    const temelLessons = BUILT_IN_LESSONS.filter((l) => l.category === 'Temel');
    expect(temelLessons).toHaveLength(12);

    const ids = new Set(BUILT_IN_LESSONS.map((l) => l.id));
    expect(ids.size).toBe(24);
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
});
