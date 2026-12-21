import type {
  BackingInstrumentId,
  BackingNoteEvent,
  DrumVoice,
  Lesson,
  LessonNote,
  NoteDynamic,
} from '../types/drum';

type DrumHit = {
  offset: number;
  voice: DrumVoice;
  velocity?: number;
  accent?: boolean;
  dynamic?: NoteDynamic;
  durationBeats?: number;
};

type BackingHit = {
  offset: number;
  durationBeats: number;
  midi: number;
  instrument: BackingInstrumentId;
  velocity?: number;
};

function buildDrumNotes(
  songId: string,
  measures: number,
  beatsPerMeasure: number,
  builder: (measureIndex: number) => DrumHit[],
): LessonNote[] {
  const notes: LessonNote[] = [];
  let seq = 1;
  for (let m = 0; m < measures; m += 1) {
    const baseBeat = m * beatsPerMeasure;
    for (const hit of builder(m)) {
      const beat = Math.round((baseBeat + hit.offset) * 1000) / 1000;
      notes.push({
        id: `${songId}-n${seq}`,
        beat,
        voice: hit.voice,
        velocity:
          hit.velocity ??
          (hit.dynamic === 'accent' || hit.accent
            ? 118
            : hit.dynamic === 'ghost'
              ? 48
              : 96),
        ...(hit.accent ? { accent: true } : {}),
        ...(hit.dynamic ? { dynamic: hit.dynamic } : {}),
        ...(hit.durationBeats ? { durationBeats: hit.durationBeats } : {}),
      });
      seq += 1;
    }
  }
  return notes;
}

function buildBackingEvents(
  songId: string,
  measures: number,
  beatsPerMeasure: number,
  builder: (measureIndex: number) => BackingHit[],
): BackingNoteEvent[] {
  const events: BackingNoteEvent[] = [];
  let seq = 1;
  for (let m = 0; m < measures; m += 1) {
    const baseBeat = m * beatsPerMeasure;
    for (const hit of builder(m)) {
      const beat = Math.round((baseBeat + hit.offset) * 1000) / 1000;
      events.push({
        id: `${songId}-b${seq}`,
        beat,
        durationBeats: hit.durationBeats,
        midi: hit.midi,
        instrument: hit.instrument,
        velocity: hit.velocity ?? 96,
      });
      seq += 1;
    }
  }
  return events.sort((a, b) => a.beat - b.beat);
}

function pushChord(
  out: BackingHit[],
  offset: number,
  durationBeats: number,
  midis: readonly number[],
  instrument: BackingInstrumentId,
  velocity: number,
): void {
  for (const midi of midis) {
    out.push({ offset, durationBeats, midi, instrument, velocity });
  }
}

// 1. Garage Drive (Rock, 112 BPM, Em - C - G - D)
const GARAGE_CHORDS = [
  { bass: 40, power: [52, 59, 64] }, // E5
  { bass: 36, power: [48, 55, 60] }, // C5
  { bass: 43, power: [55, 62, 67] }, // G5
  { bass: 38, power: [50, 57, 62] }, // D5
] as const;

// 2. Neon Horizon (Pop, 104 BPM, G - D - Em - C)
const NEON_CHORDS = [
  { bass: 43, chord: [59, 62, 67] }, // G
  { bass: 38, chord: [57, 62, 66] }, // D
  { bass: 40, chord: [59, 64, 67] }, // Em
  { bass: 36, chord: [60, 64, 67] }, // C
] as const;

// 3. Pocket Strut (Funk, 98 BPM, Dm9 - G13)
const POCKET_CHORDS = [
  { bass: 38, chord: [60, 64, 65, 69] }, // Dm9
  { bass: 43, chord: [59, 64, 65, 69] }, // G13
] as const;

// 4. Midnight Shuffle (12-bar Blues in A, 88 BPM: A7 - D7 - E7)
const BLUES_12_BAR = [
  { bass: 45, chord: [57, 61, 64, 67] }, // 1: A7
  { bass: 45, chord: [57, 61, 64, 67] }, // 2: A7
  { bass: 45, chord: [57, 61, 64, 67] }, // 3: A7
  { bass: 45, chord: [57, 61, 64, 67] }, // 4: A7
  { bass: 38, chord: [54, 57, 60, 62] }, // 5: D7
  { bass: 38, chord: [54, 57, 60, 62] }, // 6: D7
  { bass: 45, chord: [57, 61, 64, 67] }, // 7: A7
  { bass: 45, chord: [57, 61, 64, 67] }, // 8: A7
  { bass: 40, chord: [56, 59, 62, 64] }, // 9: E7
  { bass: 38, chord: [54, 57, 60, 62] }, // 10: D7
  { bass: 45, chord: [57, 61, 64, 67] }, // 11: A7
  { bass: 40, chord: [56, 59, 62, 64] }, // 12: E7 turnaround
] as const;

// 5. Rainy Rooftop (Ballad, 76 BPM, Fmaj7 - G6 - Em7 - Am7)
const BALLAD_CHORDS = [
  { bass: 41, chord: [60, 64, 65, 69] }, // Fmaj7
  { bass: 43, chord: [59, 62, 64, 67] }, // G6
  { bass: 40, chord: [59, 62, 64, 67] }, // Em7
  { bass: 45, chord: [60, 64, 67, 69] }, // Am7
] as const;

// 6. Blue Note Swing (Jazz, 124 BPM, ii-V-I-vi in C: Dm7 - G7 - Cmaj7 - A7)
const JAZZ_WALKING = [
  { bass: [38, 41, 45, 48], chord: [60, 64, 65, 69] }, // Dm7
  { bass: [43, 47, 50, 41], chord: [59, 64, 65, 69] }, // G7(13)
  { bass: [36, 40, 43, 47], chord: [59, 62, 64, 67] }, // Cmaj7(9)
  { bass: [45, 49, 52, 43], chord: [55, 61, 64, 67] }, // A7
] as const;

export const BUILT_IN_SONGS: Lesson[] = [
  {
    id: 'song-01-garage-drive',
    title: 'Garage Drive',
    description:
      'Enerjik rock gitar riffi ve sürücü bas yürüyüşüyle 12 ölçülük tam grup rock parçası (Giriş → Verse → Nakarat → Fill → Çıkış).',
    category: 'Rock',
    genre: 'Rock',
    isSong: true,
    difficulty: 1,
    bpm: 120,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 12,
    audioTrack: {
      url: './music/big-rock.mp3',
      trackBpm: 130,
      title: 'Big Rock',
      artist: 'Kevin MacLeod (CC-BY 4.0)',
    },
    notes: buildDrumNotes('song-01', 12, 4, (m) => {
      // Measure 10: drum fill into outro
      if (m === 10) {
        return [
          { offset: 0, voice: 'crash', accent: true, velocity: 116 },
          { offset: 0, voice: 'kick', velocity: 112 },
          { offset: 1, voice: 'snare', velocity: 108 },
          { offset: 1.5, voice: 'snare', velocity: 98 },
          { offset: 2, voice: 'tom1', velocity: 108 },
          { offset: 2.5, voice: 'tom1', velocity: 100 },
          { offset: 3, voice: 'tom2', velocity: 110 },
          { offset: 3.5, voice: 'tom3', velocity: 114 },
        ];
      }
      // Measure 11: outro big finish
      if (m === 11) {
        return [
          { offset: 0, voice: 'crash', accent: true, velocity: 120 },
          { offset: 0, voice: 'kick', velocity: 116 },
          { offset: 1, voice: 'hihat_closed', velocity: 94 },
          { offset: 1, voice: 'snare', velocity: 110 },
          { offset: 2, voice: 'hihat_closed', velocity: 96 },
          { offset: 2, voice: 'kick', velocity: 112 },
          { offset: 3, voice: 'crash', accent: true, velocity: 118 },
          { offset: 3, voice: 'snare', velocity: 114 },
        ];
      }

      const isChorus = m >= 6 && m <= 9;
      const isIntro = m < 2;
      const cymbal: DrumVoice = isChorus ? 'ride' : 'hihat_closed';
      const hits: DrumHit[] = [];

      for (let step = 0; step < 8; step += 1) {
        const offset = step * 0.5;
        if (step === 0 && (m === 0 || m === 2 || m === 6)) {
          hits.push({ offset: 0, voice: 'crash', accent: true, velocity: 118 });
        } else if (!isIntro && step === 7 && m === 5) {
          hits.push({ offset, voice: 'hihat_open', durationBeats: 0.5, velocity: 106 });
        } else {
          hits.push({ offset, voice: cymbal, velocity: step % 2 === 0 ? 96 : 82 });
        }
      }

      hits.push({ offset: 0, voice: 'kick', velocity: 112 });
      hits.push({ offset: 2, voice: 'kick', velocity: 110 });
      if (isChorus || m === 4 || m === 5) {
        hits.push({ offset: 2.5, voice: 'kick', velocity: 104 });
      }
      hits.push({ offset: 1, voice: 'snare', velocity: 108 });
      hits.push({ offset: 3, voice: 'snare', velocity: 110 });
      return hits;
    }),
    backingEvents: buildBackingEvents('song-01', 12, 4, (m) => {
      const chord = GARAGE_CHORDS[m % GARAGE_CHORDS.length];
      const out: BackingHit[] = [];
      const isIntro = m < 2;
      const isChorus = m >= 6 && m <= 9;
      const isOutro = m === 11;

      if (isOutro) {
        out.push({ offset: 0, durationBeats: 3.5, midi: chord.bass, instrument: 'bass', velocity: 114 });
        pushChord(out, 0, 3.5, chord.power, 'guitar_rock', 110);
        return out;
      }

      // Driving 8th-note bass pulse (verse/chorus) or quarter pulse (intro)
      const bassStep = isIntro ? 1 : 0.5;
      for (let t = 0; t < 4; t += bassStep) {
        const midi = t === 3.5 && m % 2 === 1 ? chord.bass + 7 : chord.bass;
        out.push({
          offset: t,
          durationBeats: bassStep * 0.9,
          midi,
          instrument: 'bass',
          velocity: t === 0 ? 112 : isChorus ? 102 : 92,
        });
      }

      if (isIntro) {
        pushChord(out, 0, 1.8, chord.power, 'guitar_rock', 90);
        pushChord(out, 2, 1.8, chord.power, 'guitar_rock', 88);
      } else if (isChorus) {
        pushChord(out, 0, 1.4, chord.power, 'guitar_rock', 108);
        pushChord(out, 1.5, 0.8, chord.power, 'guitar_rock', 96);
        pushChord(out, 2.5, 1.3, chord.power, 'guitar_rock', 104);
      } else {
        pushChord(out, 0, 1.2, chord.power, 'guitar_rock', 96);
        pushChord(out, 1.5, 0.45, chord.power, 'guitar_rock', 84);
        pushChord(out, 2, 1.2, chord.power, 'guitar_rock', 92);
        pushChord(out, 3.5, 0.45, chord.power, 'guitar_rock', 86);
      }
      return out;
    }),
  },
  {
    id: 'song-02-neon-horizon',
    title: 'Neon Horizon',
    description:
      'Parlak pop gitar akorları ve senkoplu elektrik piyano motifleriyle 12 ölçülük modern pop parçası.',
    category: 'Pop',
    genre: 'Pop',
    isSong: true,
    difficulty: 1,
    bpm: 96,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 12,
    audioTrack: {
      url: './music/dirt-rhodes.mp3',
      trackBpm: 90,
      title: 'Dirt Rhodes',
      artist: 'Kevin MacLeod (CC-BY 4.0)',
    },
    notes: buildDrumNotes('song-02', 12, 4, (m) => {
      if (m === 10) {
        return [
          { offset: 0, voice: 'hihat_closed', velocity: 94 },
          { offset: 0, voice: 'kick', velocity: 108 },
          { offset: 1, voice: 'snare', velocity: 108 },
          { offset: 2, voice: 'tom1', velocity: 104 },
          { offset: 2.5, voice: 'tom2', velocity: 104 },
          { offset: 3, voice: 'snare', velocity: 108 },
          { offset: 3.5, voice: 'tom3', velocity: 112 },
        ];
      }
      const isChorus = m >= 6 && m <= 9;
      const hits: DrumHit[] = [];
      for (let step = 0; step < 8; step += 1) {
        const offset = step * 0.5;
        if (step === 0 && (m === 0 || m === 6 || m === 11)) {
          hits.push({ offset: 0, voice: 'crash', accent: true, velocity: 114 });
        } else {
          hits.push({
            offset,
            voice: 'hihat_closed',
            velocity: step % 2 === 0 ? 96 : 78,
          });
        }
      }
      hits.push({ offset: 0, voice: 'kick', velocity: 110 });
      hits.push({ offset: 1.5, voice: 'kick', velocity: 96 });
      hits.push({ offset: 2, voice: 'kick', velocity: 106 });
      hits.push({ offset: 1, voice: 'snare', velocity: 106 });
      hits.push({ offset: 3, voice: 'snare', velocity: 108 });
      if (isChorus) {
        hits.push({ offset: 3.5, voice: 'hihat_open', durationBeats: 0.5, velocity: 102 });
      }
      return hits;
    }),
    backingEvents: buildBackingEvents('song-02', 12, 4, (m) => {
      const ch = NEON_CHORDS[m % NEON_CHORDS.length];
      const out: BackingHit[] = [];
      const isIntro = m < 2;
      const isChorus = m >= 6 && m <= 9;

      // Melodic pop bass
      out.push({ offset: 0, durationBeats: 1.2, midi: ch.bass, instrument: 'bass', velocity: 106 });
      out.push({ offset: 1.5, durationBeats: 0.6, midi: ch.bass + 12, instrument: 'bass', velocity: 88 });
      out.push({ offset: 2, durationBeats: 1.2, midi: ch.bass + 7, instrument: 'bass', velocity: 98 });
      out.push({ offset: 3.5, durationBeats: 0.45, midi: ch.bass, instrument: 'bass', velocity: 84 });

      // Clean guitar arpeggiated / syncopated stabs
      if (!isIntro) {
        pushChord(out, 0, 0.75, ch.chord, 'guitar_clean', isChorus ? 98 : 84);
        pushChord(out, 1.5, 0.65, ch.chord, 'guitar_clean', isChorus ? 94 : 80);
        pushChord(out, 3, 0.75, ch.chord, 'guitar_clean', isChorus ? 96 : 82);
      }

      // Epiano shimmering pad/top notes
      pushChord(out, 0, 1.9, [ch.chord[1], ch.chord[2] + 12], 'epiano', isChorus ? 92 : 78);
      pushChord(out, 2, 1.9, ch.chord, 'epiano', isChorus ? 88 : 74);
      return out;
    }),
  },
  {
    id: 'song-03-pocket-strut',
    title: 'Pocket Strut',
    description:
      '16’lık funk gitar vuruşları, slap tarzı bas yürüyüşü ve ghost note’lu 12 ölçülük funk parçası.',
    category: 'Funk',
    genre: 'Funk',
    isSong: true,
    difficulty: 2,
    bpm: 114,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 12,
    audioTrack: {
      url: './music/funk-game.mp3',
      trackBpm: 120,
      title: 'Funk Game Loop',
      artist: 'Kevin MacLeod (CC-BY 4.0)',
    },
    notes: buildDrumNotes('song-03', 12, 4, (m) => {
      if (m === 10) {
        return [
          { offset: 0, voice: 'kick', velocity: 112 },
          { offset: 0.5, voice: 'snare', velocity: 96 },
          { offset: 1, voice: 'snare', accent: true, velocity: 116 },
          { offset: 1.75, voice: 'snare', dynamic: 'ghost', velocity: 50 },
          { offset: 2, voice: 'tom1', velocity: 106 },
          { offset: 2.5, voice: 'tom2', velocity: 108 },
          { offset: 3, voice: 'tom3', velocity: 112 },
          { offset: 3.5, voice: 'snare', accent: true, velocity: 116 },
        ];
      }
      const hits: DrumHit[] = [];
      for (let step = 0; step < 8; step += 1) {
        const offset = step * 0.5;
        if (step === 0 && (m === 0 || m === 6)) {
          hits.push({ offset: 0, voice: 'crash', accent: true, velocity: 114 });
        } else if (step === 7 && m % 2 === 1) {
          hits.push({ offset, voice: 'hihat_open', durationBeats: 0.45, velocity: 104 });
        } else {
          hits.push({ offset, voice: 'hihat_closed', velocity: step % 2 === 0 ? 96 : 80 });
        }
      }
      hits.push({ offset: 0, voice: 'kick', velocity: 114 });
      hits.push({ offset: 0.75, voice: 'kick', velocity: 98 });
      hits.push({ offset: 2.5, voice: 'kick', velocity: 106 });
      hits.push({ offset: 1, voice: 'snare', accent: true, velocity: 114 });
      hits.push({ offset: 1.75, voice: 'snare', dynamic: 'ghost', velocity: 46 });
      hits.push({ offset: 3, voice: 'snare', accent: true, velocity: 114 });
      hits.push({ offset: 3.75, voice: 'snare', dynamic: 'ghost', velocity: 48 });
      return hits;
    }),
    backingEvents: buildBackingEvents('song-03', 12, 4, (m) => {
      const ch = POCKET_CHORDS[m % POCKET_CHORDS.length];
      const out: BackingHit[] = [];
      const isChorus = m >= 6 && m <= 9;

      // Syncopated pocket bass
      out.push({ offset: 0, durationBeats: 0.4, midi: ch.bass, instrument: 'bass', velocity: 112 });
      out.push({ offset: 0.75, durationBeats: 0.35, midi: ch.bass + 12, instrument: 'bass', velocity: 94 });
      out.push({ offset: 1.5, durationBeats: 0.4, midi: ch.bass + 10, instrument: 'bass', velocity: 96 });
      out.push({ offset: 2.5, durationBeats: 0.45, midi: ch.bass + 7, instrument: 'bass', velocity: 102 });
      out.push({ offset: 3.5, durationBeats: 0.35, midi: ch.bass + 12, instrument: 'bass', velocity: 92 });

      // Tight funk clean guitar chops
      pushChord(out, 0.5, 0.25, ch.chord, 'guitar_clean', 92);
      pushChord(out, 1.5, 0.25, ch.chord, 'guitar_clean', 98);
      pushChord(out, 2.25, 0.25, ch.chord, 'guitar_clean', 88);
      pushChord(out, 3.5, 0.25, ch.chord, 'guitar_clean', 96);

      if (isChorus || m >= 2) {
        pushChord(out, 0, 0.75, ch.chord, 'epiano', isChorus ? 92 : 78);
        pushChord(out, 2, 0.75, ch.chord, 'epiano', isChorus ? 88 : 74);
      }
      return out;
    }),
  },
  {
    id: 'song-04-midnight-shuffle',
    title: 'Midnight Shuffle',
    description:
      'Klasik 12 ölçülük Blues (I-IV-V) akor yürüyüşüyle shuffle ride ve gitar cevapları.',
    category: 'Rock',
    genre: 'Blues',
    isSong: true,
    difficulty: 2,
    bpm: 84,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 12,
    audioTrack: {
      url: './music/porch-blues.mp3',
      trackBpm: 80,
      title: 'Porch Blues',
      artist: 'Kevin MacLeod (CC-BY 4.0)',
    },
    notes: buildDrumNotes('song-04', 12, 4, (m) => {
      if (m === 11) {
        // Turnaround fill
        return [
          { offset: 0, voice: 'crash', accent: true, velocity: 114 },
          { offset: 0, voice: 'kick', velocity: 110 },
          { offset: 1, voice: 'snare', velocity: 108 },
          { offset: 2, voice: 'tom1', velocity: 104 },
          { offset: 2.667, voice: 'tom2', velocity: 104 },
          { offset: 3, voice: 'tom3', velocity: 110 },
          { offset: 3.667, voice: 'snare', velocity: 112 },
        ];
      }
      const hits: DrumHit[] = [];
      // Triplet shuffle ride / hihat feel
      for (let beat = 0; beat < 4; beat += 1) {
        if (beat === 0 && (m === 0 || m === 4 || m === 8)) {
          hits.push({ offset: 0, voice: 'crash', accent: true, velocity: 112 });
        } else {
          hits.push({ offset: beat, voice: m >= 4 ? 'ride' : 'hihat_closed', velocity: 96 });
        }
        hits.push({ offset: beat + 0.667, voice: m >= 4 ? 'ride' : 'hihat_closed', velocity: 82 });
      }
      hits.push({ offset: 0, voice: 'kick', velocity: 110 });
      hits.push({ offset: 2, voice: 'kick', velocity: 106 });
      hits.push({ offset: 2.667, voice: 'kick', velocity: 94 });
      hits.push({ offset: 1, voice: 'snare', velocity: 106 });
      hits.push({ offset: 3, voice: 'snare', velocity: 108 });
      return hits;
    }),
    backingEvents: buildBackingEvents('song-04', 12, 4, (m) => {
      const ch = BLUES_12_BAR[m % BLUES_12_BAR.length];
      const out: BackingHit[] = [];
      // Walking blues bass (root - 3rd - 5th - 6th)
      const walkOffsets = [0, 1, 2, 3];
      const walkIntervals = [0, 4, 7, 9];
      for (let i = 0; i < 4; i += 1) {
        out.push({
          offset: walkOffsets[i],
          durationBeats: 0.9,
          midi: Math.min(64, ch.bass + walkIntervals[i]),
          instrument: 'bass',
          velocity: i === 0 ? 108 : 94,
        });
      }
      // Shuffle rock/blues guitar stabs
      pushChord(out, 0, 0.6, ch.chord, 'guitar_rock', 88);
      pushChord(out, 0.667, 0.35, ch.chord, 'guitar_rock', 76);
      pushChord(out, 2, 0.6, ch.chord, 'guitar_rock', 86);
      pushChord(out, 2.667, 0.35, ch.chord, 'guitar_rock', 78);

      // Warm epiano 7th comping on chorus/turnaround
      if (m >= 4) {
        pushChord(out, 1, 0.85, ch.chord, 'epiano', 82);
        pushChord(out, 3, 0.85, ch.chord, 'epiano', 84);
      }
      return out;
    }),
  },
  {
    id: 'song-05-rainy-rooftop',
    title: 'Rainy Rooftop',
    description:
      'Sıcak elektrik piyano akorları ve temiz gitar arpejleriyle 12 ölçülük duygusal ballad.',
    category: 'Pop',
    genre: 'Ballad',
    isSong: true,
    difficulty: 1,
    bpm: 80,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 12,
    audioTrack: {
      url: './music/dirt-rhodes.mp3',
      trackBpm: 90,
      title: 'Dirt Rhodes',
      artist: 'Kevin MacLeod (CC-BY 4.0)',
    },
    notes: buildDrumNotes('song-05', 12, 4, (m) => {
      if (m === 10) {
        return [
          { offset: 0, voice: 'hihat_closed', velocity: 86 },
          { offset: 0, voice: 'kick', velocity: 102 },
          { offset: 1, voice: 'snare', velocity: 96 },
          { offset: 2, voice: 'tom1', velocity: 94 },
          { offset: 2.5, voice: 'tom2', velocity: 96 },
          { offset: 3, voice: 'tom3', velocity: 100 },
          { offset: 3.5, voice: 'snare', velocity: 102 },
        ];
      }
      const isChorus = m >= 6 && m <= 9;
      const cymbal: DrumVoice = isChorus ? 'ride' : 'hihat_closed';
      const hits: DrumHit[] = [];
      for (let step = 0; step < 8; step += 1) {
        const offset = step * 0.5;
        if (step === 0 && (m === 0 || m === 6 || m === 11)) {
          hits.push({ offset: 0, voice: 'crash', accent: true, velocity: 104 });
        } else {
          hits.push({ offset, voice: cymbal, velocity: step % 2 === 0 ? 86 : 70 });
        }
      }
      hits.push({ offset: 0, voice: 'kick', velocity: 104 });
      hits.push({ offset: 2.5, voice: 'kick', velocity: 96 });
      hits.push({ offset: 1, voice: m < 4 ? 'snare_rim' : 'snare', velocity: 94 });
      hits.push({ offset: 3, voice: m < 4 ? 'snare_rim' : 'snare', velocity: 96 });
      return hits;
    }),
    backingEvents: buildBackingEvents('song-05', 12, 4, (m) => {
      const ch = BALLAD_CHORDS[m % BALLAD_CHORDS.length];
      const out: BackingHit[] = [];
      const isChorus = m >= 6 && m <= 9;

      // Sustained warm bass
      out.push({ offset: 0, durationBeats: 2.4, midi: ch.bass, instrument: 'bass', velocity: 98 });
      out.push({ offset: 2.5, durationBeats: 1.3, midi: ch.bass + 7, instrument: 'bass', velocity: 88 });

      // Lush epiano sustained voicing
      pushChord(out, 0, 3.8, ch.chord, 'epiano', isChorus ? 94 : 82);

      // Gentle clean guitar arpeggio
      const arpOffsets = [0.5, 1, 1.5, 2.5, 3, 3.5];
      for (let i = 0; i < arpOffsets.length; i += 1) {
        out.push({
          offset: arpOffsets[i],
          durationBeats: 0.75,
          midi: ch.chord[i % ch.chord.length],
          instrument: 'guitar_clean',
          velocity: isChorus ? 86 : 74,
        });
      }
      return out;
    }),
  },
  {
    id: 'song-06-blue-note-swing',
    title: 'Blue Note Swing',
    description:
      'Yürüyen caz bası, Rhodes akor eşliği ve ride zil üzerinde swing paterniyle 12 ölçülük caz parçası.',
    category: 'Teknik',
    genre: 'Jazz',
    isSong: true,
    difficulty: 3,
    bpm: 120,
    beatsPerMeasure: 4,
    beatUnit: 4,
    totalMeasures: 12,
    audioTrack: {
      url: './music/wah-rock.mp3',
      trackBpm: 120,
      title: 'Wah Game Loop',
      artist: 'Kevin MacLeod (CC-BY 4.0)',
    },
    notes: buildDrumNotes('song-06', 12, 4, (m) => {
      if (m === 10) {
        return [
          { offset: 0, voice: 'ride', velocity: 96 },
          { offset: 1, voice: 'snare', velocity: 100 },
          { offset: 1.667, voice: 'snare', velocity: 92 },
          { offset: 2, voice: 'tom1', velocity: 98 },
          { offset: 2.667, voice: 'tom2', velocity: 100 },
          { offset: 3, voice: 'tom3', velocity: 102 },
          { offset: 3.667, voice: 'kick', velocity: 106 },
        ];
      }
      const hits: DrumHit[] = [
        // Classic jazz ride pattern: 1, 2, 2-and(trip), 3, 4, 4-and(trip)
        { offset: 0, voice: m === 0 || m === 6 || m === 11 ? 'crash' : 'ride', velocity: 100 },
        { offset: 1, voice: 'ride', velocity: 92 },
        { offset: 1.667, voice: 'ride', velocity: 82 },
        { offset: 2, voice: 'ride', velocity: 96 },
        { offset: 3, voice: 'ride', velocity: 92 },
        { offset: 3.667, voice: 'ride', velocity: 84 },
        // Hi-hat pedal chick on 2 and 4
        { offset: 1, voice: 'hihat_pedal', velocity: 92 },
        { offset: 3, voice: 'hihat_pedal', velocity: 92 },
        // Feather kick on 1 and comp snare accents
        { offset: 0, voice: 'kick', velocity: 88 },
        { offset: 1.667, voice: 'snare', dynamic: 'ghost', velocity: 54 },
        { offset: 3.667, voice: 'snare', velocity: 92 },
      ];
      if (m >= 6 && m <= 9) {
        hits.push({ offset: 2.667, voice: 'kick', velocity: 96 });
      }
      return hits;
    }),
    backingEvents: buildBackingEvents('song-06', 12, 4, (m) => {
      const bar = JAZZ_WALKING[m % JAZZ_WALKING.length];
      const out: BackingHit[] = [];
      // 4-to-the-bar walking bass
      for (let beat = 0; beat < 4; beat += 1) {
        out.push({
          offset: beat,
          durationBeats: 0.92,
          midi: bar.bass[beat],
          instrument: 'bass',
          velocity: beat === 0 || beat === 2 ? 104 : 94,
        });
      }
      // Syncopated Rhodes comping (Charleston / jazz anticipation)
      pushChord(out, 0, 0.7, bar.chord, 'epiano', 88);
      pushChord(out, 1.667, 1.1, bar.chord, 'epiano', 92);
      if (m % 2 === 1) {
        pushChord(out, 3.667, 0.45, bar.chord, 'epiano', 84);
      }
      return out;
    }),
  },
];
