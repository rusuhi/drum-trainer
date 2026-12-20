import { describe, expect, it } from 'vitest';
import { parseSmfToLesson, SmfParseError } from '../../src/lessons/smfParser';

function makeSmfBuffer(format: number, division: number, tracks: number[][]): ArrayBuffer {
  const bytes: number[] = [
    // MThd
    0x4d, 0x54, 0x68, 0x64,
    0x00, 0x00, 0x00, 0x06,
    (format >> 8) & 0xff, format & 0xff,
    (tracks.length >> 8) & 0xff, tracks.length & 0xff,
    (division >> 8) & 0xff, division & 0xff,
  ];

  for (const track of tracks) {
    bytes.push(
      0x4d, 0x54, 0x72, 0x6b,
      (track.length >> 24) & 0xff,
      (track.length >> 16) & 0xff,
      (track.length >> 8) & 0xff,
      track.length & 0xff,
      ...track,
    );
  }

  return new Uint8Array(bytes).buffer;
}

describe('smfParser', () => {
  it('parses SMF Format 0 with tempo, time signature, and Channel 10 notes while ignoring Channel 1', () => {
    // 480 TPQN, 120 BPM (500,000 us = 0x07A120), 4/4 time sig
    const track = [
      0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // Set Tempo 120 BPM
      0x00, 0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08, // 4/4
      0x00, 0x90, 60, 100, // Ch 1 non-drum note (must be ignored)
      0x00, 0x99, 36, 110, // Ch 10 beat 0 Kick
      0x83, 0x60, 38, 105, // VLQ 480 ticks (beat 1) Running Status Snare
      0x00, 42, 0,         // Running Status vel=0 (note off, ignored)
      0x83, 0x60, 46, 115, // +480 ticks (beat 2) Open Hi-Hat
      0x00, 0xff, 0x2f, 0x00, // End of track
    ];

    const lesson = parseSmfToLesson(makeSmfBuffer(0, 480, [track]), 'RockBeat.mid');

    expect(lesson.title).toBe('RockBeat');
    expect(lesson.category).toBe('İçe Aktarılan');
    expect(lesson.bpm).toBe(120);
    expect(lesson.beatsPerMeasure).toBe(4);
    expect(lesson.beatUnit).toBe(4);
    expect(lesson.isImported).toBe(true);
    expect(lesson.notes).toHaveLength(3);
    expect(lesson.notes[0]).toMatchObject({ beat: 0, voice: 'kick', velocity: 110 });
    expect(lesson.notes[1]).toMatchObject({ beat: 1, voice: 'snare', velocity: 105 });
    expect(lesson.notes[2]).toMatchObject({ beat: 2, voice: 'hihat_open', velocity: 115 });
  });

  it('parses SMF Format 1 with tempo track and separate drum track', () => {
    // Tempo track: 90 BPM = 666,667 us = 0x0A2C2B, 3/4 time sig
    const tempoTrack = [
      0x00, 0xff, 0x51, 0x03, 0x0a, 0x2c, 0x2b,
      0x00, 0xff, 0x58, 0x04, 0x03, 0x02, 0x18, 0x08,
      0x00, 0xff, 0x2f, 0x00,
    ];
    const melodyTrack = [
      0x00, 0x90, 64, 90,
      0x00, 0xff, 0x2f, 0x00,
    ];
    const drumTrack = [
      0x00, 0x99, 36, 120,
      0x81, 0x70, 0x99, 44, 95, // 240 ticks (beat 1 at 240 TPQN) HH Pedal
      0x81, 0x70, 0x99, 51, 100, // beat 2 Ride
      0x00, 0xff, 0x2f, 0x00,
    ];

    const lesson = parseSmfToLesson(
      makeSmfBuffer(1, 240, [tempoTrack, melodyTrack, drumTrack]),
      'WaltzDrums.midi',
    );

    expect(lesson.title).toBe('WaltzDrums');
    expect(lesson.bpm).toBe(90);
    expect(lesson.beatsPerMeasure).toBe(3);
    expect(lesson.notes.map((n) => [n.beat, n.voice])).toEqual([
      [0, 'kick'],
      [1, 'hihat_pedal'],
      [2, 'ride'],
    ]);
  });

  it('defaults to 120 BPM when Set Tempo meta event is absent and scales 6/8 BPM accurately', () => {
    // No 0xFF 0x51 Set Tempo => SMF spec default 120 quarter-BPM
    // 6/8 time signature (num=6, den=2^3=8) => beatScale = 8/4 = 2 => scaled bpm = 240
    // 480 TPQN => 240 ticks = 1 eighth-note beat; 480 ticks = 2 eighth-note beats
    const track68 = [
      0x00, 0xff, 0x58, 0x04, 0x06, 0x03, 0x18, 0x08, // 6/8 time signature
      0x00, 0x99, 36, 110, // beat 0: Kick
      0x81, 0x70, 0x99, 42, 95, // +240 ticks (beat 1): Closed HH
      0x81, 0x70, 0x99, 38, 105, // +240 ticks (beat 2): Snare
      0x00, 0xff, 0x2f, 0x00,
    ];

    const lesson = parseSmfToLesson(makeSmfBuffer(0, 480, [track68]), 'CompoundSixEight.mid');
    expect(lesson.beatsPerMeasure).toBe(6);
    expect(lesson.beatUnit).toBe(8);
    expect(lesson.bpm).toBe(240);
    expect(lesson.notes.map((n) => [n.beat, n.voice])).toEqual([
      [0, 'kick'],
      [1, 'hihat_closed'],
      [2, 'snare'],
    ]);
  });

  it('throws Turkish SmfParseError when no Channel 10 drum notes exist', () => {
    const nonDrumTrack = [
      0x00, 0x90, 60, 100,
      0x60, 0x80, 60, 0,
      0x00, 0xff, 0x2f, 0x00,
    ];

    expect(() =>
      parseSmfToLesson(makeSmfBuffer(0, 480, [nonDrumTrack]), 'PianoOnly.mid'),
    ).toThrowError(SmfParseError);
    expect(() =>
      parseSmfToLesson(makeSmfBuffer(0, 480, [nonDrumTrack]), 'PianoOnly.mid'),
    ).toThrowError(/Kanal 10/i);
  });

  it('throws SmfParseError on corrupt tempo event (micros = 1 / >1000 BPM)', () => {
    const corruptTempoTrack = [
      0x00, 0xff, 0x51, 0x03, 0x00, 0x00, 0x01, // 1 us/quarter => 60,000,000 BPM
      0x00, 0x99, 36, 100,
      0x00, 0xff, 0x2f, 0x00,
    ];

    expect(() =>
      parseSmfToLesson(makeSmfBuffer(0, 480, [corruptTempoTrack]), 'CorruptTempo.mid'),
    ).toThrowError(SmfParseError);
  });

  it('extracts non-drum channel backingEvents with GM Program Change instrument mapping alongside Channel 10 drums', () => {
    // Format 1, 240 TPQN
    // Ch 0: program 33 (Finger Bass -> 'bass'), note 40 (E2) beats 0..1
    // Ch 1: program 30 (Distortion Guitar -> 'guitar_rock'), note 52 (E3) beats 0..2
    // Ch 2: program 27 (Clean Guitar -> 'guitar_clean'), note 64 (E4) beats 1..1.5
    // Ch 3: program 4 (EPiano 1 -> 'epiano'), note 67 (G4) beats 2..2.1 (clamped >= 0.15)
    // Ch 9: drums kick @ 0, snare @ 1
    const bassTrack = [
      0x00, 0xc0, 33,
      0x00, 0x90, 40, 110,
      0x81, 0x70, 0x80, 40, 0, // +240 ticks (beat 1)
      0x00, 0xff, 0x2f, 0x00,
    ];
    const guitarTrack = [
      0x00, 0xc1, 30,
      0x00, 0x91, 52, 95,
      0x00, 0xc2, 27,
      0x81, 0x70, 0x92, 64, 88, // beat 1
      0x78, 0x92, 64, 0, // +120 ticks (dur 0.5, beat 1.5)
      0x78, 0x81, 52, 0, // +120 ticks (beat 2)
      0x00, 0xc3, 4,
      0x00, 0x93, 67, 84, // beat 2
      0x18, 0x83, 67, 0, // +24 ticks (0.1 beats -> clamped to 0.15)
      0x00, 0xff, 0x2f, 0x00,
    ];
    const drumTrack = [
      0x00, 0x99, 36, 112,
      0x81, 0x70, 0x99, 38, 108,
      0x00, 0xff, 0x2f, 0x00,
    ];

    const lesson = parseSmfToLesson(
      makeSmfBuffer(1, 240, [bassTrack, guitarTrack, drumTrack]),
      'FullBand.mid',
    );

    expect(lesson.notes).toHaveLength(2);
    expect(lesson.backingEvents).toHaveLength(4);
    expect(lesson.description).toContain('eşlik notası');
    expect(lesson.backingEvents?.map((e) => [e.id, e.instrument, e.midi, e.beat, e.durationBeats])).toEqual([
      ['smf-b-1', 'bass', 40, 0, 1],
      ['smf-b-2', 'guitar_rock', 52, 0, 2],
      ['smf-b-3', 'guitar_clean', 64, 1, 0.5],
      ['smf-b-4', 'epiano', 67, 2, 0.15],
    ]);
  });
});
