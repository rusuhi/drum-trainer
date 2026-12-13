import { describe, expect, it } from 'vitest';
import { BUILT_IN_LESSONS } from '../../src/lessons/builtInLessons';

describe('builtInLessons', () => {
  it('provides exactly 10 progressive lessons with unique deterministic IDs and calm starter tempos', () => {
    expect(BUILT_IN_LESSONS).toHaveLength(10);
    expect(BUILT_IN_LESSONS[0].bpm).toBe(65);
    expect(BUILT_IN_LESSONS[1].bpm).toBe(72);
    expect(BUILT_IN_LESSONS[2].bpm).toBe(72);

    const ids = new Set(BUILT_IN_LESSONS.map((l) => l.id));
    expect(ids.size).toBe(10);
  });

  it('ensures every lesson has valid metadata and all note beats within totalMeasures', () => {
    for (const lesson of BUILT_IN_LESSONS) {
      expect(lesson.title.length).toBeGreaterThan(0);
      expect(lesson.bpm).toBeGreaterThanOrEqual(60);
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

  it('includes hihat_closed, hihat_open, and hihat_pedal across the curriculum', () => {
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
